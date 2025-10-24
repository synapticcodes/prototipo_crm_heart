import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase-client'

export type AiEntity = {
  id: string
  agente: string
  webhook_url: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export const useAiEntitiesAdmin = () => {
  const [entities, setEntities] = useState<AiEntity[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchEntities = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    const { data, error } = await supabase.from('ais').select('*').order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to load AI entities', error)
      setError('Não foi possível carregar as entidades de IA.')
      setEntities([])
    } else {
      setEntities((data ?? []) as AiEntity[])
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    void fetchEntities()
  }, [fetchEntities])

  const upsertEntity = useCallback(async (payload: Partial<AiEntity> & { id?: string }) => {
    if (!payload.agente || payload.agente.trim() === '') {
      throw new Error('Informe o nome da AI.')
    }

    const upsertPayload = {
      id: payload.id,
      agente: payload.agente.trim(),
      webhook_url: payload.webhook_url ?? null,
      ativo: payload.ativo ?? true,
    }

    const query = payload.id
      ? supabase.from('ais').update(upsertPayload).eq('id', payload.id).select().maybeSingle()
      : supabase.from('ais').insert(upsertPayload).select().maybeSingle()

    const { data, error } = await query

    if (error || !data) {
      console.error('Failed to save AI entity', error)
      throw new Error('Não foi possível salvar a entidade.')
    }

    await fetchEntities()
  }, [fetchEntities])

  const deleteEntity = useCallback(async (id: string) => {
    const { error } = await supabase.from('ais').delete().eq('id', id)

    if (error) {
      console.error('Failed to delete AI entity', error)
      throw new Error('Não foi possível excluir a entidade.')
    }

    setEntities((current) => current.filter((entity) => entity.id !== id))
  }, [])

  const toggleEntity = useCallback(async (id: string, ativo: boolean) => {
    const { error } = await supabase.from('ais').update({ ativo }).eq('id', id)

    if (error) {
      console.error('Failed to toggle AI entity', error)
      throw new Error('Não foi possível atualizar a entidade.')
    }

    setEntities((current) => current.map((entity) => (entity.id === id ? { ...entity, ativo } : entity)))
  }, [])

  return {
    entities,
    isLoading,
    error,
    refresh: fetchEntities,
    upsertEntity,
    deleteEntity,
    toggleEntity,
  }
}
