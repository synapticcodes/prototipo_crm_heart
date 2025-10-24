import { useCallback, useEffect, useMemo, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import type { LeadRecord, LeadStatus } from '@/features/leads/types'

export type LeadsByStatus = Record<LeadStatus, LeadRecord[]>

const initialState: LeadsByStatus = {
  lead_novo: [],
  em_atendimento: [],
  descartado: [],
  convertido: [],
}

type FetchOpts = {
  searchTerm?: string
  startDate?: string | null
  endDate?: string | null
}

const buildQuery = ({ searchTerm, startDate, endDate }: FetchOpts) => {
  let query = supabase.from('leads_captura').select('*').order('created_at', { ascending: false })

  if (searchTerm) {
    const term = searchTerm.trim()
    query = query.or(
      `lead_first_name.ilike.%${term}%,lead_last_name.ilike.%${term}%,lead_email.ilike.%${term}%,lead_phone.ilike.%${term}%`,
    )
  }

  if (startDate) {
    query = query.gte('created_at', startDate)
  }

  if (endDate) {
    query = query.lte('created_at', endDate)
  }

  return query
}

export const useLeadsKanban = () => {
  const [leads, setLeads] = useState<LeadRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLeads = useCallback(async (options: FetchOpts = {}) => {
    setIsLoading(true)
    setError(null)

    const query = buildQuery(options)
    const { data, error: fetchError } = await query

    if (fetchError) {
      console.error('Failed to load leads', fetchError)
      setError('Não foi possível carregar os leads.')
      setLeads([])
    } else {
      setLeads((data ?? []) as LeadRecord[])
    }

    setIsLoading(false)
  }, [])

  const updateLeadStatus = useCallback(async (leadId: string, status: LeadStatus, motivo?: string | null) => {
    if (status === 'convertido') {
      const { error: rpcError } = await supabase.rpc('convert_lead_to_deal', { p_lead_id: leadId })

      if (rpcError) {
        console.error('Failed to convert lead to deal', rpcError)
        throw new Error('Não foi possível converter o lead em negócio.')
      }

      setLeads((current) =>
        current.map((lead) => (lead.id === leadId ? { ...lead, lead_status: 'convertido' } : lead)),
      )
      return
    }

    const { data, error: updateError } = await supabase
      .from('leads_captura')
      .update({ lead_status: status, motivo_descarte: motivo ?? null })
      .eq('id', leadId)
      .select()
      .maybeSingle()

    if (updateError) {
      console.error('Failed to update lead status', updateError)
      throw new Error('Não foi possível atualizar o lead. Tente novamente.')
    }

    if (!data) {
      throw new Error('Lead não encontrado.')
    }

    setLeads((current) => current.map((lead) => (lead.id === leadId ? (data as LeadRecord) : lead)))
  }, [])

  const deleteLead = useCallback(async (leadId: string) => {
    const { error: deleteError } = await supabase.from('leads_captura').delete().eq('id', leadId)

    if (deleteError) {
      console.error('Failed to delete lead', deleteError)
      throw new Error('Não foi possível excluir o lead. Tente novamente.')
    }

    setLeads((current) => current.filter((lead) => lead.id !== leadId))
  }, [])

  const leadsByStatus = useMemo(() => {
    return leads.reduce<LeadsByStatus>((acc, lead) => {
      if (!acc[lead.lead_status]) {
        acc[lead.lead_status] = []
      }
      acc[lead.lead_status].push(lead)
      return acc
    }, structuredClone(initialState))
  }, [leads])

  useEffect(() => {
    const channel = supabase
      .channel('leads_captura-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'leads_captura',
        },
        (payload) => {
          if (payload.eventType === 'DELETE' && payload.old?.id) {
            setLeads((current) => current.filter((lead) => lead.id !== payload.old?.id))
            return
          }

          if (payload.new && typeof payload.new === 'object' && 'id' in payload.new) {
            const updatedLead = payload.new as LeadRecord
            setLeads((current) => {
              const next = current.filter((lead) => lead.id !== updatedLead.id)
              next.unshift(updatedLead)
              return next
            })
          }
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  return {
    leads,
    leadsByStatus,
    isLoading,
    error,
    fetchLeads,
    updateLeadStatus,
    deleteLead,
  }
}
