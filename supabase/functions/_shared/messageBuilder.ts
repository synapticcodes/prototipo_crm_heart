export const buildMessage = (template: string, data: Record<string, unknown>) => {
  return template.replace(/{{\s*([\w_]+)\s*}}/g, (_, key) => {
    const normalizedKey = String(key)
    const value = data[normalizedKey] ?? data[`deal_${normalizedKey}`] ?? data[`lead_${normalizedKey}`]
    return value !== undefined && value !== null ? String(value) : ''
  })
}
