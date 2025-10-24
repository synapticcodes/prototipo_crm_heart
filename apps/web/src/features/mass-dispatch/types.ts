export type AudienceType = 'lead' | 'deal' | 'csv' | 'manual'

export type CampaignStepType = 'text' | 'audio' | 'image'

export type CampaignStep = {
  id: string
  order: number
  type: CampaignStepType
  content: string
  delayMinutes: number
}

export type CampaignPayload = {
  campaignName: string
  audienceType: AudienceType
  leadStatuses: string[]
  dealStatuses: string[]
  startDate: string | null
  endDate: string | null
  manualTargets: string[]
  csvTargets: string[]
  instances: string[]
  funnel: CampaignStep[]
  scheduleAt: string | null
}

export type MassDispatchRecord = {
  id: string
  campaign_name: string
  audience_type: string
  status: string
  scheduled_at: string | null
  created_at: string
  updated_at: string | null
  total_recipients?: number | null
  success_count?: number | null
  error_count?: number | null
}

export type MassDispatchLog = {
  id: string
  campaign_id: string
  recipient: string | null
  status: string | null
  message: string | null
  created_at: string
}
