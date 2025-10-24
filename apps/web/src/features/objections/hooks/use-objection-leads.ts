
import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import { useAuth } from '@/features/auth/hooks/use-auth'

type LeadSummary = {
  id: string
  lead_first_name: string | null
  lead_last_name: string | null
  lead_email: string | null
  lead_phone: string | null
  vendedor_responsavel: string | null
}

export type ObjectionLead = {
  id: string
  name: string
  email: string | null
  phone: string | null
}

const formatLeadName = (lead: LeadSummary) => {
  const first = lead.lead_first_name?.trim() ?? ''
  const last = lead.lead_last_name?.trim() ?? ''
  const full = `${first} ${last}`.trim()
  if (full.length === 0 && lead.lead_email) return lead.lead_email
  if (full.length === 0 && lead.lead_phone) return lead.lead_phone
  return full
}

export const useObjectionLeads = () => {
  const { profile } = useAuth()
  const [leads, setLeads] = useState<ObjectionLead[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLeads = useCallback(async () => {
    if (!profile?.id) return

    setIsLoading(true)
    setError(null)

    let query = supabase
      .from('leads_captura')
      .select('id, lead_first_name, lead_last_name, lead_email, lead_phone, vendedor_responsavel')
      .order('lead_first_name', { ascending: true })
      .order('lead_last_name', { ascending: true })

    if (profile.role !== 'admin') {
      query = query.eq('vendedor_responsavel', profile.id)
    }

    const { data, error } = await query

    if (error) {
      console.error('Failed to load leads for objection breaker', error)
      setError('Não foi possível carregar os seus leads.')
      setLeads([])
    } else {
      const items = (data ?? []) as LeadSummary[]
      setLeads(
        items.map((lead) => ({
          id: lead.id,
          name: formatLeadName(lead),
          email: lead.lead_email,
          phone: lead.lead_phone,
        })),
      )
    }

    setIsLoading(false)
  }, [profile?.id, profile?.role])

  useEffect(() => {
    void fetchLeads()
  }, [fetchLeads])

  return { leads, isLoading, error, refresh: fetchLeads }
}
