import { DEAL_STATUS_LABELS } from '@/features/deals/types'
import { LEAD_STATUS_LABELS } from '@/features/leads/types'

export const LEAD_STATUSES = Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}))

export const DEAL_STATUSES = Object.entries(DEAL_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}))

export const LEAD_VARIABLES = [
  { token: '{{lead_first_name}}', label: 'Primeiro nome do lead', sample: 'João' },
  { token: '{{lead_last_name}}', label: 'Sobrenome do lead', sample: 'Silva' },
  { token: '{{lead_email}}', label: 'Email do lead', sample: 'joao.silva@email.com' },
  { token: '{{lead_phone}}', label: 'Telefone do lead', sample: '+55 11999999999' },
  { token: '{{lead_status}}', label: 'Status atual do lead', sample: 'em_atendimento' },
]

export const DEAL_VARIABLES = [
  { token: '{{deal_full_name}}', label: 'Nome completo do negócio', sample: 'João da Silva' },
  { token: '{{deal_first_name}}', label: 'Primeiro nome do negócio', sample: 'João' },
  { token: '{{deal_last_name}}', label: 'Sobrenome do negócio', sample: 'Silva' },
  { token: '{{deal_email}}', label: 'Email do negócio', sample: 'joao.silva@email.com' },
  { token: '{{deal_phone}}', label: 'Telefone do negócio', sample: '+55 11988887777' },
  { token: '{{deal_valor_contrato}}', label: 'Valor do contrato', sample: '1499.90' },
  { token: '{{deal_forma_pagamento}}', label: 'Forma de pagamento', sample: 'Cartão - 12x' },
  { token: '{{vendedor_responsavel}}', label: 'ID do vendedor responsável', sample: 'user_123' },
]

export const DEFAULT_SAMPLE_CONTEXT = {
  lead: Object.fromEntries(LEAD_VARIABLES.map((item) => [item.token, item.sample])),
  deal: Object.fromEntries(DEAL_VARIABLES.map((item) => [item.token, item.sample])),
}
