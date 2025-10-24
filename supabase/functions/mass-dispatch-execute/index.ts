import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { buildMessage } from '../_shared/messageBuilder.ts'
import { replicateConversation } from '../_shared/ragClient.ts'
import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

const EVOLUTION_API_URL = Deno.env.get('EVOLUTION_API_URL') ?? ''
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY') ?? ''

const buildEvolutionUrl = (path: string) => {
  const base = EVOLUTION_API_URL.replace(/\/+$/, '')
  const endpoint = path.startsWith('/') ? path : `/${path}`
  return `${base}${endpoint}`
}

const callEvolution = async (body: Record<string, unknown>) => {
  if (!EVOLUTION_API_URL || !EVOLUTION_API_KEY) {
    return { simulated: true }
  }

  const response = await fetch(buildEvolutionUrl('/messages/send'), {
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
    throw new Error(`Evolution API retornou erro ${response.status}: ${text}`)
  }

  return response.json()
}

type AudienceType = 'lead' | 'deal' | 'csv' | 'manual'

type CampaignStepPayload = {
  id: string
  order: number
  type: 'text' | 'audio' | 'image'
  content: string
  delayMinutes: number
}

type CampaignPayload = {
  campaignName: string
  audienceType: AudienceType
  leadStatuses?: string[]
  dealStatuses?: string[]
  startDate?: string | null
  endDate?: string | null
  manualTargets?: string[]
  csvTargets?: string[]
  instances: string[]
  funnel: CampaignStepPayload[]
  scheduleAt?: string | null
}

type Recipient = {
  id: string
  type: AudienceType
  phone: string
  data: Record<string, unknown>
}

const parseDate = (value: string | null | undefined) => {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  const { user, client } = await getUserFromRequest(req)

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
  }

  let payload: CampaignPayload
  try {
    payload = await requireJson<CampaignPayload>(req)
  } catch (error) {
    if (error instanceof Response) return error
    console.error('Invalid payload for mass dispatch', error)
    return jsonResponse({ error: 'Payload inválido.' }, { status: 400 })
  }

  if (!payload.campaignName?.trim()) {
    return jsonResponse({ error: 'Informe um nome para a campanha.' }, { status: 400 })
  }

  if (!Array.isArray(payload.instances) || payload.instances.length === 0) {
    return jsonResponse({ error: 'Selecione ao menos uma instância.' }, { status: 400 })
  }

  if (!Array.isArray(payload.funnel) || payload.funnel.length === 0) {
    return jsonResponse({ error: 'Defina ao menos uma etapa no funil.' }, { status: 400 })
  }

  const steps = payload.funnel
    .filter((step) => step.content && step.content.trim().length > 0)
    .sort((a, b) => a.order - b.order)

  if (!steps.length) {
    return jsonResponse({ error: 'Não há etapas com conteúdo para enviar.' }, { status: 400 })
  }

  const scheduleDate = parseDate(payload.scheduleAt)
  const shouldDefer = scheduleDate ? scheduleDate.getTime() > Date.now() + 60_000 : false

  const { data: instanceRows, error: instancesError } = await client
    .from('instancias')
    .select('id')
    .in('id', payload.instances)

  if (instancesError) {
    console.error('Failed to validate instances', instancesError)
    return jsonResponse({ error: 'Não foi possível validar as instâncias selecionadas.' }, { status: 500 })
  }

  if ((instanceRows ?? []).length !== payload.instances.length) {
    return jsonResponse({ error: 'Algumas instâncias não foram encontradas.' }, { status: 400 })
  }

  const recipients: Recipient[] = []

  if (payload.audienceType === 'manual') {
    for (const phone of payload.manualTargets ?? []) {
      if (!phone) continue
      recipients.push({ id: crypto.randomUUID(), type: 'manual', phone, data: {} })
    }
  }

  if (payload.audienceType === 'csv') {
    for (const phone of payload.csvTargets ?? []) {
      if (!phone) continue
      recipients.push({ id: crypto.randomUUID(), type: 'csv', phone, data: {} })
    }
  }

  if (payload.audienceType === 'lead') {
    let query = client.from('leads_captura').select('*').eq('vendedor_responsavel', user.id)

    if (payload.leadStatuses?.length) {
      query = query.in('lead_status', payload.leadStatuses)
    }

    const startDate = parseDate(payload.startDate)
    const endDate = parseDate(payload.endDate)

    if (startDate) query = query.gte('created_at', startDate.toISOString())
    if (endDate) query = query.lte('created_at', endDate.toISOString())

    const { data, error } = await query

    if (error) {
      console.error('Failed to load leads for mass dispatch', error)
      return jsonResponse({ error: 'Erro ao carregar leads para a campanha.' }, { status: 500 })
    }

    for (const lead of data ?? []) {
      if (!lead.lead_phone) continue
      recipients.push({ id: lead.id, type: 'lead', phone: String(lead.lead_phone), data: lead })
    }
  }

  if (payload.audienceType === 'deal') {
    let query = client.from('deals').select('*').eq('vendedor_responsavel', user.id)

    if (payload.dealStatuses?.length) {
      query = query.in('deal_status', payload.dealStatuses)
    }

    const startDate = parseDate(payload.startDate)
    const endDate = parseDate(payload.endDate)

    if (startDate) query = query.gte('created_at', startDate.toISOString())
    if (endDate) query = query.lte('created_at', endDate.toISOString())

    const { data, error } = await query

    if (error) {
      console.error('Failed to load deals for mass dispatch', error)
      return jsonResponse({ error: 'Erro ao carregar negócios para a campanha.' }, { status: 500 })
    }

    for (const deal of data ?? []) {
      if (!deal.deal_phone) continue
      recipients.push({ id: deal.id, type: 'deal', phone: String(deal.deal_phone), data: deal })
    }
  }

  const uniqueRecipients = Array.from(
    new Map(recipients.map((recipient) => [recipient.phone, recipient])).values(),
  )

  if (!uniqueRecipients.length) {
    return jsonResponse({ error: 'Nenhum destinatário encontrado para a campanha.' }, { status: 400 })
  }

  const adminClient = createAdminClient()
  const now = new Date()

  const { data: jobRow, error: jobError } = await adminClient
    .from('disparos_em_massa')
    .insert({
      campaign_name: payload.campaignName,
      created_by: user.id,
      audience_type: payload.audienceType,
      status: shouldDefer ? 'scheduled' : 'processing',
      scheduled_at: scheduleDate ? scheduleDate.toISOString() : null,
      total_recipients: uniqueRecipients.length,
    })
    .select()
    .maybeSingle()

  if (jobError || !jobRow) {
    console.error('Failed to create mass dispatch job', jobError)
    return jsonResponse({ error: 'Não foi possível registrar o disparo.' }, { status: 500 })
  }

  const logsToInsert: Array<Record<string, unknown>> = []
  let successCount = 0
  let errorCount = 0

  if (shouldDefer) {
    const base = scheduleDate ?? now
    for (const recipient of uniqueRecipients) {
      let accumulator = 0
      for (const step of steps) {
        const executeAt = new Date(base.getTime() + accumulator * 60_000)
        logsToInsert.push({
          campaign_id: jobRow.id,
          recipient: recipient.phone,
          status: 'scheduled',
          message: `Etapa ${step.order + 1} agendada para ${executeAt.toISOString()}`,
          created_at: new Date().toISOString(),
        })
        accumulator += step.delayMinutes
      }
    }
  } else {
    for (const [recipientIndex, recipient] of uniqueRecipients.entries()) {
      const context = recipient.data ?? {}
      let accumulator = 0

      for (const step of steps) {
        const scheduledFor = new Date((scheduleDate ?? now).getTime() + accumulator * 60_000)
        const instanceId = payload.instances[recipientIndex % payload.instances.length]

        let status = 'success'
        let message: string | null = null
        let evolutionResponse: Record<string, unknown> | null = null
        let renderedMessage = step.content

        try {
          renderedMessage = step.type === 'text' ? buildMessage(step.content, context) : step.content
          const response = await callEvolution({
            to: recipient.phone,
            type: step.type,
            content: renderedMessage,
            instanceId,
            scheduledAt: scheduledFor.toISOString(),
            delayMinutes: step.delayMinutes,
            campaignId: jobRow.id,
            stepOrder: step.order,
          })
          if (response && typeof response === 'object') {
            evolutionResponse = response as Record<string, unknown>
          }
          successCount += 1
          message = `Etapa ${step.order + 1} enviada com sucesso.`
        } catch (error) {
          status = 'failed'
          errorCount += 1
          message = (error as Error).message ?? 'Falha ao comunicar com Evolution API.'
          console.error('Failed to send mass dispatch message', error)
        }

        logsToInsert.push({
          campaign_id: jobRow.id,
          recipient: recipient.phone,
          status,
          message,
          created_at: new Date().toISOString(),
        })

        if (status === 'success') {
          await replicateConversation({
            messageId: (evolutionResponse?.message?.id as string | undefined) ?? null,
            leadId: recipient.type === 'lead' ? recipient.id : null,
            dealId: recipient.type === 'deal' ? recipient.id : null,
            instanceId,
            direction: 'outgoing',
            channel: 'whatsapp',
            sender: user.email ?? user.id,
            recipient: recipient.phone,
            messageType: step.type,
            content: {
              template: step.content,
              rendered: renderedMessage,
              campaignId: jobRow.id,
              stepOrder: step.order,
            },
            metadata: evolutionResponse,
          })
        }

        accumulator += step.delayMinutes
      }
    }
  }

  if (logsToInsert.length) {
    const { error: logsError } = await adminClient.from('disparos_em_massa_logs').insert(logsToInsert)
    if (logsError) {
      console.error('Failed to insert mass dispatch logs', logsError)
    }
  }

  const finalStatus = shouldDefer ? 'scheduled' : errorCount > 0 ? 'completed_with_errors' : 'completed'
  const { error: updateError } = await adminClient
    .from('disparos_em_massa')
    .update({
      status: finalStatus,
      success_count: successCount,
      error_count: errorCount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobRow.id)

  if (updateError) {
    console.error('Failed to update mass dispatch job', updateError)
  }

  const { error: logMasterError } = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_email: user.email,
    user_name: null,
    action: 'mass_dispatch:job',
    stage: 'mass_dispatch',
    details: {
      jobId: jobRow.id,
      campaignName: payload.campaignName,
      audienceType: payload.audienceType,
      recipients: uniqueRecipients.length,
      successCount,
      errorCount,
      scheduled: shouldDefer,
    },
  })

  if (logMasterError) {
    console.error('Failed to insert mass dispatch log in logs_master', logMasterError)
  }

  return jsonResponse({
    success: true,
    recipients: uniqueRecipients.length,
    scheduled: shouldDefer,
    jobId: jobRow.id,
  })
})
