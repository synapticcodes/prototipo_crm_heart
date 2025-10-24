import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { createAdminClient, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'
import { withCors } from '../_shared/http.ts'
import { isRateLimited, remainingQuota } from '../_shared/rateLimiter.ts'

const CRM_TRACKER_SECRET = Deno.env.get('CRM_TRACKER_SECRET') ?? ''
const CRM_TRACKER_LEGACY_SECRET = Deno.env.get('CRM_TRACKER_LEGACY_SECRET') ?? ''

const sanitizeString = (value: unknown) => (typeof value === 'string' ? value.trim() : null)
const sanitizeEmail = (value: unknown) => {
  const sanitized = sanitizeString(value)
  return sanitized ? sanitized.toLowerCase() : null
}

const sanitizePhone = (value: unknown) => {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D/g, '')
  if (!digits) return null
  return digits.startsWith('+') ? digits : `+${digits}`
}

const sanitizeFingerprint = (value: unknown) => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
  if (!/^[0-9a-f]{64}$/.test(trimmed)) return null
  return trimmed
}

const sanitizeUUID = (value: unknown) => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(trimmed) ? trimmed : null
}

const normalizeStatus = (value: unknown, fallback: string) => {
  if (typeof value !== 'string') return fallback
  const normalized = value.toLowerCase()
  const allowed = ['lead_novo', 'em_atendimento', 'descartado', 'convertido']
  if (allowed.includes(normalized)) return normalized
  return fallback
}

type IncomingLead = {
  lead_first_name?: string
  lead_last_name?: string
  lead_email?: string
  lead_phone?: string
  vendedor_responsavel?: string
  origem?: string | null
  status_atendimento?: string | null
  motivo_desqualificacao?: string | null
  lead_status?: string | null
  notes?: string | null
  contact_fingerprint?: string | null
  pixel_config_id?: string | null
  utm_campaign?: string | null
  utm_source?: string | null
  utm_medium?: string | null
  utm_term?: string | null
  utm_content?: string | null
  utm_placement?: string | null
  utm_site_source_name?: string | null
  utmCampaign?: string | null
  utmSource?: string | null
  utmMedium?: string | null
  utmTerm?: string | null
  utmContent?: string | null
  utmPlacement?: string | null
  utmSiteSourceName?: string | null
  utm?: Record<string, unknown> | null
}

type RequestBody = {
  leads: IncomingLead[]
}

