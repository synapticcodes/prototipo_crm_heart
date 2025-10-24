import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'

import { withCors } from '../_shared/http.ts'
import { createAdminClient, getUserFromRequest, jsonResponse, requireJson } from '../_shared/supabaseClient.ts'

const EVOLUTION_API_URL = Deno.env.get('EVOLUTION_API_URL') ?? ''
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY') ?? ''
const NTFY_URL = Deno.env.get('NTFY_URL') ?? ''
const INTERNAL_SYNC_SECRET = Deno.env.get('INTERNAL_SYNC_SECRET') ?? ''

const collectIdentifiers = (...values: Array<string | null | undefined>) => {
  const identifiers = new Set<string>()
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed.length > 0) {
        identifiers.add(trimmed)
      }
    }
  }
  return Array.from(identifiers)
}

const notifyInstanceDisconnect = async (name: string | null, instanceId: string | null) => {
  if (!NTFY_URL) return

  const message = name
    ? `Instância ${name} foi desconectada.`
    : instanceId
      ? `Instância ${instanceId} foi desconectada.`
      : 'Uma instância foi desconectada.'

  try {
    await fetch(NTFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: message,
    })
  } catch (error) {
    console.error('Failed to notify NTFY about disconnect', error)
  }
}

const buildEvolutionUrl = (endpoint: string) => {
  const base = EVOLUTION_API_URL.replace(/\/+$/, '')
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  return `${base}${path}`
}

const callEvolutionApi = async (endpoint: string, options: RequestInit = {}) => {
  if (!EVOLUTION_API_URL || !EVOLUTION_API_KEY) {
    return {
      simulated: true,
      data: {
        instance: {
          instanceId: crypto.randomUUID().slice(0, 8),
          status: 'aguardando',
        },
        qrCode: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${crypto.randomUUID()}`,
        hash: {
          apikey: crypto.randomUUID().replace(/-/g, ''),
        },
      },
    }
  }

  const response = await fetch(buildEvolutionUrl(endpoint), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${EVOLUTION_API_KEY}`,
      apikey: EVOLUTION_API_KEY,
      ...(options.headers ?? {}),
    },
  })

  if (!response.ok) {
    const text = await response.text()
    console.error('Evolution API error', response.status, text)
    throw new Error(`Evolution API retornou erro ${response.status}: ${text}`)
  }

  try {
    return await response.json()
  } catch {
    return {}
  }
}

type Payload =
  | { action: 'create'; name: string; aiEntityId?: string | null }
  | { action: 'get_qr'; instanceId: string | null; recordId?: string | null }
  | { action: 'delete'; instanceId: string | null; recordId?: string | null }
  | { action: 'sync_status'; instances?: string[] | null }

