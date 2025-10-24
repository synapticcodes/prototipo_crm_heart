import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

const DIFY_API_URL = Deno.env.get('DIFY_API_URL') ?? ''
const DIFY_API_KEY = Deno.env.get('DIFY_API_KEY') ?? ''
const DIFY_OBJECTION_AGENT_ID = Deno.env.get('DIFY_OBJECTION_AGENT_ID') ?? ''

type Payload =
  | { action: 'list_agents' }
  | { action: 'sync_entity'; entityId: string }
  | {
      action: 'objection_breaker'
      leadId: string
      prompt: string
      conversationId?: string | null
      history?: { role: string; content: string }[]
      userId: string
      leadName?: string
      agentId?: string
    }
  | {
      action: 'objection_feedback'
      messageId: string
      vote: 'sim' | 'nao'
    }

const callDify = async (endpoint: string, init: RequestInit = {}) => {
  if (!DIFY_API_URL || !DIFY_API_KEY) {
    return {
      simulated: true,
      data: [
        { id: 'agent_1', name: 'Atendimento Comercial' },
        { id: 'agent_2', name: 'Suporte Financeiro' },
      ],
    }
  }

  const response = await fetch(`${DIFY_API_URL}${endpoint}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${DIFY_API_KEY}`,
      ...(init.headers ?? {}),
    },
  })

  if (!response.ok) {
    const text = await response.text()
    console.error('Dify API error', response.status, text)
    throw new Error('Dify API retornou um erro.')
  }

  return response.json()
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
    return jsonResponse({ error: 'Perfil não encontrado.' }, { status: 403 })
  }

  const isAdmin = profile.role === 'admin'

  let body: Payload
  try {
    body = await requireJson<Payload>(req)
  } catch (error) {
    if (error instanceof Response) return error
    return jsonResponse({ error: 'Invalid request body' }, { status: 400 })
  }

  try {
    switch (body.action) {
      case 'list_agents': {
        if (!isAdmin) {
          return jsonResponse({ error: 'Acesso restrito a administradores.' }, { status: 403 })
        }
        const data = await callDify('/v1/agents')
        const agents = Array.isArray(data?.data) ? data.data : data
        return jsonResponse({ agents })
      }
      case 'sync_entity': {
        if (!isAdmin) {
          return jsonResponse({ error: 'Acesso restrito a administradores.' }, { status: 403 })
        }

        const { data: entity, error: entityError } = await client
          .from('ais')
          .select('*')
          .eq('id', body.entityId)
          .maybeSingle()

        if (entityError || !entity) {
          return jsonResponse({ error: 'Entidade não encontrada.' }, { status: 404 })
        }

        return jsonResponse({ success: true, entity })
      }
      case 'objection_breaker': {
        const { data: leadRecord, error: leadError } = await client
          .from('leads_captura')
          .select('id, vendedor_responsavel')
          .eq('id', body.leadId)
          .maybeSingle()

        if (leadError || !leadRecord) {
          return jsonResponse({ error: 'Lead não encontrado.' }, { status: 404 })
        }

        if (!isAdmin && leadRecord.vendedor_responsavel !== user.id) {
          return jsonResponse({ error: 'Você não tem permissão para acessar este lead.' }, { status: 403 })
        }

        if (!DIFY_API_URL || !DIFY_API_KEY) {
          return jsonResponse({
            reply: `Simulação: reforce os benefícios e compartilhe prova social para contornar a objeção: "${body.prompt}"`,
            conversationId: crypto.randomUUID(),
            messageId: crypto.randomUUID(),
            simulated: true,
          })
        }

        const payload: Record<string, unknown> = {
          query: body.prompt,
          user: body.userId,
          response_mode: 'blocking',
          inputs: {
            lead_id: body.leadId,
            lead_name: body.leadName ?? '',
            history: body.history ?? [],
          },
        }

        const agentId = body.agentId ?? DIFY_OBJECTION_AGENT_ID
        if (agentId) payload.agent_id = agentId
        if (body.conversationId) payload.conversation_id = body.conversationId

        const difyResponse = await callDify('/v1/agent-chat-messages', {
          method: 'POST',
          body: JSON.stringify(payload),
        })

        const reply = difyResponse?.answer ?? difyResponse?.data?.answer ?? 'Resposta não disponível.'
        const conversationId =
          difyResponse?.conversation_id ?? difyResponse?.data?.conversation_id ?? body.conversationId ?? null
        const messageId = difyResponse?.message_id ?? difyResponse?.data?.message_id ?? difyResponse?.id ?? null

        return jsonResponse({ reply, conversationId, messageId })
      }
      case 'objection_feedback': {
        if (!body.messageId) {
          return jsonResponse({ error: 'Identificador da mensagem é obrigatório.' }, { status: 400 })
        }

        if (!DIFY_API_URL || !DIFY_API_KEY) {
          return jsonResponse({ success: true, simulated: true })
        }

        await callDify('/v1/agent-feedbacks', {
          method: 'POST',
          body: JSON.stringify({
            message_id: body.messageId,
            rating: body.vote === 'sim' ? 1 : 0,
          }),
        })

        return jsonResponse({ success: true })
      }
      default:
        return jsonResponse({ error: 'Ação inválida.' }, { status: 400 })
    }
  } catch (error) {
    return jsonResponse({ error: (error as Error).message }, { status: 500 })
  }
})
