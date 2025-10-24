
import type { LeadContextMessage } from '@/features/objections/hooks/use-objection-chat'

import styles from './context-preview.module.css'

type ContextPreviewProps = {
  context: LeadContextMessage[]
}

export const ContextPreview = ({ context }: ContextPreviewProps) => (
  <div className={styles.wrapper}>
    <h3 className={styles.title}>Histórico recente</h3>
    {context.length === 0 ? <p className={styles.helper}>Nenhum registro encontrado para este lead.</p> : null}
    <ul className={styles.list}>
      {context.map((entry) => (
        <li key={entry.id} className={styles.item}>
          <span className={styles.time}>{new Date(entry.created_at).toLocaleString('pt-BR')}</span>
          <span className={styles.direction}>{entry.direction}</span>
          <p className={styles.message}>{entry.content}</p>
        </li>
      ))}
    </ul>
  </div>
)
