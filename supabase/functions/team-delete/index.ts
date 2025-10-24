import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import {
  createAdminClient,
  getUserFromRequest,
  jsonResponse,
  requireJson,
} from '../_shared/supabaseClient.ts'

type DeletePayload = {
  userId: string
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

  let payload: DeletePayload
  try {
    payload = await requireJson<DeletePayload>(req)
  } catch (response) {
    if (response instanceof Response) {
      response.headers.set('Access-Control-Allow-Origin', '*')
      response.headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type')
      response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
      return response
    }
    return jsonResponse({ error: 'Invalid request body' }, { status: 400, headers: buildCorsHeaders() })
  }

  if (!payload.userId) {
    return jsonResponse({ error: 'userId is required' }, { status: 400, headers: buildCorsHeaders() })
  }

  if (payload.userId === user.id) {
    return jsonResponse({ error: 'Administrators cannot delete themselves' }, { status: 400, headers: buildCorsHeaders() })
  }

  const adminClient = createAdminClient()

  const deleteAuthResult = await adminClient.auth.admin.deleteUser(payload.userId)

  if (deleteAuthResult.error) {
    console.error('Failed to delete user from auth', deleteAuthResult.error)
    return jsonResponse(
      { error: deleteAuthResult.error.message ?? 'Failed to delete user account' },
      { status: 500, headers: buildCorsHeaders() },
    )
  }

  const { error: deleteEquipeError } = await adminClient.from('equipe').delete().eq('id', payload.userId)

  if (deleteEquipeError) {
    console.error('Failed to remove equipe record during deletion', deleteEquipeError)
    return jsonResponse({ error: 'User account deleted but profile cleanup failed' }, { status: 500, headers: buildCorsHeaders() })
  }

  const { error: logError } = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_email: user.email,
    user_name: null,
    action: 'team:delete',
    stage: 'team_management',
    details: {
      targetUserId: payload.userId,
    },
  })

  if (logError) {
    console.error('Failed to record delete action log', logError)
  }

  return jsonResponse({ success: true, userId: payload.userId }, { headers: buildCorsHeaders() })
})