serve((req) =>
  withCors(req, async () => {
    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
    }

    if (!CRM_TRACKER_SECRET) {
      return jsonResponse({ error: 'CRM Tracker secret not configured.' }, { status: 500 })
    }

    let headerSecret = req.headers.get('x-crm-tracker-secret') ?? req.headers.get('X-CRM-TRACKER-SECRET')
    const usedFallback = !headerSecret
    if (!headerSecret) {
      headerSecret = CRM_TRACKER_SECRET
    }

    const isCurrentSecret = headerSecret === CRM_TRACKER_SECRET
    const isLegacySecret = !isCurrentSecret && !!CRM_TRACKER_LEGACY_SECRET && headerSecret === CRM_TRACKER_LEGACY_SECRET

    if (!isCurrentSecret && !isLegacySecret) {
      return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
    }

    if (usedFallback) {
      console.warn('Missing X-CRM-TRACKER-SECRET header. Falling back to current secret for compatibility.')
    } else if (isLegacySecret) {
      console.warn('Request authenticated with legacy CRM Tracker secret. Please rotate to the latest secret.')
    }

    const identifier = req.headers.get('x-forwarded-for') ?? req.headers.get('X-Forwarded-For') ?? 'unknown'
    const scope = 'crm-tracker-sync'

    if (isRateLimited(identifier, scope)) {
      return jsonResponse(
        {
          error: 'Too many requests from this source.',
          retry_after: Number(Deno.env.get('RATE_LIMIT_TTL') ?? '60'),
        },
        { status: 429 },
      )
    }

  let body: RequestBody
  try {
    body = await requireJson<RequestBody>(req)
  } catch (error) {
    if (error instanceof Response) return error
    return jsonResponse({ error: 'Payload inválido.' }, { status: 400 })
  }

  if (!body?.leads?.length) {
    return jsonResponse({ error: 'Nenhum lead informado.' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  const validLeads = [] as Array<Record<string, unknown>>
  const rejected: Array<{ lead: IncomingLead; reason: string }> = []

  for (const incoming of body.leads) {
    const firstName = sanitizeString(incoming.lead_first_name)
    const lastName = sanitizeString(incoming.lead_last_name)
    const email = sanitizeEmail(incoming.lead_email)
    const phone = sanitizePhone(incoming.lead_phone)
    const seller = sanitizeString(incoming.vendedor_responsavel)
    const fingerprint = sanitizeFingerprint(incoming.contact_fingerprint)
    const pixelConfigId = sanitizeUUID(incoming.pixel_config_id)

    if (!firstName || (!email && !phone)) {
      rejected.push({ lead: incoming, reason: 'Lead sem nome ou contato válido.' })
      continue
    }

    const leadStatus = normalizeStatus(incoming.lead_status, 'lead_novo')
    if (!fingerprint) {
      rejected.push({ lead: incoming, reason: 'Lead sem contact_fingerprint válido.' })
      continue
    }

    validLeads.push({
      lead_first_name: firstName,
      lead_last_name: lastName,
      lead_email: email,
      lead_phone: phone,
      vendedor_responsavel: seller,
      motivo_descarte: sanitizeString(incoming.motivo_desqualificacao),
      lead_status: leadStatus,
      contact_fingerprint: fingerprint,
      pixel_config_id: pixelConfigId,
      utm_campaign: extractUtmValue(incoming, 'campaign'),
      utm_source: extractUtmValue(incoming, 'source'),
      utm_medium: extractUtmValue(incoming, 'medium'),
      utm_term: extractUtmValue(incoming, 'term'),
      utm_content: extractUtmValue(incoming, 'content'),
      utm_placement: extractUtmValue(incoming, 'placement'),
      utm_site_source_name: extractUtmValue(incoming, 'site_source_name'),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
  }

  if (!validLeads.length) {
    return jsonResponse({ error: 'Nenhum lead válido para inserir.', rejected }, { status: 400 })
  }

  const { data: inserted, error: insertError } = await adminClient
    .from('leads_captura')
    .insert(validLeads)
    .select('id')

  if (insertError) {
    console.error('Failed to insert leads from CRM Tracker', insertError)
    return jsonResponse({ error: 'Erro ao inserir leads.', details: insertError.message }, { status: 500 })
  }

  const { error: logError } = await adminClient.from('logs_master').insert({
    user_id: null,
    user_email: null,
    user_name: null,
    action: 'crm_tracker:import',
    stage: 'integrations',
    details: {
      inserted: inserted?.length ?? 0,
      rejected: rejected.length,
    },
  })

  if (logError) {
    console.error('Failed to register CRM tracker log', logError)
  }

    return jsonResponse({
      success: true,
      inserted: inserted?.length ?? 0,
      rejected,
      remaining_quota: remainingQuota(identifier, scope),
    })
  }),
)
const extractUtmValue = (
  lead: IncomingLead,
  key: 'campaign' | 'source' | 'medium' | 'term' | 'content' | 'placement' | 'site_source_name',
) => {
  const snakeKey = `utm_${key}` as keyof IncomingLead
  const camelKey =
    key === 'site_source_name'
      ? ('utmSiteSourceName' as keyof IncomingLead)
      : (`utm${key.charAt(0).toUpperCase()}${key.slice(1)}` as keyof IncomingLead)

  const direct = lead[snakeKey] ?? lead[camelKey]
  if (typeof direct === 'string') {
    return sanitizeString(direct)
  }

  const nested = lead.utm && typeof lead.utm === 'object'
    ? (
      lead.utm[`utm_${key}`] ??
      lead.utm[key] ??
      (key === 'site_source_name'
        ? lead.utm['siteSourceName']
        : lead.utm[`${key[0]}${key.slice(1)}`])
    )
    : null

  return sanitizeString(typeof nested === 'string' ? nested : null)
}
