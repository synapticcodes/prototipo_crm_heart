import { useEffect, useState } from 'react'

import type { AiEntity } from '@/features/ai/hooks/use-ai-entities-admin'

import styles from './ai-entity-form-modal.module.css'

type AiEntityFormModalProps = {
  open: boolean
  onClose: () => void
  onSubmit: (payload: Partial<AiEntity> & { id?: string }) => Promise<void>
  initialData?: AiEntity | null
}

export const AiEntityFormModal = ({ open, onClose, onSubmit, initialData }: AiEntityFormModalProps) => {
  const [agente, setAgente] = useState('')
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null)
  const [ativo, setAtivo] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setAgente('')
      setWebhookUrl(null)
      setAtivo(true)
      setError(null)
      return
    }

    if (initialData) {
      setAgente(initialData.agente)
      setWebhookUrl(initialData.webhook_url ?? null)
      setAtivo(initialData.ativo)
    }
  }, [open, initialData])

  if (!open) return null

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!agente.trim()) {
      setError('Informe o nome da AI.')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      await onSubmit({
        id: initialData?.id,
        agente: agente.trim(),
        webhook_url: webhookUrl,
        ativo,
      })
      onClose()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true">
      <div className={styles.modal}>
        <header className={styles.header}>
          <h2 className={styles.title}>{initialData ? 'Editar AI' : 'Nova AI'}</h2>
          <button type="button" className={styles.closeButton} onClick={onClose}>
            Fechar
          </button>
        </header>

        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>Nome da AI</span>
            <input value={agente} onChange={(event) => setAgente(event.target.value)} required />
          </label>

          <label className={styles.field}>
            <span>Webhook</span>
            <input value={webhookUrl ?? ''} onChange={(event) => setWebhookUrl(event.target.value || null)} />
          </label>

          <label className={styles.field}>
            <span>Status</span>
            <select
              value={ativo ? 'active' : 'inactive'}
              onChange={(event) => setAtivo(event.target.value === 'active')}
              className={`${styles.statusSelect} ${ativo ? styles.statusActive : styles.statusInactive}`}
            >
              <option value="active">Ativo</option>
              <option value="inactive">Desativado</option>
            </select>
          </label>

          {error ? <p className={styles.error}>{error}</p> : null}

          <footer className={styles.footer}>
            <button type="button" className={styles.secondaryButton} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.primaryButton} disabled={isSaving}>
              {isSaving ? 'Salvando...' : 'Salvar'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
