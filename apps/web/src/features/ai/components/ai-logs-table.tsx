import styles from './ai-logs-table.module.css'

import type { AiLogRecord } from '@/features/ai/hooks/use-ai-metrics'

const formatDateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString('pt-BR') : '—'

const formatLeadName = (log: AiLogRecord) => {
  const first = log.lead_first_name?.trim() ?? ''
  const last = log.lead_last_name?.trim() ?? ''
  const full = [first, last].filter(Boolean).join(' ')
  return full || '—'
}

type AiLogsTableProps = {
  logs: AiLogRecord[]
}

export const AiLogsTable = ({ logs }: AiLogsTableProps) => (
  <div className={styles.wrapper}>
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Lead</th>
          <th>Temperatura</th>
          <th>Resumo</th>
          <th>Pontos</th>
          <th>Enviado ao closer</th>
          <th>Closer</th>
          <th>Atualizado</th>
        </tr>
      </thead>
      <tbody>
        {logs.length === 0 ? (
          <tr>
            <td colSpan={7} className={styles.empty}>Nenhum registro encontrado.</td>
          </tr>
        ) : (
          logs.map((log) => (
            <tr key={log.id}>
              <td>{formatLeadName(log)}</td>
              <td>{log.temperatura ?? '—'}</td>
              <td>{log.resumo ?? '—'}</td>
              <td>{log.pontos ?? '—'}</td>
              <td>{log.enviado_closer ? 'Sim' : 'Não'}</td>
              <td>{log.closer_name ?? '—'}</td>
              <td>{formatDateTime(log.updated_at ?? log.created_at)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
)
