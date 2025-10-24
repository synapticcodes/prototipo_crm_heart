import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

type BlacklistPayload = {
  userId: string
  reason?: string
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  const { client, user } = await getUserFromRequest(req)

  if (!user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile, error: profileError } = await client
    .from('equipe')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Failed to load requester profile', profileError)
    return jsonResponse({ error: 'Failed to validate permissions' }, { status: 500 })
  }

  if (!profile || profile.role !== 'admin') {
    return jsonResponse({ error: 'Operation restricted to administrators' }, { status: 403 })
  }

  let body: BlacklistPayload
  try {
    body = await requireJson<BlacklistPayload>(req)
  } catch (response) {
    if (response instanceof Response) {
      return response
    }
    return jsonResponse({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!body.userId) {
    return jsonResponse({ error: 'userId is required' }, { status: 400 })
  }

  if (body.userId === user.id) {
    return jsonResponse({ error: 'Administrators cannot blacklist themselves' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  const updateResult = await adminClient
    .from('equipe')
    .update({ status: 'blacklisted', last_activity: new Date().toISOString() })
    .eq('id', body.userId)
    .select('id, user_email, user_name')
    .maybeSingle()

  if (updateResult.error) {
    console.error('Failed to update equipe status', updateResult.error)
    return jsonResponse({ error: 'Failed to update user status' }, { status: 500 })
  }

  const updatedMember = updateResult.data

  if (!updatedMember) {
    return jsonResponse({ error: 'User not found' }, { status: 404 })
  }

  const logInsert = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_name: null,
    user_email: user.email,
    action: 'team:blacklist',
    stage: 'team_management',
    details: {
      targetUserId: body.userId,
      targetEmail: updatedMember.user_email,
      targetName: updatedMember.user_name,
      reason: body.reason ?? null,
    },
  })

  if (logInsert.error) {
    console.error('Failed to record blacklist action log', logInsert.error)
    // Continue without failing request to avoid partial success confusion
  }

  return jsonResponse({ success: true, userId: body.userId })
})
