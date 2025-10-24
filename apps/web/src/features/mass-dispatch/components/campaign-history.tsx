import { format, parseISO } from 'date-fns'
import ptBR from 'date-fns/locale/pt-BR'

import type { MassDispatchLog, MassDispatchRecord } from '@/features/mass-dispatch/types'

import styles from './campaign-history.module.css'

type CampaignHistoryProps = {
  campaigns: MassDispatchRecord[]
  logs: MassDispatchLog[]
  isLoading?: boolean
}

const formatDateTime = (value: string | null) => {
  if (!value) return '—'
  try {
    return format(parseISO(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
  } catch {
    return value
  }
}

const formatStatus = (status: string) => {
  const map: Record<string, string> = {
    pending: 'Pendente',
    scheduled: 'Agendado',
    processing: 'Processando',
    completed: 'Concluído',
    failed: 'Falhou',
    cancelled: 'Cancelado',
  }
  return map[status] ?? status ?? '—'
}

export const CampaignHistory = ({ campaigns, logs, isLoading = false }: CampaignHistoryProps) => {
  return (
    <div className={styles.container}>
      <section className={styles.panel}>
        <header className={styles.header}>
          <h2>Campanhas recentes</h2>
          <p>Acompanhe o status dos disparos agendados nos últimos dias.</p>
        </header>
        {isLoading ? <p className={styles.helper}>Carregando campanhas...</p> : null}
        {!isLoading && !campaigns.length ? <p className={styles.helper}>Nenhum disparo registrado até o momento.</p> : null}

        <ul className={styles.list}>
          {campaigns.map((campaign) => (
            <li key={campaign.id} className={styles.item}>
              <div>
                <h3>{campaign.campaign_name}</h3>
                <p>
                  Status: <strong>{formatStatus(campaign.status)}</strong>
                </p>
                <p>
                  Público: <span>{campaign.audience_type ?? '—'}</span>
                </p>
              </div>
              <dl>
                <div>
                  <dt>Agendado</dt>
                  <dd>{formatDateTime(campaign.scheduled_at)}</dd>
                </div>
                <div>
                  <dt>Iniciado</dt>
                  <dd>{formatDateTime(campaign.created_at)}</dd>
                </div>
                <div>
                  <dt>Última atualização</dt>
                  <dd>{formatDateTime(campaign.updated_at)}</dd>
                </div>
                <div>
                  <dt>Envios</dt>
                  <dd>
                    {campaign.success_count ?? 0} ok / {campaign.error_count ?? 0} falhas
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.panel}>
        <header className={styles.header}>
          <h2>Logs recentes</h2>
          <p>Últimos eventos reportados durante a execução das campanhas.</p>
        </header>
        {!logs.length ? <p className={styles.helper}>Nenhum log encontrado.</p> : null}
        <ul className={styles.logs}>
          {logs.map((log) => (
            <li key={log.id}>
              <span className={styles.logTime}>{formatDateTime(log.created_at)}</span>
              <div>
                <p className={styles.logStatus}>{log.status ?? '—'}</p>
                <p className={styles.logMessage}>{log.message ?? 'Sem detalhes adicionais.'}</p>
                {log.recipient ? <p className={styles.logRecipient}>Destinatário: {log.recipient}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
