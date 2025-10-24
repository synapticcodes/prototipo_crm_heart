import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'
import { buildMessage } from '../_shared/messageBuilder.ts'
import { replicateConversation } from '../_shared/ragClient.ts'

const EVOLUTION_API_URL = Deno.env.get('EVOLUTION_API_URL') ?? ''
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY') ?? ''

const buildEvolutionUrl = (endpoint: string) => {
  const base = EVOLUTION_API_URL.replace(/\/+$/, '')
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  return `${base}${path}`
}

const callEvolution = async (endpoint: string, body: unknown) => {
  if (!EVOLUTION_API_URL || !EVOLUTION_API_KEY) {
    return { simulated: true }
  }

  const response = await fetch(buildEvolutionUrl(endpoint), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${EVOLUTION_API_KEY}`,
      apikey: EVOLUTION_API_KEY,
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const text = await response.text()
    console.error('Evolution API error', response.status, text)
    throw new Error(`Evolution API retornou erro ${response.status}: ${text}`)
  }

  return response.json()
}

type RemarketingPayload = {
  audienceType: 'lead' | 'deal' | 'manual'
  leadStatuses?: string[]
  dealStatuses?: string[]
  startDate?: string | null
  endDate?: string | null
  manualTargets?: string[]
  messageType: 'text' | 'audio' | 'image'
  messageBody: string
  scheduleAt?: string | null
}

type Recipient = {
  id: string
  type: 'lead' | 'deal' | 'manual'
  phone: string | null
  email: string | null
  data: Record<string, unknown>
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  const { user, client } = await getUserFromRequest(req)

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile, error: profileError } = await client
    .from('equipe')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError || !profile) {
    return jsonResponse({ error: 'Falha ao validar usuário.' }, { status: 500 })
  }

  let body: RemarketingPayload
  try {
    body = await requireJson<RemarketingPayload>(req)
  } catch (error) {
    if (error instanceof Response) return error
    return jsonResponse({ error: 'Invalid payload' }, { status: 400 })
  }

  const recipients: Recipient[] = []

  if (body.audienceType === 'manual') {
    for (const phone of body.manualTargets ?? []) {
      recipients.push({
        id: crypto.randomUUID(),
        type: 'manual',
        phone,
        email: null,
        data: {},
      })
    }
  }

  if (body.audienceType === 'lead') {
    let query = client.from('leads_captura').select('*')
    if (body.leadStatuses?.length) {
      query = query.in('lead_status', body.leadStatuses)
    }
    if (body.startDate) {
      query = query.gte('created_at', body.startDate)
    }
    if (body.endDate) {
      query = query.lte('created_at', body.endDate)
    }

    const { data, error } = await query

    if (error) {
      console.error('Failed to load leads for remarketing', error)
      return jsonResponse({ error: 'Erro ao carregar leads.' }, { status: 500 })
    }

    for (const lead of data ?? []) {
      recipients.push({
        id: lead.id,
        type: 'lead',
        phone: lead.lead_phone,
        email: lead.lead_email,
        data: lead,
      })
    }
  }

  if (body.audienceType === 'deal') {
    let query = client.from('deals').select('*')
    if (body.dealStatuses?.length) {
      query = query.in('deal_status', body.dealStatuses)
    }
    if (body.startDate) {
      query = query.gte('created_at', body.startDate)
    }
    if (body.endDate) {
      query = query.lte('created_at', body.endDate)
    }

    const { data, error } = await query

    if (error) {
      console.error('Failed to load deals for remarketing', error)
      return jsonResponse({ error: 'Erro ao carregar negócios.' }, { status: 500 })
    }

    for (const deal of data ?? []) {
      recipients.push({
        id: deal.id,
        type: 'deal',
        phone: deal.deal_phone,
        email: deal.deal_email,
        data: deal,
      })
    }
  }

  if (recipients.length === 0) {
    return jsonResponse({ error: 'Nenhum destinatário encontrado.' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  const { data: jobRow, error: jobError } = await adminClient
    .from('remarketing_jobs')
    .insert({
      created_by: user.id,
      audience_type: body.audienceType,
      payload: body,
      delivery_method: body.messageType,
      scheduled_at: body.scheduleAt ?? null,
      status: body.scheduleAt ? 'scheduled' : 'processing',
    })
    .select()
    .maybeSingle()

  if (jobError || !jobRow) {
    console.error('Failed to create remarketing job', jobError)
    return jsonResponse({ error: 'Não foi possível registrar o job.' }, { status: 500 })
  }

  const logs = []
  let successCount = 0
  let errorCount = 0

  for (const recipient of recipients) {
    const message = buildMessage(body.messageBody, recipient.data)
    let status = 'success'
    let errorMessage: string | null = null
    let evolutionResponse: Record<string, unknown> | null = null

    try {
      const response = await callEvolution('/messages/send', {
        to: recipient.phone,
        type: body.messageType,
        content: message,
      })
      if (response && typeof response === 'object') {
        evolutionResponse = response as Record<string, unknown>
      }
      successCount += 1
    } catch (error) {
      status = 'error'
      errorMessage = (error as Error).message
      errorCount += 1
    }

    logs.push({
      job_id: jobRow.id,
      created_by: user.id,
      target_id: recipient.id,
      target_type: recipient.type,
      delivery_method: body.messageType,
      status,
      error_message: errorMessage,
    })

    if (status === 'success') {
      await replicateConversation({
        messageId: (evolutionResponse?.message?.id as string | undefined) ?? null,
        leadId: recipient.type === 'lead' ? recipient.id : null,
        dealId: recipient.type === 'deal' ? recipient.id : null,
        instanceId: (evolutionResponse?.instance_id as string | undefined) ?? null,
        direction: 'outgoing',
        channel: 'whatsapp',
        sender: user.email ?? user.id,
        recipient: recipient.phone ?? recipient.email ?? recipient.id,
        messageType: body.messageType,
        content: {
          template: body.messageBody,
          rendered: message,
          audienceType: body.audienceType,
          jobId: jobRow.id,
        },
        metadata: evolutionResponse,
      })
    }
  }

  if (logs.length) {
    const { error: logsError } = await adminClient.from('remarketing_logs').insert(logs)
    if (logsError) {
      console.error('Failed to insert remarketing logs', logsError)
    }
  }

  const { error: jobUpdateError } = await adminClient
    .from('remarketing_jobs')
    .update({ status: 'completed', updated_at: new Date().toISOString() })
    .eq('id', jobRow.id)

  if (jobUpdateError) {
    console.error('Failed to update job status', jobUpdateError)
  }

  const { error: logMasterError } = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_email: user.email,
    user_name: null,
    action: 'remarketing:dispatch',
    stage: 'remarketing',
    details: {
      jobId: jobRow.id,
      audienceType: body.audienceType,
      deliveryMethod: body.messageType,
      recipients: recipients.length,
      successCount,
      errorCount,
    },
  })

  if (logMasterError) {
    console.error('Failed to register remarketing log in logs_master', logMasterError)
  }

  return jsonResponse({ success: true, recipients: recipients.length })
})
