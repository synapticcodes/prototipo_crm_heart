
import { useCallback, useMemo, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import { getExternalSupabaseClient } from '@/lib/external-supabase-client'
import { env } from '@/config/env'
import { useAuth } from '@/features/auth/hooks/use-auth'
import type { ObjectionLead } from '@/features/objections/hooks/use-objection-leads'

export type ChatRole = 'user' | 'assistant'
export type ObjectionVote = 'sim' | 'nao'

export type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  createdAt: string
  status?: 'sending' | 'sent' | 'error'
  recordId?: string
  vote?: ObjectionVote | null
  messageId?: string | null
}

export type LeadContextMessage = {
  id: string
  content: string
  direction: 'inbound' | 'outbound' | 'system'
  created_at: string
}

type ExternalContextRow = {
  id?: string
  message?: string
  direction?: string
  created_at?: string
}

type ContextApiMessage = {
  id?: string
  content?: string
  direction?: string
  created_at?: string
}

type ObjectionRecord = {
  id: string
  lead_id: string
  user_id: string | null
  objection: string
  resposta: string
  voto: ObjectionVote | null
  conversation_id: string | null
  message_id: string | null
  created_at: string
}

type HistoryPayloadItem = {
  role: ChatRole
  content: string
}

const buildHistoryPayload = (messages: ChatMessage[], currentPrompt: string): HistoryPayloadItem[] => {
  const history = messages
    .filter((message) => message.status !== 'error')
    .map((message) => ({ role: message.role, content: message.content }))
  history.push({ role: 'user', content: currentPrompt })
  return history.slice(-10)
}

const fetchLeadContext = async (leadId: string) => {
  const externalClient = getExternalSupabaseClient()
  if (externalClient) {
    try {
      const { data, error } = await externalClient
        .from('lead_conversations')
        .select('id, message, direction, created_at')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: true })
        .limit(50)

      if (error) {
        console.warn('Failed to load external lead context', error)
        return [] as LeadContextMessage[]
      }

      return (data ?? []).map((item: ExternalContextRow) => ({
        id: item.id ?? crypto.randomUUID(),
        content: item.message ?? '',
        direction: item.direction ?? 'system',
        created_at: item.created_at ?? new Date().toISOString(),
      }))
    } catch (error) {
      console.warn('Unexpected error retrieving external context', error)
    }
  }

  if (env.contextApiUrl) {
    try {
      const response = await fetch(`${env.contextApiUrl.replace(/\/$/, '')}/leads/${leadId}/context`)
      if (!response.ok) {
        console.warn('Context API returned an error', response.status)
        return []
      }
      const payload = await response.json()
      if (Array.isArray(payload?.messages)) {
        return (payload.messages as ContextApiMessage[]).map((message) => ({
          id: message.id ?? crypto.randomUUID(),
          content: message.content ?? '',
          direction: message.direction ?? 'system',
          created_at: message.created_at ?? new Date().toISOString(),
        })) as LeadContextMessage[]
      }
    } catch (error) {
      console.warn('Failed to fetch context API data', error)
    }
  }

  return [] as LeadContextMessage[]
}

