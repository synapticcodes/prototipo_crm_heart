import { useCallback, useEffect, useMemo, useState } from 'react'

import { supabase } from '@/lib/supabase-client'

export type InstanceRecord = {
  id: string
  nome: string
  instance_id: string | null
  status: string
  qr_code: string | null
  whatsapp_number: string | null
  ai_entidade: string | null
  webhook_url: string | null
  created_at: string
  updated_at: string
}

export type AiEntityRecord = {
  id: string
  agente: string
  ativo: boolean
}

export const useInstancesAdmin = () => {
  const [instances, setInstances] = useState<InstanceRecord[]>([])
  const [aiEntities, setAiEntities] = useState<AiEntityRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchAll = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    const [instancesResult, aiResult] = await Promise.all([
      supabase.from('instancias').select('*').order('created_at', { ascending: false }),
      supabase.from('ais').select('id, agente, ativo').eq('ativo', true),
    ])

    if (instancesResult.error) {
      console.error('Failed to load instances', instancesResult.error)
      setError('Não foi possível carregar as instâncias.')
      setInstances([])
    } else {
      setInstances((instancesResult.data ?? []) as InstanceRecord[])
    }

    if (aiResult.error) {
      console.warn('Failed to load AI entities', aiResult.error)
      setAiEntities([])
    } else {
      setAiEntities((aiResult.data ?? []) as AiEntityRecord[])
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  const stats = useMemo(() => {
    const initial = {
      aguardando: 0,
      conectadas: 0,
      desconectadas: 0,
      outros: 0,
    }

    const categoryCounts = instances.reduce((acc, instance) => {
      const normalizedStatus = instance.status?.trim().toLowerCase()

      if (!normalizedStatus) {
        acc.outros += 1
        return acc
      }

      switch (normalizedStatus) {
        case 'connecting':
        case 'aguardando':
        case 'pending':
          acc.aguardando += 1
          break
        case 'open':
        case 'connected':
        case 'conectada':
          acc.conectadas += 1
          break
        case 'close':
        case 'closed':
        case 'desconectada':
        case 'disconnected':
          acc.desconectadas += 1
          break
        default:
          acc.outros += 1
      }

      return acc
    }, initial)

    const total = instances.length

    return {
      total,
      ...categoryCounts,
      outros: total - (categoryCounts.aguardando + categoryCounts.conectadas + categoryCounts.desconectadas),
    }
  }, [instances])

  const createInstance = useCallback(
    async (payload: { nome: string; ai_entidade?: string | null }) => {
      const { data, error } = await supabase.functions.invoke('evolution-instance-action', {
        body: {
          action: 'create',
          name: payload.nome,
          aiEntityId: payload.ai_entidade ?? null,
        },
      })

      if (error) {
        console.error('Failed to create instance', error)
        throw new Error(error.message ?? 'Erro ao criar instância.')
      }

      if (data?.error) {
        throw new Error(data.error)
      }

      await fetchAll()
      return data
    },
    [fetchAll],
  )

  const requestQrCode = useCallback(async (instance: InstanceRecord) => {
    if (!instance.instance_id) {
      throw new Error('Instância ainda não possui ID externo para gerar QR Code.')
    }

    const { data, error } = await supabase.functions.invoke('evolution-instance-action', {
      body: {
        action: 'get_qr',
        instanceId: instance.instance_id,
        recordId: instance.id,
      },
    })

    if (error) {
      console.error('Failed to fetch QR', error)
      throw new Error(error.message ?? 'Erro ao buscar QR Code.')
    }

    if (data?.error) {
      throw new Error(data.error)
    }

    await fetchAll()
    return data as { qrCode: string | null }
  }, [fetchAll])

  const deleteInstance = useCallback(async (instance: InstanceRecord) => {
    const { error, data } = await supabase.functions.invoke('evolution-instance-action', {
      body: { action: 'delete', instanceId: instance.instance_id, recordId: instance.id },
    })

    if (error) {
      console.error('Failed to delete instance', error)
      throw new Error(error.message ?? 'Erro ao remover instância.')
    }

    if (data?.error) {
      throw new Error(data.error)
    }

    await fetchAll()
  }, [fetchAll])

  const syncInstanceStatus = useCallback(
    async (instanceId: string) => {
      const { data, error } = await supabase.functions.invoke('evolution-instance-action', {
        body: { action: 'sync_status', instances: [instanceId] },
      })

      if (error) {
        console.error('Failed to sync instance status', error)
        throw new Error(error.message ?? 'Erro ao sincronizar status da instância.')
      }

      if (data?.error) {
        throw new Error(data.error)
      }

      await fetchAll()
      return data as { results?: Array<{ id: string; status: string; updated: boolean }> }
    },
    [fetchAll],
  )

  const updateAiLink = useCallback(async (instanceId: string, aiEntityId: string | null) => {
    const { error } = await supabase
      .from('instancias')
      .update({ ai_entidade: aiEntityId })
      .eq('id', instanceId)

    if (error) {
      console.error('Failed to update instance link', error)
      throw new Error('Não foi possível atualizar a instância.')
    }

    setInstances((current) =>
      current.map((instance) => (instance.id === instanceId ? { ...instance, ai_entidade: aiEntityId } : instance)),
    )
  }, [])

  return {
    instances,
    aiEntities,
    stats,
    isLoading,
    error,
    refresh: fetchAll,
    createInstance,
    requestQrCode,
    deleteInstance,
    updateAiLink,
    syncInstanceStatus,
  }
}
