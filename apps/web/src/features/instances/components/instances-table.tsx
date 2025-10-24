import styles from './instances-table.module.css'

import type { AiEntityRecord, InstanceRecord } from '@/features/instances/hooks/use-instances-admin'

type InstancesTableProps = {
  instances: InstanceRecord[]
  aiEntities: AiEntityRecord[]
  isLoading: boolean
  onViewQr: (instance: InstanceRecord) => void
  onDelete: (instance: InstanceRecord) => void
  onUpdateAi: (instance: InstanceRecord, aiId: string | null) => void
}

const formatDateTime = (value: string) => new Date(value).toLocaleString('pt-BR')

export const InstancesTable = ({
  instances,
  aiEntities,
  isLoading,
  onViewQr,
  onDelete,
  onUpdateAi,
}: InstancesTableProps) => (
  <div className={styles.wrapper}>
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Nome</th>
          <th>Status</th>
          <th>Instância</th>
          <th>Vinculada à AI</th>
          <th>Atualizado</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {isLoading ? (
          <tr>
            <td colSpan={6} className={styles.empty}>Carregando instâncias...</td>
          </tr>
        ) : null}
        {!isLoading && instances.length === 0 ? (
          <tr>
            <td colSpan={6} className={styles.empty}>Nenhuma instância cadastrada.</td>
          </tr>
        ) : null}
        {instances.map((instance) => (
          <tr key={instance.id}>
            <td>{instance.nome}</td>
            <td>{instance.status ?? '—'}</td>
            <td>{instance.instance_id ?? '—'}</td>
            <td>
              <select
                value={instance.ai_entidade ?? ''}
                onChange={(event) => onUpdateAi(instance, event.target.value || null)}
              >
                <option value="">Nenhuma</option>
                {aiEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.agente}
                  </option>
                ))}
              </select>
            </td>
            <td>{formatDateTime(instance.updated_at)}</td>
            <td>
              <div className={styles.actions}>
                <button type="button" className={styles.secondaryButton} onClick={() => onViewQr(instance)}>
                  QR Code
                </button>
                <button type="button" className={styles.deleteButton} onClick={() => onDelete(instance)}>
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