export const useObjectionChat = () => {
  const { profile } = useAuth()
  const [lead, setLead] = useState<ObjectionLead | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [context, setContext] = useState<LeadContextMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [voteLoadingId, setVoteLoadingId] = useState<string | null>(null)

  const resetState = useCallback(() => {
    setMessages([])
    setContext([])
    setConversationId(null)
    setError(null)
  }, [])

  const loadLead = useCallback(
    async (nextLead: ObjectionLead | null) => {
      setLead(nextLead)
      resetState()
      if (!nextLead) return

      setIsLoading(true)
      setError(null)

      try {
        const [contextMessages, historyResult] = await Promise.all([
          fetchLeadContext(nextLead.id),
          supabase
            .from('quebrador_obj')
            .select('id, lead_id, user_id, objection, resposta, voto, conversation_id, message_id, created_at')
            .eq('lead_id', nextLead.id)
            .order('created_at', { ascending: true }),
        ])

        setContext(contextMessages)

        if (historyResult.error) {
          console.error('Failed to load objection breaker history', historyResult.error)
          throw new Error('Não foi possível carregar o histórico deste lead.')
        }

        const history = (historyResult.data ?? []) as ObjectionRecord[]
        const mapped: ChatMessage[] = []
        let lastConversationId: string | null = null

        history.forEach((record) => {
          mapped.push({
            id: `${record.id}-user`,
            role: 'user',
            content: record.objection,
            createdAt: record.created_at,
            status: 'sent',
          })
          mapped.push({
            id: `${record.id}-assistant`,
            role: 'assistant',
            content: record.resposta,
            createdAt: record.created_at,
            status: 'sent',
            recordId: record.id,
            vote: record.voto,
            messageId: record.message_id,
          })
          if (record.conversation_id) {
            lastConversationId = record.conversation_id
          }
        })

        setMessages(mapped)
        setConversationId(lastConversationId)
      } catch (error) {
        setError((error as Error).message)
      } finally {
        setIsLoading(false)
      }
    },
    [resetState],
  )

  const sendMessage = useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim()
      if (!lead || !profile?.id || trimmed.length === 0) {
        return
      }

      const tempId = `temp-${Date.now()}`
      const createdAt = new Date().toISOString()

      setMessages((current) => [
        ...current,
        { id: tempId, role: 'user', content: trimmed, createdAt, status: 'sending' },
      ])
      setError(null)
      setIsSending(true)

      try {
        const historyPayload = buildHistoryPayload(messages, trimmed)
        const { data, error } = await supabase.functions.invoke('dify-agent-action', {
          body: {
            action: 'objection_breaker',
            leadId: lead.id,
            prompt: trimmed,
            conversationId,
            history: historyPayload,
            userId: profile.id,
            leadName: lead.name,
          },
        })

        if (error) {
          throw new Error(error.message ?? 'Falha ao processar a objeção.')
        }

        const reply = typeof data?.reply === 'string' ? data.reply : 'Não foi possível gerar uma resposta agora.'
        const nextConversationId = data?.conversationId ?? conversationId
        const messageId = data?.messageId ?? null

        const { data: record, error: insertError } = await supabase
          .from('quebrador_obj')
          .insert({
            lead_id: lead.id,
            user_id: profile.id,
            objection: trimmed,
            resposta: reply,
            voto: null,
            conversation_id: nextConversationId,
            message_id: messageId,
          })
          .select()
          .maybeSingle()

        if (insertError || !record) {
          throw new Error('Não foi possível salvar a resposta gerada.')
        }

        setConversationId(record.conversation_id ?? nextConversationId ?? null)

        setMessages((current) => {
          const withoutTemp = current.filter((message) => message.id !== tempId)
          const userMessage: ChatMessage = {
            id: `${record.id}-user`,
            role: 'user',
            content: record.objection,
            createdAt: record.created_at,
            status: 'sent',
          }
          const assistantMessage: ChatMessage = {
            id: `${record.id}-assistant`,
            role: 'assistant',
            content: record.resposta,
            createdAt: record.created_at,
            status: 'sent',
            recordId: record.id,
            vote: record.voto,
            messageId: record.message_id,
          }
          return [...withoutTemp, userMessage, assistantMessage]
        })
      } catch (error) {
        setMessages((current) =>
          current.map((message) =>
            message.id === tempId
              ? { ...message, status: 'error' }
              : message,
          ),
        )
        setError((error as Error).message)
      } finally {
        setIsSending(false)
      }
    },
    [conversationId, lead, messages, profile?.id],
  )

  const voteAnswer = useCallback(
    async (recordId: string, vote: ObjectionVote) => {
      setVoteLoadingId(recordId)
      setError(null)

      try {
        const { data, error } = await supabase
          .from('quebrador_obj')
          .update({ voto: vote })
          .eq('id', recordId)
          .select()
          .maybeSingle()

        if (error || !data) {
          throw new Error('Não foi possível registrar o voto.')
        }

        const messageId = data.message_id as string | null

        setMessages((current) =>
          current.map((message) =>
            message.recordId === recordId
              ? { ...message, vote, status: 'sent' }
              : message,
          ),
        )

        if (messageId) {
          await supabase.functions.invoke('dify-agent-action', {
            body: {
              action: 'objection_feedback',
              messageId,
              vote,
            },
          })
        }
      } catch (error) {
        setError((error as Error).message)
      } finally {
        setVoteLoadingId(null)
      }
    },
    [],
  )

  const hasLeadSelected = useMemo(() => Boolean(lead), [lead])

  return {
    lead,
    setLead: loadLead,
    messages,
    context,
    conversationId,
    isLoading,
    isSending,
    error,
    voteLoadingId,
    hasLeadSelected,
    sendMessage,
    voteAnswer,
  }
}
