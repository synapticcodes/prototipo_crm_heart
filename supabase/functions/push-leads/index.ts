import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.2'

const HEART_SYNC_URL = Deno.env.get('HEART_SYNC_URL') ?? ''
const HEART_SYNC_SECRET = Deno.env.get('HEART_SYNC_SECRET') ?? ''
const HEART_SYNC_API_KEY = Deno.env.get('HEART_SYNC_API_KEY') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const CRM_TRACKER_SECRET = Deno.env.get('CRM_TRACKER_SECRET') ?? ''

if (!HEART_SYNC_URL || !HEART_SYNC_SECRET) {
  throw new Error('Missing HEART_SYNC_URL or HEART_SYNC_SECRET environment variables')
}

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables')
}

if (!CRM_TRACKER_SECRET) {
  throw new Error('Missing CRM_TRACKER_SECRET environment variable')
}

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

type IncomingLead = Record<string, unknown>

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const sanitizeString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length ? trimmed : null
}

const extractPixelConfigId = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return uuidRegex.test(trimmed) ? trimmed.toLowerCase() : null
}

const enrichLeadsWithPixel = async (leads: IncomingLead[]): Promise<IncomingLead[]> => {
  if (!leads.length) return leads

  const candidateIds = new Set<string>()

  for (const lead of leads) {
    const directId = extractPixelConfigId(lead.pixel_config_id)
    if (directId) {
      candidateIds.add(directId)
      lead.pixel_config_id = directId
    }

    if (!directId && typeof lead.pixel_configs === 'object' && lead.pixel_configs !== null) {
      const maybeId = extractPixelConfigId((lead.pixel_configs as Record<string, unknown>).id)
      if (maybeId) {
        candidateIds.add(maybeId)
        lead.pixel_config_id = maybeId
      }
    }
  }

  if (!candidateIds.size) {
    return leads.map((lead) => {
      const pixelFromJoin = sanitizeString((lead.pixel_configs as Record<string, unknown> | undefined)?.pixel_id)
      if (pixelFromJoin) {
        return { ...lead, pixel_id: pixelFromJoin }
      }
      return lead
    })
  }

  const { data: configs, error } = await adminClient
    .from('pixel_configs')
    .select('id, pixel_id')
    .in('id', Array.from(candidateIds))

  if (error) {
    console.error('Failed to load pixel configurations', error)
    throw jsonResponse({ error: 'Erro ao carregar configurações de pixel.' }, { status: 500 })
  }

  const lookup = new Map<string, string | null>()
  for (const config of configs ?? []) {
    if (config && typeof config === 'object' && 'id' in config) {
      lookup.set(String(config.id), sanitizeString((config as Record<string, unknown>).pixel_id))
    }
  }

  return leads.map((lead) => {
    const configId = extractPixelConfigId(lead.pixel_config_id)
    const pixelFromJoin = sanitizeString((lead.pixel_configs as Record<string, unknown> | undefined)?.pixel_id)
    const pixelId = configId ? lookup.get(configId) ?? pixelFromJoin ?? sanitizeString(lead.pixel_id) : pixelFromJoin ?? sanitizeString(lead.pixel_id)

    const next: IncomingLead = { ...lead }
    if (configId) {
      next.pixel_config_id = configId
    } else if ('pixel_config_id' in next) {
      next.pixel_config_id = null
    }

    if (pixelId) {
      next.pixel_id = pixelId
    } else {
      delete next.pixel_id
    }

    if ('pixel_configs' in next) {
      delete next.pixel_configs
    }

    return next
  })
}

type RequestBody = {
  lead?: IncomingLead
  leads?: IncomingLead[]
  lead_ids?: string[]
}

const jsonResponse = (body: Record<string, unknown> | string, init?: ResponseInit) => {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  return new Response(payload, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
}

const loadLeadsByIds = async (ids: string[]): Promise<IncomingLead[]> => {
  if (!ids.length) return []

  const { data, error } = await adminClient
    .from('leads_captura')
    .select('*, pixel_configs(pixel_id)')
    .in('id', ids)

  if (error) {
    console.error('Failed to fetch leads by id', error)
    throw jsonResponse({ error: 'Erro ao buscar leads no CRM Tracker.' }, { status: 500 })
  }

  return data ?? []
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,X-CRM-TRACKER-SECRET',
      },
    })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
  }

  const secretHeader =
    req.headers.get('x-crm-tracker-secret') ?? req.headers.get('X-CRM-TRACKER-SECRET')

  if (!secretHeader || secretHeader !== CRM_TRACKER_SECRET) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: RequestBody
  try {
    body = await req.json<RequestBody>()
  } catch (error) {
    console.error('Invalid JSON payload received', error)
    return jsonResponse({ error: 'Payload inválido.' }, { status: 400 })
  }

  let leads: IncomingLead[] = []

  if (body.leads?.length) {
    leads = body.leads
  } else if (body.lead) {
    leads = [body.lead]
  }

  if (body.lead_ids?.length) {
    const fetched = await loadLeadsByIds(body.lead_ids)
    leads = [...leads, ...fetched]
  }

  if (!leads.length) {
    return jsonResponse({ error: 'Nenhum lead informado para sincronizar.' }, { status: 400 })
  }

  try {
    const enrichedLeads = await enrichLeadsWithPixel(leads)

    const heartResponse = await fetch(HEART_SYNC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CRM-TRACKER-SECRET': HEART_SYNC_SECRET,
        ...(HEART_SYNC_API_KEY
          ? {
              apikey: HEART_SYNC_API_KEY,
              Authorization: `Bearer ${HEART_SYNC_API_KEY}`,
            }
          : {}),
      },
      body: JSON.stringify({ leads: enrichedLeads }),
    })

    const payload = await heartResponse.json().catch(() => ({ message: 'Invalid JSON from CRM Heart.' }))

    if (!heartResponse.ok) {
      console.error('CRM Heart rejected payload', payload)
      return jsonResponse({ error: 'Erro ao sincronizar com CRM Heart.', details: payload }, { status: heartResponse.status })
    }

    return jsonResponse({ success: true, response: payload })
  } catch (error) {
    console.error('Failed to reach CRM Heart', error)
    return jsonResponse({ error: 'Falha na requisição ao CRM Heart.' }, { status: 502 })
  }
})
