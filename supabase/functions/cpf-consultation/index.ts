import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'
import { withCors } from '../_shared/http.ts'
import { isRateLimited, remainingQuota } from '../_shared/rateLimiter.ts'

const N8N_WEBHOOK_URL = Deno.env.get('N8N_WEBHOOK_URL') ?? ''

type RequestPayload = {
  cpf: string
}

type CpfConsultationStatus = 'success' | 'not_found' | 'error'

type CpfConsultationResult = {
  status: CpfConsultationStatus
  data: Record<string, unknown> | null
  message?: string | null
}

const sanitizeCpf = (value: string) => value.replace(/\D/g, '')

const isValidCpf = (value: string) => /^\d{11}$/.test(value)

serve((req) =>
  withCors(req, async () => {
    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
    }

    const { user } = await getUserFromRequest(req)

    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
    }

    const identifier = user.id
    const scope = 'cpf-consultation'

    if (isRateLimited(identifier, scope)) {
      return jsonResponse({ error: 'Limite de consultas atingido. Tente novamente mais tarde.' }, { status: 429 })
    }

    let payload: RequestPayload
    try {
      payload = await requireJson<RequestPayload>(req)
    } catch (error) {
      if (error instanceof Response) return error
      return jsonResponse({ error: 'Invalid payload.' }, { status: 400 })
    }

    const cpf = sanitizeCpf(payload.cpf ?? '')

    if (!isValidCpf(cpf)) {
      return jsonResponse({ error: 'Informe um CPF válido com 11 dígitos.' }, { status: 400 })
    }

  let status: CpfConsultationStatus = 'success'
  let responseData: Record<string, unknown> | null = null
  let message: string | null = null

  if (!N8N_WEBHOOK_URL) {
    status = 'error'
    message = 'Webhook n8n não configurado.'
  } else {
    try {
      const response = await fetch(N8N_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          cpf,
          userId: user.id,
          userEmail: user.email ?? null,
        }),
      })

      const contentType = response.headers.get('Content-Type') ?? ''
      const isJson = contentType.includes('application/json')
      let parsedBody: Record<string, unknown> | null = null

      if (isJson) {
        parsedBody = (await response.json()) as Record<string, unknown>
      } else {
        const text = await response.text()
        parsedBody = { raw: text }
      }

      if (!response.ok) {
        status = response.status === 404 ? 'not_found' : 'error'
        message = (parsedBody?.message as string | undefined) ?? 'Falha ao consultar o CPF.'
        responseData = parsedBody
      } else {
        status = (parsedBody?.status as CpfConsultationStatus | undefined) ?? 'success'
        message = (parsedBody?.message as string | undefined) ?? null
        responseData = (parsedBody?.data as Record<string, unknown> | undefined) ?? parsedBody
      }
    } catch (error) {
      console.error('Failed to execute n8n webhook', error)
      status = 'error'
      message = (error as Error).message ?? 'Falha ao consultar o CPF.'
    }
  }

  const adminClient = createAdminClient()

  const logPayload = {
    user_id: user.id,
    usuario_que_consultou: user.id,
    usuario_email: user.email ?? null,
    search_cpf: cpf,
    search_status: status,
    response_data: responseData,
    error_message: message,
  }

  const { error: logError } = await adminClient.from('consultas').insert(logPayload)

  if (logError) {
    console.error('Failed to register CPF consultation log', logError)
  }

    const result: CpfConsultationResult = {
      status,
      data: responseData,
      message,
    }

    const httpStatus = status === 'error' ? 500 : 200

    return jsonResponse({ ...result, remaining_quota: remainingQuota(identifier, scope) }, { status: httpStatus })
  }),
)
