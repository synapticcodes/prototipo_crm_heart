const RAG_SUPABASE_URL = Deno.env.get('RAG_SUPABASE_URL') ?? ''
const RAG_SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('RAG_SUPABASE_SERVICE_ROLE_KEY') ?? ''
const RAG_SUPABASE_TABLE = Deno.env.get('RAG_SUPABASE_TABLE') ?? 'conversas'

export type ConversationReplicationPayload = {
  messageId?: string | null
  leadId?: string | null
  dealId?: string | null
  instanceId?: string | null
  direction: 'incoming' | 'outgoing'
  channel: 'whatsapp' | 'evolution' | 'internal'
  sender?: string | null
  recipient?: string | null
  messageType: 'text' | 'audio' | 'image' | 'document' | string
  content: Record<string, unknown> | string
  metadata?: Record<string, unknown> | null
  occurredAt?: string
}

const hasRagConfiguration = () => Boolean(RAG_SUPABASE_URL && RAG_SUPABASE_SERVICE_ROLE_KEY)

export const replicateConversation = async (payload: ConversationReplicationPayload) => {
  if (!hasRagConfiguration()) return

  try {
    const body = Array.isArray(payload) ? payload : [payload]

    await fetch(`${RAG_SUPABASE_URL}/rest/v1/${RAG_SUPABASE_TABLE}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: RAG_SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${RAG_SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(
        body.map((item) => ({
          message_id: item.messageId ?? null,
          lead_id: item.leadId ?? null,
          deal_id: item.dealId ?? null,
          instance_id: item.instanceId ?? null,
          direction: item.direction,
          channel: item.channel,
          sender: item.sender ?? null,
          recipient: item.recipient ?? null,
          message_type: item.messageType,
          content: typeof item.content === 'string' ? { text: item.content } : item.content,
          metadata: item.metadata ?? null,
          occurred_at: item.occurredAt ?? new Date().toISOString(),
        })),
      ),
    })
  } catch (error) {
    console.error('Failed to replicate conversation to RAG Supabase', error)
  }
}
