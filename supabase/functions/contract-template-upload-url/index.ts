import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import {
  createAdminClient,
  getUserFromRequest,
  jsonResponse,
  requireJson,
} from '../_shared/supabaseClient.ts'

const ALLOWED_EXTENSIONS = new Set(['doc', 'docx', 'pdf'])
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const sanitizeFileName = (value: string) => {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')

  return normalized.length > 0 ? normalized : 'template'
}

type UploadUrlPayload = {
  fileName?: string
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

  const { data: profile, error: profileError } = await client
    .from('equipe')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Failed to load requester profile', profileError)
    return jsonResponse({ error: 'Não foi possível validar permissões.' }, { status: 500, headers: CORS_HEADERS })
  }

  if (!profile || profile.role !== 'admin') {
    return jsonResponse({ error: 'Apenas administradores podem enviar templates.' }, { status: 403, headers: CORS_HEADERS })
  }

  let body: UploadUrlPayload
  try {
    body = await requireJson<UploadUrlPayload>(req)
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

  const rawFileName = body.fileName?.trim() ?? ''

  if (!rawFileName) {
    return jsonResponse({ error: 'Informe o nome do arquivo.' }, { status: 400, headers: CORS_HEADERS })
  }

  const parts = rawFileName.split('.')
  if (parts.length < 2) {
    return jsonResponse({ error: 'O arquivo precisa ter uma extensão válida.' }, { status: 400, headers: CORS_HEADERS })
  }

  const extension = parts.pop()?.toLowerCase() ?? ''

  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return jsonResponse({ error: 'Formato de arquivo não suportado.' }, { status: 400, headers: CORS_HEADERS })
  }

  const baseName = sanitizeFileName(parts.join('.'))
  const path = `${crypto.randomUUID()}-${baseName}.${extension}`

  const adminClient = createAdminClient()

  const { data, error } = await adminClient.storage
    .from('contract_templates')
    .createSignedUploadUrl(path, 120)

  if (error || !data) {
    console.error('Failed to create signed upload URL', error)
    return jsonResponse({ error: 'Não foi possível preparar o upload do arquivo.' }, { status: 500, headers: CORS_HEADERS })
  }

  const { signedUrl, token } = data

  if (!token || !signedUrl) {
    console.error('Signed upload payload missing token or URL', data)
    return jsonResponse({ error: 'Retorno inválido ao gerar URL temporária.' }, { status: 500, headers: CORS_HEADERS })
  }

  return jsonResponse({
    path,
    token,
    signedUrl,
    expiresIn: 120,
  }, { headers: CORS_HEADERS })
})
