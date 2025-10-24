
import { LeadSelector } from '@/features/objections/components/lead-selector'
import { ChatWindow } from '@/features/objections/components/chat-window'
import { ContextPreview } from '@/features/objections/components/context-preview'
import { useObjectionLeads } from '@/features/objections/hooks/use-objection-leads'
import { useObjectionChat } from '@/features/objections/hooks/use-objection-chat'

import styles from './objections-page.module.css'

export const ObjectionsPage = () => {
  const { leads, isLoading: isLoadingLeads, error: leadsError } = useObjectionLeads()
  const {
    lead,
    setLead,
    messages,
    context,
    isLoading,
    isSending,
    error,
    voteLoadingId,
    hasLeadSelected,
    sendMessage,
    voteAnswer,
  } = useObjectionChat()

  return (
    <section className={styles.section}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Quebrador de objeções</h1>
          <p className={styles.subtitle}>
            Utilize o histórico de conversas para treinar o agente virtual e gerar respostas que superem as objeções do cliente.
          </p>
        </div>
      </header>

      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <LeadSelector
            leads={leads}
            activeLeadId={lead?.id ?? null}
            onSelect={setLead}
            isLoading={isLoadingLeads}
          />
          {leadsError ? <p className={styles.error}>{leadsError}</p> : null}
          <ContextPreview context={context} />
        </aside>

        <div className={styles.chatArea}>
          {error ? <p className={styles.error}>{error}</p> : null}
          {isLoading && hasLeadSelected ? <p className={styles.helper}>Carregando histórico...</p> : null}
          <ChatWindow
            messages={messages}
            isSending={isSending}
            onSend={sendMessage}
            voteAnswer={voteAnswer}
            voteLoadingId={voteLoadingId}
            disabled={!hasLeadSelected || isLoading}
          />
        </div>
      </div>
    </section>
  )
}
