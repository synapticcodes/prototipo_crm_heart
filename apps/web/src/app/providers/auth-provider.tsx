import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { AuthContext } from '@/app/providers/auth-context'
import { supabase } from '@/lib/supabase-client'
import type { AuthContextValue } from '@/app/providers/auth-context'
import type { UserProfile } from '@/features/auth/types'

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<AuthContextValue['session']>(null)
  const [isSessionLoading, setIsSessionLoading] = useState(true)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const geolocationRequestRef = useRef(false)

  useEffect(() => {
    let isMounted = true

    const getInitialSession = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (!isMounted) return

      if (error) {
        console.error('Failed to load session', error)
        setSession(null)
      } else {
        setSession(data.session ?? null)
      }

      setIsSessionLoading(false)
    }

    void getInitialSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)

      if (!nextSession) {
        setProfile(null)
        setProfileError(null)
        geolocationRequestRef.current = false
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  const loadProfile = useCallback(async () => {
    if (!session?.user) {
      setProfile(null)
      setProfileError(null)
      setIsProfileLoading(false)
      return
    }

    setIsProfileLoading(true)
    setProfileError(null)

    try {
      const { data, error } = await supabase
        .from('equipe')
        .select(
          `id, user_name, user_email, role, ip_address, geolocation, status, last_activity, created_at, updated_at`,
        )
        .eq('id', session.user.id)
        .maybeSingle<UserProfile>()

      if (error) {
        console.error('Failed to load user profile', error)
        setProfileError('Não foi possível carregar os dados do usuário.')
        setProfile(null)
        return
      }

      setProfile(data ?? null)
    } catch (error) {
      console.error('Unexpected error while loading profile', error)
      setProfileError('Erro inesperado ao carregar os dados do usuário.')
      setProfile(null)
    } finally {
      setIsProfileLoading(false)
    }
  }, [session?.user])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  useEffect(() => {
    const collectGeolocation = async () => {
      if (!session?.user || geolocationRequestRef.current) return
      if (profile?.ip_address && profile.geolocation) {
        geolocationRequestRef.current = true
        return
      }

      const accessToken =
        session?.access_token ??
        (await supabase.auth
          .getSession()
          .then(({ data }) => data.session?.access_token)
          .catch((error) => {
            console.error('Failed to load session before geolocation', error)
            return null
          }))

      if (!accessToken) {
        console.warn('Skipping geolocation update: missing access token')
        return
      }

      geolocationRequestRef.current = true

      try {
        const { error } = await supabase.functions.invoke('collect-user-geolocation', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        })

        if (error) {
          console.error('Failed to collect geolocation', error)
          geolocationRequestRef.current = false
          return
        }

        await loadProfile()
      } catch (error) {
        console.error('Unexpected error when collecting geolocation', error)
        geolocationRequestRef.current = false
      }
    }

    if (profile) {
      void collectGeolocation()
    }
  }, [profile, session?.user, loadProfile])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      isLoading: isSessionLoading || isProfileLoading,
      isSessionLoading,
      isProfileLoading,
      profileError,
      refreshProfile: loadProfile,
    }),
    [session, profile, isSessionLoading, isProfileLoading, profileError, loadProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
