import styles from './ai-metrics-cards.module.css'

import type { AiMetricsSummary } from '@/features/ai/hooks/use-ai-metrics'

type AiMetricsCardsProps = {
  summary: AiMetricsSummary | null
}

const defaultSummary: AiMetricsSummary = {
  total_actions: 0,
  atendidos: 0,
  contactados: 0,
  transferidos: 0,
  descartados: 0,
}

export const AiMetricsCards = ({ summary }: AiMetricsCardsProps) => {
  const data = summary ?? defaultSummary
  const cards = [
    { label: 'Ações totais', value: data.total_actions },
    { label: 'Atendidos', value: data.atendidos },
    { label: 'Contactados', value: data.contactados },
    { label: 'Transferidos', value: data.transferidos },
    { label: 'Descartados', value: data.descartados },
  ]

  return (
    <div className={styles.wrapper}>
      {cards.map((card) => (
        <div key={card.label} className={styles.card}>
          <span className={styles.label}>{card.label}</span>
          <strong className={styles.value}>{card.value}</strong>
        </div>
      ))}
    </div>
  )
}
