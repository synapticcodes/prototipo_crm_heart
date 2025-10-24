import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase-client'

export type AiMetricsSummary = {
  total_actions: number
  atendidos: number
  contactados: number
  transferidos: number
  descartados: number
}

export type AiLogRecord = {
  id: string
  lead_first_name: string | null
  lead_last_name: string | null
  temperatura: string | null
  resumo: string | null
  enviado_closer: boolean | null
  pontos: number | null
  updated_at: string | null
  created_at: string | null
  vendedor_responsavel: string | null
  closer_name: string | null
}

const defaultSummary: AiMetricsSummary = {
  total_actions: 0,
  atendidos: 0,
  contactados: 0,
  transferidos: 0,
  descartados: 0,
}

const PAGE_SIZE = 50

type RawLogRecord = Omit<AiLogRecord, 'closer_name'>

type LogsResult = {
  logs: AiLogRecord[]
  hasNextPage: boolean
}

type DateRange = {
  start?: string | null
  end?: string | null
}

const applyDateRange = (query: any, range: DateRange) => {
  let next = query
  if (range.start) {
    next = next.gte('updated_at', range.start)
  }
  if (range.end) {
    next = next.lte('updated_at', range.end)
  }
  return next
}

export const useAiMetrics = (page: number, range: DateRange = {}) => {
  const [summary, setSummary] = useState<AiMetricsSummary | null>(null)
  const [logs, setLogs] = useState<AiLogRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasNextPage, setHasNextPage] = useState(false)

  const fetchSummary = useCallback(async () => {
    const actionsQuery = applyDateRange(
      supabase
        .from('leads_captura')
        .select('id', { count: 'exact', head: true })
        .not('temperatura', 'is', null)
        .neq('temperatura', ''),
      range,
    )

    const transferidosQuery = applyDateRange(
      supabase.from('leads_captura').select('id', { count: 'exact', head: true }).eq('enviado_closer', true),
      range,
    )

    const descartadosQuery = applyDateRange(
      supabase.from('leads_captura').select('id', { count: 'exact', head: true }).eq('temperatura', 'FRIO'),
      range,
    )

    const [actionsResult, transferidosResult, descartadosResult] = await Promise.all([
      actionsQuery,
      transferidosQuery,
      descartadosQuery,
    ])

    if (actionsResult.error || transferidosResult.error || descartadosResult.error) {
      console.error(
        'Failed to load AI metrics summary',
        actionsResult.error || transferidosResult.error || descartadosResult.error,
      )
      throw new Error('Não foi possível carregar as métricas de IA.')
    }

    const atendidos = actionsResult.count ?? 0
    const transferidos = transferidosResult.count ?? 0
    const descartados = descartadosResult.count ?? 0
    const contactados = 0
    const totalActions = atendidos + contactados + transferidos + descartados

    return {
      total_actions: totalActions,
      atendidos,
      contactados,
      transferidos,
      descartados,
    }
  }, [range])

  const fetchLogs = useCallback(async (pageParam: number): Promise<LogsResult> => {
    const offset = pageParam * PAGE_SIZE

    let query = supabase
      .from('leads_captura')
      .select(
        'id, lead_first_name, lead_last_name, temperatura, resumo, enviado_closer, pontos, updated_at, created_at, vendedor_responsavel',
      )
      .or('temperatura.not.is.null,enviado_closer.eq.true')
      .order('updated_at', { ascending: false })

    query = applyDateRange(query, range)

    const { data, error } = await query.limit(PAGE_SIZE + 1, { offset })

    if (error) {
      console.error('Failed to load AI logs', error)
      throw new Error('Falha ao carregar atividades das AIs.')
    }

    const rawLogs = (data ?? []) as RawLogRecord[]

    const closerIds = Array.from(
      new Set(rawLogs.map((log) => log.vendedor_responsavel).filter((value): value is string => Boolean(value))),
    )

    let closerMap = new Map<string, string | null>()
    if (closerIds.length) {
      const { data: closers, error: closersError } = await supabase
        .from('equipe')
        .select('id, user_name')
        .in('id', closerIds)

      if (closersError) {
        console.error('Failed to load closers info', closersError)
      } else {
        closerMap = new Map(
          (closers ?? []).map((closer) => [closer.id as string, (closer.user_name as string | null) ?? null]),
        )
      }
    }

    const hasNext = rawLogs.length > PAGE_SIZE
    const trimmedLogs = hasNext ? rawLogs.slice(0, PAGE_SIZE) : rawLogs

    const decoratedLogs = trimmedLogs.map((log) => ({
      ...log,
      closer_name: log.vendedor_responsavel ? closerMap.get(log.vendedor_responsavel) ?? null : null,
    }))

    return { logs: decoratedLogs, hasNextPage: hasNext }
  }, [range])

  const fetchData = useCallback(
    async (pageParam: number) => {
      setIsLoading(true)
      setError(null)

      try {
        const [summaryData, logsResult] = await Promise.all([fetchSummary(), fetchLogs(pageParam)])
        setSummary(summaryData)
        setLogs(logsResult.logs)
        setHasNextPage(logsResult.hasNextPage)
      } catch (err) {
        setSummary(defaultSummary)
        setLogs([])
        setHasNextPage(false)
        setError((err as Error).message)
      } finally {
        setIsLoading(false)
      }
    },
    [fetchLogs, fetchSummary],
  )

  useEffect(() => {
    void fetchData(page)
  }, [fetchData, page])

  useEffect(() => {
    const channel = supabase
      .channel('leads_captura-ai-metrics')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads_captura' }, () => {
        void fetchData(page)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchData, page])

  return { summary, logs, isLoading, error, hasNextPage }
}
