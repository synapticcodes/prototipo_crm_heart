import { CampaignForm } from '@/features/mass-dispatch/components/campaign-form'
import { CampaignHistory } from '@/features/mass-dispatch/components/campaign-history'
import { useMassDispatch } from '@/features/mass-dispatch/hooks/use-mass-dispatch'

import styles from './mass-dispatch-page.module.css'

export const MassDispatchPage = () => {
  const { instances, campaigns, logs, isLoading, isSubmitting, dispatchCampaign } = useMassDispatch()

  return (
    <section className={styles.section}>
      <header className={styles.header}>
        <h1 className={styles.title}>Disparos em massa</h1>
        <p className={styles.subtitle}>
          Crie campanhas multicanal com funil de mensagens, variáveis personalizadas e agendamento inteligente.
        </p>
        <p className={styles.helper}>
          Monte jornadas com texto, áudio ou imagem. As variáveis como <code>{'{{lead_first_name}}'}</code> e{' '}
          <code>{'{{deal_valor_contrato}}'}</code> são substituídas automaticamente durante o envio.
        </p>
      </header>

      <div className={styles.content}>
        <CampaignForm instances={instances} onSubmit={dispatchCampaign} isSubmitting={isSubmitting} />
        <CampaignHistory campaigns={campaigns} logs={logs} isLoading={isLoading} />
      </div>
    </section>
  )
}
