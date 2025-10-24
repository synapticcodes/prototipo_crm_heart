import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

const NTFY_URL = Deno.env.get('NTFY_URL') ?? ''

const notifyDisconnect = async (instanceName: string | null) => {
  if (!NTFY_URL) return

  try {
    await fetch(NTFY_URL, {
      method: 'POST',
      body: instanceName ? `Instância ${instanceName} desconectou-se.` : 'Uma instância desconectou-se.',
      headers: {
        'Content-Type': 'text/plain',
      },
    })
  } catch (error) {
    console.error('Failed to send NTFY notification', error)
  }
}

type EvolutionWebhookPayload = {
  instance_id?: string
  status?: string
  event?: string
  name?: string
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  let body: EvolutionWebhookPayload
  try {
    body = await requireJson<EvolutionWebhookPayload>(req)
  } catch (error) {
    if (error instanceof Response) return error
    return jsonResponse({ error: 'Invalid payload' }, { status: 400 })
  }

  if (!body.instance_id) {
    return jsonResponse({ error: 'instance_id ausente' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  const nextStatus = body.status ?? body.event ?? 'desconhecido'

  const { data: instance, error } = await adminClient
    .from('instancias')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('instance_id', body.instance_id)
    .select('nome')
    .maybeSingle()

  if (error) {
    console.error('Failed to update instance status from webhook', error)
    return jsonResponse({ error: 'Erro ao atualizar instância.' }, { status: 500 })
  }

  if (!instance) {
    console.warn('Instance not found for webhook event', body.instance_id)
  }

  if ((nextStatus ?? '').toLowerCase().includes('desconect') || (nextStatus ?? '').toLowerCase() === 'disconnected') {
    await notifyDisconnect(instance?.nome ?? body.instance_id)
  }

  const { error: logError } = await adminClient.from('logs_master').insert({
    user_id: null,
    user_email: null,
    user_name: null,
    action: 'evolution:webhook',
    stage: 'integrations',
    details: {
      instanceId: body.instance_id,
      status: nextStatus,
      name: body.name ?? instance?.nome ?? null,
      event: body.event ?? null,
    },
  })

  if (logError) {
    console.error('Failed to register evolution webhook log', logError)
  }

  return jsonResponse({ success: true })
})
