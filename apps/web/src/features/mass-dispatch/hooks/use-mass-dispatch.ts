import { useCallback, useEffect, useMemo, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import type {
  CampaignPayload,
  MassDispatchLog,
  MassDispatchRecord,
} from '@/features/mass-dispatch/types'

export type InstanceSummary = {
  id: string
  nome: string
  status: string
}

const CAMPAIGNS_LIMIT = 25
const LOGS_LIMIT = 100

export const useMassDispatch = () => {
  const [instances, setInstances] = useState<InstanceSummary[]>([])
  const [campaigns, setCampaigns] = useState<MassDispatchRecord[]>([])
  const [logs, setLogs] = useState<MassDispatchLog[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchInstances = useCallback(async () => {
    const { data, error } = await supabase
      .from('instancias')
      .select('id, nome, status')
      .order('nome', { ascending: true })

    if (error) {
      console.error('Failed to load instances for mass dispatch', error)
      setInstances([])
      return
    }

    setInstances((data ?? []) as InstanceSummary[])
  }, [])

  const fetchHistory = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    const [campaignsResult, logsResult] = await Promise.all([
      supabase
        .from('disparos_em_massa')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(CAMPAIGNS_LIMIT),
      supabase
        .from('disparos_em_massa_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(LOGS_LIMIT),
    ])

    if (campaignsResult.error) {
      console.error('Failed to load mass dispatch campaigns', campaignsResult.error)
      setError('Não foi possível carregar os disparos em massa.')
      setCampaigns([])
    } else {
      setCampaigns((campaignsResult.data ?? []) as MassDispatchRecord[])
    }

    if (logsResult.error) {
      console.warn('Failed to load mass dispatch logs', logsResult.error)
      setLogs([])
    } else {
      setLogs((logsResult.data ?? []) as MassDispatchLog[])
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    void fetchInstances()
    void fetchHistory()
  }, [fetchInstances, fetchHistory])

  const dispatchCampaign = useCallback(
    async (payload: CampaignPayload) => {
      setIsSubmitting(true)
      setError(null)

      const { data, error } = await supabase.functions.invoke('mass-dispatch-execute', {
        body: payload,
      })

      if (error) {
        console.error('Failed to execute mass dispatch', error)
        setIsSubmitting(false)
        throw new Error(error.message ?? 'Falha ao agendar o disparo.')
      }

      if (data?.error) {
        setIsSubmitting(false)
        throw new Error(data.error)
      }

      await fetchHistory()
      setIsSubmitting(false)
      return data
    },
    [fetchHistory],
  )

  const pendingCampaigns = useMemo(
    () => campaigns.filter((item) => ['scheduled', 'processing', 'pending'].includes(item.status ?? '')),
    [campaigns],
  )

  return {
    instances,
    campaigns,
    logs,
    isLoading,
    isSubmitting,
    error,
    dispatchCampaign,
    refresh: fetchHistory,
    pendingCampaigns,
  }
}
