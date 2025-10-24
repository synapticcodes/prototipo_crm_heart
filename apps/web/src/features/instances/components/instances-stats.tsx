import styles from './instances-stats.module.css'

type InstancesStatsProps = {
  total: number
  aguardando: number
  conectadas: number
  desconectadas: number
  outros: number
}

const formatLabel = (label: string) => label.replace(/^./, (c) => c.toUpperCase())

export const InstancesStats = ({ total, aguardando, conectadas, desconectadas, outros }: InstancesStatsProps) => {
  const items = [
    { label: 'Total', value: total },
    { label: 'Aguardando', value: aguardando },
    { label: 'Conectadas', value: conectadas },
    { label: 'Desconectadas', value: desconectadas },
    { label: 'Outros', value: outros },
  ]

  return (
    <div className={styles.wrapper}>
      {items.map((item) => (
        <div key={item.label} className={styles.card}>
          <span className={styles.title}>{formatLabel(item.label)}</span>
          <strong className={styles.value}>{item.value}</strong>
        </div>
      ))}
    </div>
  )
}
