const TTL_SECONDS = Number(Deno.env.get('RATE_LIMIT_TTL') ?? '60')
const MAX_REQUESTS = Number(Deno.env.get('RATE_LIMIT_MAX') ?? '60')

const cache = new Map<string, { hits: number; expiresAt: number }>()

const getKey = (identifier: string, scope: string) => `${scope}:${identifier}`

export const isRateLimited = (identifier: string, scope: string) => {
  const now = Date.now()
  const key = getKey(identifier, scope)
  const bucket = cache.get(key)

  if (!bucket || bucket.expiresAt <= now) {
    cache.set(key, { hits: 1, expiresAt: now + TTL_SECONDS * 1000 })
    return false
  }

  if (bucket.hits >= MAX_REQUESTS) {
    return true
  }

  bucket.hits += 1
  cache.set(key, bucket)
  return false
}

export const remainingQuota = (identifier: string, scope: string) => {
  const key = getKey(identifier, scope)
  const bucket = cache.get(key)
  if (!bucket) return MAX_REQUESTS - 1
  return Math.max(MAX_REQUESTS - bucket.hits, 0)
}

export const resetQuota = (identifier: string, scope: string) => {
  const key = getKey(identifier, scope)
  cache.delete(key)
}
