import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import {
  createAdminClient,
  getUserFromRequest,
  jsonResponse,
  requireJson,
} from '../_shared/supabaseClient.ts'

type ActivityEvent = 'heartbeat' | 'idle' | 'logout'

type ActivityPayload = {
  event: ActivityEvent
  timestamp?: string
  metadata?: Record<string, unknown>
}

const VALID_EVENTS: ActivityEvent[] = ['heartbeat', 'idle', 'logout']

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

  const { client, user, error } = await getUserFromRequest(req)

  if (error || !user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, headers: buildCorsHeaders() })
  }

  let payload: ActivityPayload
  try {
    payload = await requireJson<ActivityPayload>(req)
  } catch (response) {
    if (response instanceof Response) {
      response.headers.set('Access-Control-Allow-Origin', '*')
      response.headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type')
      response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
      return response
    }

    return jsonResponse({ error: 'Invalid payload' }, { status: 400, headers: buildCorsHeaders() })
  }

  if (!VALID_EVENTS.includes(payload.event)) {
    return jsonResponse({ error: 'Unsupported event' }, { status: 400, headers: buildCorsHeaders() })
  }

  const timestamp = payload.timestamp ?? new Date().toISOString()

  const adminClient = createAdminClient()

  const updateData =
    payload.event === 'heartbeat'
      ? {
          status: 'online' as const,
          last_activity: timestamp,
        }
      : {
          status: 'offline' as const,
          last_activity: timestamp,
        }

  const updateResult = await adminClient
    .from('equipe')
    .update(updateData)
    .eq('id', user.id)

  if (updateResult.error) {
    console.error('Failed to update user activity status', updateResult.error)
    return jsonResponse({ error: 'Failed to register activity' }, { status: 500, headers: buildCorsHeaders() })
  }

  const logInsert = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_email: user.email,
    user_name: null,
    action: 'user:activity',
    stage: 'activity_tracking',
    details: {
      event: payload.event,
      timestamp,
      metadata: payload.metadata ?? null,
    },
  })

  if (logInsert.error) {
    console.error('Failed to log user activity event', logInsert.error)
  }

  return jsonResponse({ success: true, event: payload.event, timestamp }, { headers: buildCorsHeaders() })
})
