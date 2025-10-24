
import { useMemo, useState } from 'react'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { AiEntitiesTable } from '@/features/ai/components/ai-entities-table'
import { AiEntityFormModal } from '@/features/ai/components/ai-entity-form-modal'
import { AiLogsFilters } from '@/features/ai/components/ai-logs-filters'
import { AiLogsTable } from '@/features/ai/components/ai-logs-table'
import { AiMetricsCards } from '@/features/ai/components/ai-metrics-cards'
import { useAiEntitiesAdmin, type AiEntity } from '@/features/ai/hooks/use-ai-entities-admin'
import { useAiMetrics } from '@/features/ai/hooks/use-ai-metrics'

import styles from './ais-page.module.css'

type DateFilterPreset = 'today' | 'week' | 'month' | 'custom'

const getPresetRange = (preset: Exclude<DateFilterPreset, 'custom'>) => {
  const now = new Date()
  const start = new Date(now)

  switch (preset) {
    case 'today': {
      start.setHours(0, 0, 0, 0)
      break
    }
    case 'week': {
      const day = now.getDay()
      const diff = now.getDate() - day + (day === 0 ? -6 : 1)
      start.setDate(diff)
      start.setHours(0, 0, 0, 0)
      break
    }
    case 'month': {
      start.setDate(1)
      start.setHours(0, 0, 0, 0)
      break
    }
    default:
      break
  }

  return { start: start.toISOString(), end: undefined as string | undefined }
}

const toStartOfDayISO = (value: string) => {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date.toISOString()
}

const toEndOfDayISO = (value: string) => {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date.toISOString()
}

export const AIsPage = () => {
  const { profile } = useAuth()
  const {
    entities,
    isLoading,
    error,
    upsertEntity,
    deleteEntity,
    toggleEntity,
  } = useAiEntitiesAdmin()
  const [logsPage, setLogsPage] = useState(0)
  const [activePreset, setActivePreset] = useState<DateFilterPreset>('today')
  const [customRange, setCustomRange] = useState<{ start?: string | null; end?: string | null }>({})

  const selectedRange = useMemo(() => {
    if (activePreset === 'custom') {
      return {
        start: customRange.start ? toStartOfDayISO(customRange.start) : undefined,
        end: customRange.end ? toEndOfDayISO(customRange.end) : undefined,
      }
    }

    return getPresetRange(activePreset)
  }, [activePreset, customRange.start, customRange.end])

  const {
    summary,
    logs,
    isLoading: isLoadingMetrics,
    error: metricsError,
    hasNextPage,
  } = useAiMetrics(logsPage, selectedRange)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedEntity, setSelectedEntity] = useState<AiEntity | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (profile?.role !== 'admin') {
    return (
      <section className={styles.section}>
        <p className={styles.error}>Acesso restrito. Esta área é exclusiva para administradores.</p>
      </section>
    )
  }

  const handleOpenCreate = () => {
    setSelectedEntity(null)
    setActionError(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (entity: AiEntity) => {
    setSelectedEntity(entity)
    setActionError(null)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setSelectedEntity(null)
  }

  const handleSubmit = async (payload: Partial<AiEntity> & { id?: string }) => {
    try {
      await upsertEntity(payload)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
      throw error
    }
  }

  const handleDelete = async (entity: AiEntity) => {
    const confirmation = window.confirm(`Deseja realmente excluir a AI "${entity.agente}"?`)
    if (!confirmation) return

    try {
      await deleteEntity(entity.id)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
    }
  }

  const handleToggle = async (entity: AiEntity) => {
    try {
      await toggleEntity(entity.id, !entity.ativo)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
    }
  }

  const handlePresetChange = (value: DateFilterPreset) => {
    setActivePreset(value)
    setLogsPage(0)
    if (value !== 'custom') {
      setCustomRange({})
    }
  }

  const handleCustomRangeChange = (key: 'start' | 'end', value: string) => {
    setCustomRange((current) => ({ ...current, [key]: value || null }))
    setLogsPage(0)
  }

  const handlePrevLogsPage = () => {
    if (logsPage === 0) return
    setLogsPage((current) => Math.max(0, current - 1))
  }

  const handleNextLogsPage = () => {
    if (!hasNextPage) return
    setLogsPage((current) => current + 1)
  }
  return (
    <section className={styles.section}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Inteligências artificiais</h1>
          <p className={styles.subtitle}>
            Cadastre agentes do Dify, conecte-os às instâncias do WhatsApp e monitore o desempenho em tempo real.
          </p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.primaryButton} onClick={handleOpenCreate}>
            Nova AI
          </button>
        </div>
      </header>

      {error ? <p className={styles.error}>{error}</p> : null}
      {actionError ? <p className={styles.error}>{actionError}</p> : null}

      <AiEntitiesTable
        entities={entities}
        isLoading={isLoading}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
        onToggle={handleToggle}
      />

      <section className={styles.metricsSection}>
        <div className={styles.metricsHeader}>
          <h2 className={styles.metricsTitle}>Métricas e atividade</h2>
          {isLoadingMetrics ? <span className={styles.helper}>Atualizando métricas...</span> : null}
        </div>
        {metricsError ? <p className={styles.error}>{metricsError}</p> : null}
        <AiMetricsCards summary={summary} />
        <div className={styles.logsCard}>
          <h3 className={styles.logsTitle}>Logs recentes</h3>
          <AiLogsFilters
            activePreset={activePreset}
            onPresetChange={handlePresetChange}
            customRange={customRange}
            onCustomRangeChange={handleCustomRangeChange}
          />
          <AiLogsTable logs={logs} />
          <div className={styles.logsPagination}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={handlePrevLogsPage}
              disabled={logsPage === 0 || isLoadingMetrics}
            >
              Anterior
            </button>
            <span className={styles.pageIndicator}>Página {logsPage + 1}</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={handleNextLogsPage}
              disabled={!hasNextPage || isLoadingMetrics}
            >
              Próxima
            </button>
          </div>
        </div>
      </section>

      <AiEntityFormModal
        open={isModalOpen}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
        initialData={selectedEntity ?? undefined}
      />
    </section>
  )
}
