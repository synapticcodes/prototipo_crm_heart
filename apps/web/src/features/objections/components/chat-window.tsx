
import { useEffect, useRef, useState } from 'react'

import type { ChatMessage, ObjectionVote } from '@/features/objections/hooks/use-objection-chat'

import styles from './chat-window.module.css'

type ChatWindowProps = {
  messages: ChatMessage[]
  isSending: boolean
  onSend: (message: string) => Promise<void> | void
  voteAnswer: (recordId: string, vote: ObjectionVote) => Promise<void> | void
  voteLoadingId: string | null
  disabled?: boolean
}

const getRoleLabel = (role: ChatMessage['role']) => (role === 'user' ? 'Você' : 'Assistente')

export const ChatWindow = ({ messages, isSending, onSend, voteAnswer, voteLoadingId, disabled = false }: ChatWindowProps) => {
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled) return
    const value = draft.trim()
    if (!value) return
    await onSend(value)
    setDraft('')
  }

  return (
    <div className={styles.wrapper}>
      <div ref={listRef} className={styles.messages}>
        {messages.map((message) => (
          <div
            key={message.id}
            className={message.role === 'user' ? styles.messageUser : styles.messageAssistant}
          >
            <div className={styles.messageHeader}>
              <span className={styles.messageAuthor}>{getRoleLabel(message.role)}</span>
              <span className={styles.messageTime}>{new Date(message.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <p className={styles.messageContent}>{message.content}</p>
            {message.role === 'assistant' && message.recordId ? (
              <div className={styles.voteRow}>
                {message.vote ? (
                  <span className={styles.voteBadge}>
                    {message.vote === 'sim' ? 'Aprovado' : 'Precisa melhorar'}
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      className={styles.voteButtonPositive}
                      onClick={() => voteAnswer(message.recordId!, 'sim')}
                      disabled={voteLoadingId === message.recordId}
                    >
                      {voteLoadingId === message.recordId ? 'Enviando...' : 'Sim'}
                    </button>
                    <button
                      type="button"
                      className={styles.voteButtonNegative}
                      onClick={() => voteAnswer(message.recordId!, 'nao')}
                      disabled={voteLoadingId === message.recordId}
                    >
                      {voteLoadingId === message.recordId ? 'Enviando...' : 'Não'}
                    </button>
                  </>
                )}
              </div>
            ) : null}
            {message.status === 'error' ? (
              <p className={styles.error}>Falha ao enviar. Tente novamente.</p>
            ) : null}
          </div>
        ))}
      </div>

      <form className={styles.form} onSubmit={handleSubmit}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={disabled ? 'Selecione um lead para iniciar o chat' : 'Descreva a objeção do cliente...'}
          disabled={disabled || isSending}
          rows={3}
        />
        <button type="submit" className={styles.sendButton} disabled={disabled || isSending}>
          {isSending ? 'Enviando...' : 'Enviar objeção'}
        </button>
      </form>
    </div>
  )
}
