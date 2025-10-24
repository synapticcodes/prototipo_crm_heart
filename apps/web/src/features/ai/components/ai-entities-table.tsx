import styles from './ai-entities-table.module.css'

import type { AiEntity } from '@/features/ai/hooks/use-ai-entities-admin'

type AiEntitiesTableProps = {
  entities: AiEntity[]
  isLoading: boolean
  onEdit: (entity: AiEntity) => void
  onDelete: (entity: AiEntity) => void
  onToggle: (entity: AiEntity) => void
}

const formatDate = (value: string) => new Date(value).toLocaleString('pt-BR')

export const AiEntitiesTable = ({ entities, isLoading, onEdit, onDelete, onToggle }: AiEntitiesTableProps) => (
  <div className={styles.wrapper}>
    <table className={styles.table}>
      <thead>
        <tr>
          <th>AI</th>
          <th>Webhook</th>
          <th>Status</th>
          <th>Atualizado</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {isLoading ? (
          <tr>
            <td colSpan={5} className={styles.empty}>Carregando AIs...</td>
          </tr>
        ) : null}
        {!isLoading && entities.length === 0 ? (
          <tr>
            <td colSpan={5} className={styles.empty}>Nenhuma AI cadastrada.</td>
          </tr>
        ) : null}
        {entities.map((entity) => (
          <tr key={entity.id}>
            <td>{entity.agente}</td>
            <td>{entity.webhook_url ?? '—'}</td>
            <td>
              <button
                type="button"
                className={`${styles.statusButton} ${entity.ativo ? styles.statusActive : styles.statusInactive}`}
                onClick={() => onToggle(entity)}
              >
                {entity.ativo ? 'Ativa' : 'Inativa'}
              </button>
            </td>
            <td>{formatDate(entity.updated_at)}</td>
            <td>
              <div className={styles.actions}>
                <button type="button" className={styles.secondaryButton} onClick={() => onEdit(entity)}>
                  Editar
                </button>
                <button type="button" className={styles.deleteButton} onClick={() => onDelete(entity)}>
                  Excluir
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)
