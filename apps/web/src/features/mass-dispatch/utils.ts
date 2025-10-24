import type { CampaignStep } from '@/features/mass-dispatch/types'

export const createBlankStep = (order: number): CampaignStep => ({
  id: crypto.randomUUID(),
  order,
  type: 'text',
  content: '',
  delayMinutes: order === 0 ? 0 : 10,
})

export const normalizePhone = (raw: string): string => {
  return raw
    .replace(/[^0-9+]/g, '')
    .replace(/^(?!\+)/, '+')
}

export const buildPreviewMessage = (template: string, sample: Record<string, string>): string => {
  return template.replace(/{{\s*([\w_]+)\s*}}/g, (_, key: string) => {
    const token = `{{${key}}}`
    return sample[token] ?? ''
  })
}

export const parseCsvContent = async (file: File): Promise<string[]> => {
  const text = await file.text()
  return text
    .split(/\r?\n|,|;/)
    .map((item) => item.trim())
    .filter(Boolean)
}
