import { useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import type { ContractTemplateWithVariables } from '@/features/contracts/types'

export const useContractTemplates = () => {
  const [templates, setTemplates] = useState<ContractTemplateWithVariables[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchTemplates = async () => {
      setIsLoading(true)
      setError(null)

      const { data, error } = await supabase
        .from('contract_templates')
        .select('*, variables:contract_template_variables(*)')
        .eq('ativo', true)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Failed to load contract templates', error)
        setError('Não foi possível carregar os templates de contrato.')
        setTemplates([])
      } else {
        setTemplates((data ?? []) as ContractTemplateWithVariables[])
      }

      setIsLoading(false)
    }

    void fetchTemplates()
  }, [])

  return { templates, isLoading, error }
}
