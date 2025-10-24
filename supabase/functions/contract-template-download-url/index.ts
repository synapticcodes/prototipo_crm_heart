import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import {
  createAdminClient,
  getUserFromRequest,
  jsonResponse,
  requireJson,
} from '../_shared/supabaseClient.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type DownloadUrlPayload = {
  templateId?: string
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: CORS_HEADERS,
    })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405, headers: CORS_HEADERS })
  }

  const { client, user } = await getUserFromRequest(req)

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS })
  }

  let body: DownloadUrlPayload
  try {
    body = await requireJson<DownloadUrlPayload>(req)
  } catch (response) {
    if (response instanceof Response) {
      const headers = new Headers(response.headers)
      Object.entries(CORS_HEADERS).forEach(([key, value]) => headers.set(key, value))
      return new Response(response.body, {
        status: response.status,
        headers,
      })
    }
    return jsonResponse({ error: 'Corpo da requisição inválido.' }, { status: 400, headers: CORS_HEADERS })
  }

  const templateId = body.templateId?.trim()

  if (!templateId) {
    return jsonResponse({ error: 'Informe o templateId.' }, { status: 400, headers: CORS_HEADERS })
  }

  const { data: template, error: templateError } = await client
    .from('contract_templates')
    .select('id, storage_path, ativo')
    .eq('id', templateId)
    .maybeSingle()

  if (templateError) {
    console.error('Failed to load contract template for download', templateError)
    return jsonResponse({ error: 'Não foi possível localizar o template.' }, { status: 500, headers: CORS_HEADERS })
  }

  if (!template) {
    return jsonResponse({ error: 'Template não encontrado.' }, { status: 404, headers: CORS_HEADERS })
  }

  if (!template.ativo) {
    return jsonResponse({ error: 'Template inativo.' }, { status: 400, headers: CORS_HEADERS })
  }

  const storagePath = (template.storage_path as string | null) ?? null

  if (!storagePath) {
    return jsonResponse({ error: 'Template sem arquivo associado.' }, { status: 400, headers: CORS_HEADERS })
  }

  const adminClient = createAdminClient()
  const { data, error } = await adminClient.storage
    .from('contract_templates')
    .createSignedUrl(storagePath, 120)

  if (error || !data?.signedUrl) {
    console.error('Failed to create signed download URL', error)
    return jsonResponse({ error: 'Não foi possível gerar o acesso ao arquivo.' }, { status: 500, headers: CORS_HEADERS })
  }

  return jsonResponse({
    signedUrl: data.signedUrl,
    expiresIn: data.expiresIn ?? 120,
  }, { headers: CORS_HEADERS })
})
