import { useEffect, useState } from 'react'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { InstanceFormModal } from '@/features/instances/components/instance-form-modal'
import { InstanceQrModal } from '@/features/instances/components/instance-qr-modal'
import { InstancesStats } from '@/features/instances/components/instances-stats'
import { InstancesTable } from '@/features/instances/components/instances-table'
import { useInstancesAdmin, type InstanceRecord } from '@/features/instances/hooks/use-instances-admin'

import styles from './instances-page.module.css'

export const InstancesPage = () => {
  const { profile } = useAuth()
  const {
    instances,
    aiEntities,
    stats,
    isLoading,
    error,
    createInstance,
    requestQrCode,
    deleteInstance,
    updateAiLink,
    syncInstanceStatus,
  } = useInstancesAdmin()

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [selectedInstance, setSelectedInstance] = useState<InstanceRecord | null>(null)
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isSyncingStatus, setIsSyncingStatus] = useState(false)

  if (profile?.role !== 'admin') {
    return (
      <section className={styles.section}>
        <p className={styles.error}>Acesso restrito. Esta área é exclusiva para administradores.</p>
      </section>
    )
  }

  const handleCreateInstance = async (values: { nome: string; ai_entidade?: string | null }) => {
    try {
      await createInstance(values)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
      throw error
    }
  }

  const handleViewQr = async (instance: InstanceRecord) => {
    try {
      const result = await requestQrCode(instance)
      setSelectedInstance(instance)
      setQrCode(result.qrCode ?? null)
      setQrModalOpen(true)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
    }
  }

  const handleDelete = async (instance: InstanceRecord) => {
    const confirmation = window.confirm(`Deseja realmente excluir a instância "${instance.nome}"?`)
    if (!confirmation) return

    try {
      await deleteInstance(instance)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
    }
  }

  useEffect(() => {
    if (!qrModalOpen || !selectedInstance) {
      setIsSyncingStatus(false)
      return
    }

    let cancelled = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null

    const pollStatus = async () => {
      if (cancelled) return
      setIsSyncingStatus(true)
      try {
        const data = await syncInstanceStatus(selectedInstance.id)
        const updatedRecord = data?.results?.find((item) => item.id === selectedInstance.id)
        if (updatedRecord?.status === 'open' || updatedRecord?.status === 'connected') {
          setIsSyncingStatus(false)
          return
        }
      } catch (error) {
        console.error('Failed to sync instance status during polling', error)
      }

      if (!cancelled) {
        timeoutId = setTimeout(pollStatus, 5000)
      }
    }

    pollStatus()

    return () => {
      cancelled = true
      if (timeoutId) clearTimeout(timeoutId)
    }
  }, [qrModalOpen, selectedInstance, syncInstanceStatus])

  const handleUpdateAi = async (instance: InstanceRecord, aiId: string | null) => {
    try {
      await updateAiLink(instance.id, aiId)
      setActionError(null)
    } catch (error) {
      setActionError((error as Error).message)
    }
  }

  return (
    <section className={styles.section}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Instâncias WhatsApp</h1>
          <p className={styles.subtitle}>
            Gerencie as instâncias Evolution API, conecte via QR Code e monitore o status operacional.
          </p>
        </div>
        <button type="button" className={styles.primaryButton} onClick={() => setIsModalOpen(true)}>
          Nova instância
        </button>
      </header>

      <InstancesStats
        total={stats.total}
        aguardando={stats.aguardando}
        conectadas={stats.conectadas}
        desconectadas={stats.desconectadas}
        outros={stats.outros}
      />

      {error ? <p className={styles.error}>{error}</p> : null}
      {actionError ? <p className={styles.error}>{actionError}</p> : null}

      <InstancesTable
        instances={instances}
        aiEntities={aiEntities}
        isLoading={isLoading}
        onViewQr={handleViewQr}
        onDelete={handleDelete}
        onUpdateAi={handleUpdateAi}
      />

      <InstanceFormModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateInstance}
        aiEntities={aiEntities}
      />

      <InstanceQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        instanceName={selectedInstance?.nome ?? ''}
        qrCode={qrCode}
        syncing={isSyncingStatus}
      />
    </section>
  )
}
