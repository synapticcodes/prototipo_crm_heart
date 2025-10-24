
import { useMemo, useState } from 'react'

import type { ObjectionLead } from '@/features/objections/hooks/use-objection-leads'

import styles from './lead-selector.module.css'

type LeadSelectorProps = {
  leads: ObjectionLead[]
  activeLeadId: string | null
  onSelect: (lead: ObjectionLead | null) => void
  isLoading?: boolean
}

export const LeadSelector = ({ leads, activeLeadId, onSelect, isLoading = false }: LeadSelectorProps) => {
  const [searchTerm, setSearchTerm] = useState('')

  const filteredLeads = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    if (!term) return leads
    return leads.filter((lead) => {
      const nameMatches = lead.name.toLowerCase().includes(term)
      const emailMatches = lead.email?.toLowerCase().includes(term)
      const phoneMatches = lead.phone?.toLowerCase().includes(term)
      return nameMatches || emailMatches || phoneMatches
    })
  }, [leads, searchTerm])

  return (
    <div className={styles.wrapper}>
      <label className={styles.searchLabel}>
        <span>Lead</span>
        <input
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Digite o nome ou email"
          disabled={isLoading || leads.length === 0}
        />
      </label>

      <div className={styles.list}>
        {isLoading ? <p className={styles.helper}>Carregando leads...</p> : null}
        {!isLoading && filteredLeads.length === 0 ? (
          <p className={styles.helper}>Nenhum lead encontrado.</p>
        ) : null}
        {!isLoading
          ? filteredLeads.map((lead) => {
              const isActive = activeLeadId === lead.id
              return (
                <button
                  key={lead.id}
                  type="button"
                  className={isActive ? styles.leadButtonActive : styles.leadButton}
                  onClick={() => onSelect(isActive ? null : lead)}
                >
                  <span className={styles.leadName}>{lead.name}</span>
                  <span className={styles.leadMeta}>
                    {lead.email ?? lead.phone ?? 'Sem contato' }
                  </span>
                </button>
              )
            })
          : null}
      </div>
    </div>
  )
}
