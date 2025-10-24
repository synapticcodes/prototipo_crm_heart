const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const isLocalOrigin = (origin: string) => {
  return origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')
}

const DEFAULT_ALLOWED_HEADERS =
  'Content-Type,Authorization,apikey,X-CRM-TRACKER-SECRET,X-Client-Info,x-client-info'

const mergeAllowedHeaders = (requestedHeaders: string | null) => {
  if (!requestedHeaders) return DEFAULT_ALLOWED_HEADERS

  const normalized = new Set(
    DEFAULT_ALLOWED_HEADERS.split(',')
      .map((header) => header.trim())
      .filter(Boolean),
  )

  requestedHeaders
    .split(',')
    .map((header) => header.trim())
    .filter(Boolean)
    .forEach((header) => {
      normalized.add(header)
    })

  return Array.from(normalized).join(',')
}

export const buildCORSHeaders = (origin: string | null, requestedHeaders: string | null = null) => {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': mergeAllowedHeaders(requestedHeaders),
    'Access-Control-Allow-Credentials': 'true',
  }

  if (!origin) {
    headers['Access-Control-Allow-Origin'] = '*'
  } else if (!ALLOWED_ORIGINS.length) {
    headers['Access-Control-Allow-Origin'] = origin
  } else if (ALLOWED_ORIGINS.includes(origin) || isLocalOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  } else if (ALLOWED_ORIGINS.includes('*')) {
    headers['Access-Control-Allow-Origin'] = origin
  }

  if (origin) {
    headers['Vary'] = 'Origin'
  }

  return headers
}

export const handleOptions = (req: Request) => {
  const origin = req.headers.get('Origin') ?? req.headers.get('origin')
  const requestedHeaders =
    req.headers.get('Access-Control-Request-Headers') ??
    req.headers.get('access-control-request-headers') ??
    null
  return new Response(null, { status: 204, headers: buildCORSHeaders(origin, requestedHeaders) })
}

export const withCors = async (req: Request, handler: () => Promise<Response>) => {
  if (req.method === 'OPTIONS') {
    return handleOptions(req)
  }

  const response = await handler()
  const origin = req.headers.get('Origin') ?? req.headers.get('origin')
  const requestedHeaders =
    req.headers.get('Access-Control-Request-Headers') ??
    req.headers.get('access-control-request-headers') ??
    null
  const headers = buildCORSHeaders(origin, requestedHeaders)

  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value)
  }

  return response
}
