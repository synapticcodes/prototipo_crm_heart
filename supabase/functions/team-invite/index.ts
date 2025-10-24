import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

const ROLES = ['admin', 'vendedor'] as const

type InvitePayload = {
  email: string
  role: (typeof ROLES)[number]
}

const buildCorsHeaders = () => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
})

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(),
    })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405, headers: buildCorsHeaders() })
  }

  const { client, user } = await getUserFromRequest(req)

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, headers: buildCorsHeaders() })
  }

  const { data: profile, error: profileError } = await client
    .from('equipe')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Failed to load requester profile', profileError)
    return jsonResponse({ error: 'Failed to validate permissions' }, { status: 500, headers: buildCorsHeaders() })
  }

  if (!profile || profile.role !== 'admin') {
    return jsonResponse({ error: 'Operation restricted to administrators' }, { status: 403, headers: buildCorsHeaders() })
  }

  let body: InvitePayload
  try {
    body = await requireJson<InvitePayload>(req)
  } catch (response) {
    if (response instanceof Response) {
      response.headers.set('Access-Control-Allow-Origin', '*')
      response.headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type')
      response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
      return response
    }
    return jsonResponse({ error: 'Invalid request body' }, { status: 400, headers: buildCorsHeaders() })
  }

  const { email, role } = body

  if (!email || typeof email !== 'string') {
    return jsonResponse({ error: 'Email is required' }, { status: 400, headers: buildCorsHeaders() })
  }

  if (!ROLES.includes(role)) {
    return jsonResponse({ error: 'Invalid role provided' }, { status: 400, headers: buildCorsHeaders() })
  }

  const adminClient = createAdminClient()

  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { role },
  })

  if (inviteError) {
    console.error('Failed to invite user', inviteError)
    return jsonResponse({ error: inviteError.message ?? 'Failed to invite user' }, { status: 500, headers: buildCorsHeaders() })
  }

  const invitedUser = inviteData.user

  if (!invitedUser) {
    return jsonResponse({ error: 'Supabase Auth did not return a user record' }, { status: 500, headers: buildCorsHeaders() })
  }

  const upsertResult = await adminClient
    .from('equipe')
    .upsert(
      {
        id: invitedUser.id,
        user_email: invitedUser.email ?? email,
        role,
        status: 'offline',
      },
      {
        onConflict: 'id',
      },
    )

  if (upsertResult.error) {
    console.error('Failed to upsert equipe record for invited user', upsertResult.error)
    return jsonResponse({ error: 'Failed to persist invited user' }, { status: 500, headers: buildCorsHeaders() })
  }

  return jsonResponse(
    {
      success: true,
      userId: invitedUser.id,
      email: invitedUser.email ?? email,
      role,
    },
    { headers: buildCorsHeaders() },
  )
})
