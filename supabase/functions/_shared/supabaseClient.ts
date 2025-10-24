import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.2'
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables')
}

type AdminClient = SupabaseClient

export const createAdminClient = (authHeader?: string | null): AdminClient => {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: authHeader
      ? {
          headers: {
            Authorization: authHeader,
          },
        }
      : undefined,
  })
}

export const jsonResponse = (body: Record<string, unknown> | string, init?: ResponseInit) => {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  const headers = new Headers(init?.headers)
  headers.set('Content-Type', 'application/json')

  return new Response(payload, {
    ...init,
    headers,
  })
}

export const getUserFromRequest = async (req: Request) => {
  const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization')
  if (!authHeader) {
    return { client: createAdminClient(), user: null }
  }

  const client = createAdminClient(authHeader)
  const { data, error } = await client.auth.getUser()

  if (error) {
    return { client, user: null, error }
  }

  return { client, user: data.user ?? null }
}

export const requireJson = async <T>(req: Request): Promise<T> => {
  try {
    return await req.json() as T
  } catch (error) {
    console.error('Failed to parse JSON body', error)
    throw new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 })
  }
}