serve((req) =>
  withCors(req, async () => {
    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, { status: 405 })
    }

    const internalSecretHeader = req.headers.get('X-Internal-Secret') ?? req.headers.get('x-internal-secret')
    const isInternal = Boolean(INTERNAL_SYNC_SECRET && internalSecretHeader === INTERNAL_SYNC_SECRET)

    const { user, client } = isInternal
      ? { user: { id: 'internal-cron', role: 'admin' } as { id: string; role: string }, client: createAdminClient() }
      : await getUserFromRequest(req)

    if (!isInternal) {
      if (!user) {
        return jsonResponse({ error: 'Unauthorized' }, { status: 401 })
      }

      const { data: profile, error: profileError } = await client
        .from('equipe')
        .select('role')
        .eq('id', user.id)
        .maybeSingle()

      if (profileError || !profile || profile.role !== 'admin') {
        return jsonResponse({ error: 'Acesso restrito a administradores.' }, { status: 403 })
      }
    }

    let body: Payload
    try {
      body = await requireJson<Payload>(req)
    } catch (error) {
      if (error instanceof Response) return error
      return jsonResponse({ error: 'Invalid request body' }, { status: 400 })
    }

    const adminClient = createAdminClient()

    try {
      if (body.action === 'create') {
        if (!body.name) {
          return jsonResponse({ error: 'Nome é obrigatório.' }, { status: 400 })
        }

        const generatedToken = crypto.randomUUID().replace(/-/g, '')

        const evoResponse = await callEvolutionApi('/instance/create', {
          method: 'POST',
          body: JSON.stringify({
            instanceName: body.name,
            token: generatedToken,
            integration: 'WHATSAPP-BAILEYS',
          }),
        })

        const instanceData = (evoResponse?.instance ?? null) as Record<string, unknown> | null
        const instanceId =
          (instanceData?.instanceId as string | undefined) ??
          (evoResponse?.instance_id as string | undefined) ??
          crypto.randomUUID().slice(0, 8)
        const qrCode =
          (evoResponse?.qrCode as string | null | undefined) ??
          (instanceData?.qrcode as string | null | undefined) ??
          null
        const status =
          (instanceData?.status as string | undefined) ??
          (evoResponse?.status as string | undefined) ??
          'aguardando'
        const baileysToken =
          (instanceData?.token as string | undefined) ??
          (evoResponse?.hash?.apikey as string | undefined) ??
          generatedToken

        const { error: insertError } = await adminClient.from('instancias').insert({
          nome: body.name,
          instance_id: instanceId,
          status,
          qr_code: qrCode,
          ai_entidade: body.aiEntityId ?? null,
        })

        if (insertError) {
          console.error('Failed to insert instance', insertError)
          throw new Error('Não foi possível registrar a instância.')
        }

        return jsonResponse({ success: true, instanceId, qrCode, status, token: baileysToken })
      }

      if (body.action === 'get_qr') {
        if (!body.instanceId) {
          return jsonResponse({ error: 'instanceId é obrigatório.' }, { status: 400 })
        }

        let instanceRow: { id: string; nome: string | null; instance_id: string | null } | null = null

        if (body.recordId) {
          const { data: row, error: rowError } = await adminClient
            .from('instancias')
            .select('id, nome, instance_id')
            .eq('id', body.recordId)
            .maybeSingle()

          if (rowError) {
            console.warn('Failed to load instance row by id for QR request', rowError)
          } else {
            instanceRow = row
          }
        } else if (body.instanceId) {
          const { data: row, error: rowError } = await adminClient
            .from('instancias')
            .select('id, nome, instance_id')
            .eq('instance_id', body.instanceId)
            .maybeSingle()

          if (rowError) {
            console.warn('Failed to load instance row by instance_id for QR request', rowError)
          } else {
            instanceRow = row
          }
        }

        const identifiers = collectIdentifiers(instanceRow?.nome, instanceRow?.instance_id, body.instanceId)

        let evoResponse: Record<string, unknown> | null = null
        let lastError: unknown = null

        for (const identifier of identifiers) {
          try {
            evoResponse = await callEvolutionApi(`/instance/connect/${identifier}`, {
              method: 'GET',
            })
            break
          } catch (error) {
            console.error('Evolution API connect failed for identifier', identifier, error)
            lastError = error
          }
        }

        if (!evoResponse) {
          throw lastError instanceof Error
            ? lastError
            : new Error('Não foi possível obter o QR Code da Evolution API.')
        }

        const pairingCode =
          (evoResponse?.pairingCode as string | undefined) ??
          (evoResponse?.pairing_code as string | undefined) ??
          null
        const connectCode =
          (evoResponse?.code as string | undefined) ??
          (evoResponse?.qrcode as string | undefined) ??
          null
        const qrCode =
          (evoResponse?.qrCode as string | undefined) ??
          (evoResponse?.qr_code as string | undefined) ??
          (connectCode
            ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(connectCode)}`
            : null)

        let updateQuery = adminClient
          .from('instancias')
          .update({ qr_code: qrCode, updated_at: new Date().toISOString() })

        if (body.recordId) {
          updateQuery = updateQuery.eq('id', body.recordId)
        } else {
          updateQuery = updateQuery.eq('instance_id', body.instanceId)
        }

        const { error: updateError } = await updateQuery

        if (updateError) {
          console.error('Failed to update QR code', updateError)
        }

        return jsonResponse({ success: true, qrCode, pairingCode, code: connectCode })
      }

      if (body.action === 'delete') {
        if (!body.instanceId && !body.recordId) {
          return jsonResponse({ error: 'Parâmetros insuficientes para excluir a instância.' }, { status: 400 })
        }

        let instanceRow: { id: string; nome: string | null; instance_id: string | null } | null = null

        if (body.recordId) {
          const { data: row, error: rowError } = await adminClient
            .from('instancias')
            .select('id, nome, instance_id')
            .eq('id', body.recordId)
            .maybeSingle()

          if (rowError) {
            console.warn('Failed to load instance row by id for delete', rowError)
          } else {
            instanceRow = row
          }
        }

        if (!instanceRow && body.instanceId) {
          const { data: row, error: rowError } = await adminClient
            .from('instancias')
            .select('id, nome, instance_id')
            .eq('instance_id', body.instanceId)
            .maybeSingle()

          if (rowError) {
            console.warn('Failed to load instance row by instance_id for delete', rowError)
          } else {
            instanceRow = row
          }
        }

        const identifiers = collectIdentifiers(instanceRow?.instance_id, body.instanceId, instanceRow?.nome)

        let remoteDeleted = false

        for (const identifier of identifiers) {
          const pathIdentifier = encodeURIComponent(identifier)
          const payload: Record<string, unknown> = { instance: identifier }
          if (instanceRow?.nome && instanceRow.nome !== identifier) {
            payload.instanceName = instanceRow.nome
          }

          try {
            await callEvolutionApi(`/instance/delete/${pathIdentifier}`, {
              method: 'DELETE',
              body: JSON.stringify(payload),
            })
            remoteDeleted = true
            break
          } catch (error) {
            if (error instanceof Error && error.message.includes('404')) {
              console.warn('Evolution API delete returned 404 for identifier', identifier)
              continue
            }
            console.error('Evolution API delete failed for identifier', identifier, error)
          }
        }

        if (!remoteDeleted) {
          console.warn('Não foi possível remover a instância na Evolution API', identifiers)
        }

        let deleteQuery = adminClient.from('instancias').delete()

        if (body.recordId) {
          deleteQuery = deleteQuery.eq('id', body.recordId)
        } else if (body.instanceId) {
          deleteQuery = deleteQuery.eq('instance_id', body.instanceId)
        }

        const { error: deleteError } = await deleteQuery

        if (deleteError) {
          console.error('Failed to delete instance record', deleteError)
          throw new Error('Não foi possível remover a instância.')
        }

        return jsonResponse({ success: true })
      }

      if (body.action === 'sync_status') {
        const instanceIds = Array.isArray(body.instances) && body.instances.length ? body.instances : null

        let query = adminClient.from('instancias').select('id, nome, instance_id, status, updated_at')
        if (instanceIds) {
          query = query.in('id', instanceIds)
        }

        const { data: rows, error: loadError } = await query

        if (loadError) {
          console.error('Failed to load instances for status sync', loadError)
          return jsonResponse({ error: 'Não foi possível carregar as instâncias.' }, { status: 500 })
        }

        const results: Array<Record<string, unknown>> = []
        const runStartedAt = new Date().toISOString()
        const queriedInstances =
          rows?.map((row) => ({
            id: row.id,
            nome: row.nome ?? null,
            instance_id: row.instance_id ?? null,
            status: row.status ?? null,
          })) ?? []

        for (const row of rows ?? []) {
          const identifiers = collectIdentifiers(row.nome, row.instance_id)

          if (!identifiers.length) {
            results.push({
              id: row.id,
              status: row.status,
              updated: false,
              error: 'Instância sem identificadores válidos.',
            })
            continue
          }

          let evoResponse: Record<string, unknown> | null = null
          let lastError: unknown = null

          for (const identifier of identifiers) {
            try {
              evoResponse = await callEvolutionApi(`/instance/connectionState/${identifier}`, {
                method: 'GET',
              })
              break
            } catch (error) {
              console.error('Evolution API status fetch failed for identifier', identifier, error)
              lastError = error
            }
          }

          if (!evoResponse) {
            results.push({
              id: row.id,
              status: row.status,
              updated: false,
              error:
                lastError instanceof Error
                  ? lastError.message
                  : 'Não foi possível consultar o status na Evolution API.',
            })
            continue
          }

          const statusCandidates: Array<unknown> = [
            evoResponse?.status,
            evoResponse?.connectionState,
            evoResponse?.instance?.status,
            evoResponse?.instance?.state,
            evoResponse?.response?.status,
            evoResponse?.response?.state,
            evoResponse?.response?.instance?.status,
          ]

          const newStatusRaw = statusCandidates.find((candidate) => {
            if (typeof candidate === 'string') return candidate.trim().length > 0
            if (typeof candidate === 'number') return true
            return false
          })

          if (newStatusRaw === undefined) {
            results.push({
              id: row.id,
              status: row.status,
              updated: false,
              warning: 'Evolution API não retornou status.',
              rawResponse: evoResponse,
            })
            continue
          }

          const newStatus = String(newStatusRaw).trim().toLowerCase()
          const currentStatus =
            typeof row.status === 'string' ? row.status.trim().toLowerCase() : null
          const statusChanged = currentStatus !== newStatus
          const becameClosed = newStatus === 'close' || newStatus === 'closed' || newStatus.includes('desconect')

          const udpateNeeded =
            statusChanged || new Date(row.updated_at ?? 0).getTime() < Date.now() - 2 * 60 * 1000

          if (udpateNeeded) {
            const { error: updateError } = await adminClient
              .from('instancias')
              .update({ status: newStatus, updated_at: new Date().toISOString() })
              .eq('id', row.id)

            if (updateError) {
              console.error('Failed to update status during sync', updateError)
              results.push({
                id: row.id,
                status: row.status,
                updated: false,
                error: 'Falha ao atualizar status local.',
              })
              continue
            }

            if (statusChanged && becameClosed) {
              await notifyInstanceDisconnect(row.nome ?? null, row.instance_id ?? null)
            }

            results.push({
              id: row.id,
              status: newStatus,
              updated: true,
              statusChanged,
            })
          } else {
            results.push({
              id: row.id,
              status: row.status,
              updated: false,
              statusChanged: false,
            })
          }
        }

        const userIdForLog = !isInternal && user ? (user as { id: string }).id : null
        const userEmailForLog =
          !isInternal && user && 'email' in (user as Record<string, unknown>)
            ? ((user as Record<string, unknown>).email as string | null)
            : null
        const userNameForLog =
          !isInternal && user && 'user_metadata' in (user as Record<string, unknown>)
            ? (((user as Record<string, unknown>).user_metadata as Record<string, unknown>)?.full_name as
                | string
                | null
                | undefined) ?? null
            : null

        const { error: logError } = await adminClient.from('logs_master').insert({
          user_id: userIdForLog,
          user_email: userEmailForLog,
          user_name: userNameForLog,
          action: 'evolution:sync_status',
          stage: 'integrations',
          details: {
            runStartedAt,
            internal: isInternal,
            instanceFilter: instanceIds,
            queriedInstances,
            results,
          },
        })

        if (logError) {
          console.error('Failed to register evolution sync_status log', logError)
        }

        return jsonResponse({ success: true, results })
      }

      return jsonResponse({ error: 'Ação inválida.' }, { status: 400 })
    } catch (error) {
      console.error('Evolution instance action error', error)
      if (body?.action === 'sync_status') {
        try {
          const errorMessage = error instanceof Error ? error.message : String(error)
          const errorStack = error instanceof Error ? error.stack ?? null : null
          const userIdForLog = !isInternal && user ? (user as { id: string }).id : null
          const userEmailForLog =
            !isInternal && user && 'email' in (user as Record<string, unknown>)
              ? ((user as Record<string, unknown>).email as string | null)
              : null
          const userNameForLog =
            !isInternal && user && 'user_metadata' in (user as Record<string, unknown>)
              ? (((user as Record<string, unknown>).user_metadata as Record<string, unknown>)?.full_name as
                  | string
                  | null
                  | undefined) ?? null
              : null

          const { error: logError } = await adminClient.from('logs_master').insert({
            user_id: userIdForLog,
            user_email: userEmailForLog,
            user_name: userNameForLog,
            action: 'evolution:sync_status:error',
            stage: 'integrations',
            details: {
              internal: isInternal,
              instanceFilter: Array.isArray(body.instances) ? body.instances : null,
              error: errorMessage,
              stack: errorStack,
            },
          })

          if (logError) {
            console.error('Failed to register evolution sync_status error log', logError)
          }
        } catch (logException) {
          console.error('Failed to log sync_status error details', logException)
        }
      }
      return jsonResponse({ error: (error as Error).message }, { status: 500 })
    }
  }),
)
