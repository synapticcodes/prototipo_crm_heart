import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import type { ContractTemplate, ContractTemplateVariable } from '@/features/contracts/types'

export const useContractTemplatesAdmin = () => {
  const [templates, setTemplates] = useState<(ContractTemplate & { variables: ContractTemplateVariable[] })[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    const { data, error } = await supabase
      .from('contract_templates')
      .select('*, variables:contract_template_variables(*)')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to load contract templates', error)
      setError('Não foi possível carregar os templates de contrato.')
      setTemplates([])
    } else {
      setTemplates((data ?? []) as (ContractTemplate & { variables: ContractTemplateVariable[] })[])
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    void fetchTemplates()
  }, [fetchTemplates])

  const saveTemplate = useCallback(
    async (
      payload: Partial<ContractTemplate> & {
        id?: string
        variables: Array<Omit<ContractTemplateVariable, 'id' | 'template_id' | 'created_at'> & { id?: string }>
      },
    ) => {
      if (!payload.nome || payload.nome.trim() === '') {
        throw new Error('Informe o nome do template.')
      }

      const upsertPayload = {
        id: payload.id,
        nome: payload.nome.trim(),
        descricao: payload.descricao ?? null,
        storage_path: payload.storage_path ?? null,
        template_body: payload.template_body ?? null,
        ativo: payload.ativo ?? true,
      }

      const query = payload.id
        ? supabase.from('contract_templates').update(upsertPayload).eq('id', payload.id).select('id').maybeSingle()
        : supabase.from('contract_templates').insert(upsertPayload).select('id').maybeSingle()

      const { data, error } = await query

      if (error || !data) {
        console.error('Failed to save contract template', error)
        throw new Error('Não foi possível salvar o template.')
      }

      const templateId = (data as ContractTemplate).id

      const { error: deleteError } = await supabase
        .from('contract_template_variables')
        .delete()
        .eq('template_id', templateId)

      if (deleteError) {
        console.error('Failed to reset template variables', deleteError)
        throw new Error('Não foi possível atualizar as variáveis do template.')
      }

      if (payload.variables.length > 0) {
        const insertPayload = payload.variables.map((variable) => ({
          template_id: templateId,
          variable_key: variable.variable_key,
          source: variable.source,
          column_name: variable.column_name ?? null,
        }))

        const { error: insertError } = await supabase
          .from('contract_template_variables')
          .insert(insertPayload)

        if (insertError) {
          console.error('Failed to insert template variables', insertError)
          throw new Error('Não foi possível salvar as variáveis do template.')
        }
      }

      await fetchTemplates()
    },
    [fetchTemplates],
  )

  const deleteTemplate = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('contract_templates').delete().eq('id', id)

      if (error) {
        console.error('Failed to delete contract template', error)
        throw new Error('Não foi possível excluir o template.')
      }

      setTemplates((current) => current.filter((template) => template.id !== id))
    },
    [],
  )

  return {
    templates,
    isLoading,
    error,
    saveTemplate,
    deleteTemplate,
    refresh: fetchTemplates,
  }
}
