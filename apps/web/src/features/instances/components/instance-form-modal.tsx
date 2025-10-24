import { useEffect, useState } from 'react'

import type { AiEntityRecord } from '@/features/instances/hooks/use-instances-admin'

import styles from './instance-form-modal.module.css'

type InstanceFormModalProps = {
  open: boolean
  onClose: () => void
  onSubmit: (payload: { nome: string; ai_entidade?: string | null }) => Promise<void>
  aiEntities: AiEntityRecord[]
}

export const InstanceFormModal = ({ open, onClose, onSubmit, aiEntities }: InstanceFormModalProps) => {
  const [nome, setNome] = useState('')
  const [aiEntity, setAiEntity] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setNome('')
      setAiEntity(null)
      setError(null)
      setIsSaving(false)
    }
  }, [open])

  if (!open) return null

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!nome.trim()) {
      setError('Informe um nome para a instância.')
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      await onSubmit({ nome: nome.trim(), ai_entidade: aiEntity })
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
          <h2 className={styles.title}>Nova instância</h2>
          <button type="button" className={styles.closeButton} onClick={onClose}>
            Fechar
          </button>
        </header>

        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>Nome da instância</span>
            <input value={nome} onChange={(event) => setNome(event.target.value)} placeholder="Ex: Instância Comercial" />
          </label>

          <label className={styles.field}>
            <span>Entidade de IA vinculada</span>
            <select value={aiEntity ?? ''} onChange={(event) => setAiEntity(event.target.value || null)}>
              <option value="">Nenhuma</option>
              {aiEntities.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.agente}
                </option>
              ))}
            </select>
          </label>

          {error ? <p className={styles.error}>{error}</p> : null}

          <footer className={styles.footer}>
            <button type="button" className={styles.secondaryButton} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.primaryButton} disabled={isSaving}>
              {isSaving ? 'Criando...' : 'Criar instância'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
