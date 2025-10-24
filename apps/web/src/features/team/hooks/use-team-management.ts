import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { supabase } from '@/lib/supabase-client'
import type { InviteMemberPayload, TeamMember } from '@/features/team/types'

export type TeamInviteResult = {
  ok: boolean
  message?: string
}

export const useTeamManagement = () => {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isInviting, setIsInviting] = useState(false)
  const [isBlacklisting, setIsBlacklisting] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [inviteMessage, setInviteMessage] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const refreshDebounceRef = useRef<number | null>(null)

  const fetchMembers = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const { data, error: queryError } = await supabase
        .from('equipe')
        .select(
          `id, user_name, user_email, role, ip_address, geolocation, status, last_activity, created_at, updated_at`,
        )
        .order('created_at', { ascending: false })

      if (queryError) {
        console.error('Failed to load team members', queryError)
        setError('Não foi possível carregar a equipe no momento.')
        return
      }

      setMembers(data ?? [])
    } catch (error) {
      console.error('Unexpected error while loading team members', error)
      setError('Erro inesperado ao carregar a equipe.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchMembers()
  }, [fetchMembers])

  useEffect(() => {
    const channel = supabase
      .channel('team-management:equipe')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'equipe',
        },
        () => {
          if (refreshDebounceRef.current) return

          refreshDebounceRef.current = window.setTimeout(() => {
            refreshDebounceRef.current = null
            void fetchMembers()
          }, 1_000)
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          return
        }
      })

    return () => {
      if (refreshDebounceRef.current) {
        window.clearTimeout(refreshDebounceRef.current)
        refreshDebounceRef.current = null
      }
      void supabase.removeChannel(channel)
    }
  }, [fetchMembers])

  const inviteMember = useCallback(
    async ({ email, role }: InviteMemberPayload): Promise<TeamInviteResult> => {
      setIsInviting(true)
      setError(null)
      setInviteMessage(null)

      try {
        const { error: functionError } = await supabase.functions.invoke('team-invite', {
          body: { email, role },
        })

        if (functionError) {
          console.error('Failed to send team invitation', functionError)
          const message =
            'Não foi possível enviar o convite. Verifique o endereço de e-mail ou tente novamente mais tarde.'
          setError(message)
          return { ok: false, message }
        }

        setInviteMessage('Convite enviado com sucesso!')
        await fetchMembers()
        return { ok: true }
      } catch (error) {
        console.error('Unexpected error while inviting member', error)
        const message = 'Erro inesperado ao enviar o convite.'
        setError(message)
        return { ok: false, message }
      } finally {
        setIsInviting(false)
      }
    },
    [fetchMembers],
  )

  const blacklistMember = useCallback(
    async (memberId: string) => {
      setIsBlacklisting(memberId)
      setError(null)
      setActionMessage(null)

      try {
        const { error: functionError } = await supabase.functions.invoke('team-blacklist', {
          body: { userId: memberId },
        })

        if (functionError) {
          console.error('Failed to blacklist member', functionError)
          setError('Não foi possível adicionar o usuário à blacklist.')
          return { ok: false as const }
        }

        setActionMessage('Usuário movido para a blacklist com sucesso.')
        await fetchMembers()
        return { ok: true as const }
      } catch (error) {
        console.error('Unexpected error while blacklisting member', error)
        setError('Erro inesperado ao atualizar o usuário.')
        return { ok: false as const }
      } finally {
        setIsBlacklisting(null)
      }
    },
    [fetchMembers],
  )

  const deleteMember = useCallback(
    async (memberId: string) => {
      setIsDeleting(memberId)
      setError(null)
      setActionMessage(null)

      try {
        const { error: functionError } = await supabase.functions.invoke('team-delete', {
          body: { userId: memberId },
        })

        if (functionError) {
          console.error('Failed to delete member', functionError)
          setError('Não foi possível excluir o usuário.')
          return { ok: false as const }
        }

        setActionMessage('Usuário excluído com sucesso.')
        await fetchMembers()
        return { ok: true as const }
      } catch (error) {
        console.error('Unexpected error while deleting member', error)
        setError('Erro inesperado ao excluir o usuário.')
        return { ok: false as const }
      } finally {
        setIsDeleting(null)
      }
    },
    [fetchMembers],
  )

  const value = useMemo(
    () => ({
      members,
      isLoading,
      isInviting,
      isBlacklisting,
      isDeleting,
      error,
      inviteMessage,
      actionMessage,
      inviteMember,
      blacklistMember,
      deleteMember,
      refresh: fetchMembers,
    }),
    [
      members,
      isLoading,
      isInviting,
      isBlacklisting,
      isDeleting,
      error,
      inviteMessage,
      actionMessage,
      inviteMember,
      blacklistMember,
      deleteMember,
      fetchMembers,
    ],
  )

  return value
}
