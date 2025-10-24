import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, getUserFromRequest, jsonResponse } from '../_shared/supabaseClient.ts'

const IPDATA_API_KEY = Deno.env.get('IPDATA_API_KEY')

const resolveClientIp = (req: Request) => {
  const forwardedFor = req.headers.get('x-forwarded-for') ?? req.headers.get('X-Forwarded-For')
  if (forwardedFor) {
    return forwardedFor.split(',')[0]?.trim()
  }

  const cfConnecting = req.headers.get('cf-connecting-ip') ?? req.headers.get('CF-Connecting-IP')
  if (cfConnecting) {
    return cfConnecting.trim()
  }

  return undefined
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  if (!IPDATA_API_KEY) {
    return jsonResponse({ error: 'IP geolocation service not configured' }, { status: 500 })
  }

  const { client, user, error } = await getUserFromRequest(req)

  if (error || !user) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
  }

  const requestBody = await req.json().catch(() => ({})) as { ip?: string }
  let requestIp = requestBody.ip ?? resolveClientIp(req)

  if (!requestIp) {
    try {
      const ipifyResponse = await fetch('https://api.ipify.org?format=json')

      if (ipifyResponse.ok) {
        const ipifyPayload = await ipifyResponse.json() as { ip?: string }
        if (ipifyPayload.ip) {
          requestIp = ipifyPayload.ip
        }
      } else {
        console.error('ipify service error', await ipifyResponse.text())
      }
    } catch (error) {
      console.error('Failed to resolve public IP via ipify', error)
    }
  }

  if (!requestIp) {
    return jsonResponse({ error: 'Unable to determine IP address' }, { status: 400 })
  }

  const ipdataResponse = await fetch(`https://api.ipdata.co/${requestIp}?api-key=${IPDATA_API_KEY}`)

  if (!ipdataResponse.ok) {
    console.error('IPData API error', await ipdataResponse.text())
    return jsonResponse({ error: 'Failed to collect geolocation' }, { status: 502 })
  }

  const geolocation = await ipdataResponse.json()

  const updateResult = await client
    .from('equipe')
    .update({
      ip_address: requestIp,
      geolocation,
      last_activity: new Date().toISOString(),
      status: 'online',
    })
    .eq('id', user.id)

  if (updateResult.error) {
    console.error('Failed to update equipe with geolocation', updateResult.error)
    return jsonResponse({ error: 'Failed to update profile' }, { status: 500 })
  }

  const adminClient = createAdminClient()

  const { error: logError } = await adminClient.from('logs_master').insert({
    user_id: user.id,
    user_email: user.email,
    user_name: null,
    action: 'geolocation:update',
    stage: 'auth',
    details: {
      ip: requestIp,
      provider: 'ipdata',
    },
  })

  if (logError) {
    console.error('Failed to register geolocation log', logError)
  }

  return jsonResponse({ success: true, ip: requestIp, geolocation })
})
