import { useState } from 'react'
import type { FormEvent } from 'react'

import type { UserRole } from '@/features/auth/types'

import styles from './team-invite-form.module.css'

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'Administrador' },
  { value: 'vendedor', label: 'Vendedor' },
]

type TeamInviteFormProps = {
  isInviting: boolean
  infoMessage: string | null
  onInvite: (payload: { email: string; role: UserRole }) => Promise<{ ok: boolean; message?: string }>
}

export const TeamInviteForm = ({ isInviting, infoMessage, onInvite }: TeamInviteFormProps) => {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('vendedor')
  const [formError, setFormError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    if (!email) {
      setFormError('Informe o e-mail para enviar o convite.')
      return
    }

    const result = await onInvite({ email, role })

    if (result.ok) {
      setEmail('')
      return
    }

    if (result.message) {
      setFormError(result.message)
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.fieldsRow}>
        <label className={styles.field}>
          <span className={styles.label}>E-mail corporativo</span>
          <input
            type="email"
            placeholder="exemplo@empresa.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={isInviting}
            className={styles.input}
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Função</span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as UserRole)}
            disabled={isInviting}
            className={styles.select}
            required
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {formError ? <p className={styles.error}>{formError}</p> : null}
      {infoMessage ? <p className={styles.info}>{infoMessage}</p> : null}

      <button type="submit" className={styles.submitButton} disabled={isInviting}>
        {isInviting ? 'Enviando convite...' : 'Enviar convite'}
      </button>
    </form>
  )
}
