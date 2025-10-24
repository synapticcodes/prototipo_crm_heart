export type UserRole = 'admin' | 'vendedor'

export type UserProfile = {
  id: string
  user_name: string | null
  user_email: string
  role: UserRole
  ip_address: string | null
  geolocation: Record<string, unknown> | null
  status: string | null
  last_activity: string | null
  created_at?: string | null
  updated_at?: string | null
}
