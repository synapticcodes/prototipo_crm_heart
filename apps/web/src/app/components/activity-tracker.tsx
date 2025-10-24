import { useCallback, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

import { useAuth } from '@/features/auth/hooks/use-auth'
import { supabase } from '@/lib/supabase-client'

const ACTIVITY_EVENTS: (keyof DocumentEventMap)[] = [
  'click',
  'keydown',
  'mousemove',
  'wheel',
  'touchstart',
  'touchmove',
]

const HEARTBEAT_INTERVAL_MS = 60_000
const IDLE_TIMEOUT_MS = 5 * 60_000

type ActivityEvent = 'heartbeat' | 'idle'

const sendActivity = async (event: ActivityEvent, accessToken: string, metadata?: Record<string, unknown>) => {
  return supabase.functions.invoke('user-activity', {
    body: {
      event,
      metadata,
    },
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })
}

export const ActivityTracker = () => {
  const { session } = useAuth()
  const location = useLocation()

  const accessTokenRef = useRef<string | null>(session?.access_token ?? null)
  const lastHeartbeatRef = useRef<number>(0)
  const idleTimerRef = useRef<number | null>(null)
  const isIdleRef = useRef(false)
  const isTrackingRef = useRef(false)

  useEffect(() => {
    accessTokenRef.current = session?.access_token ?? null
  }, [session?.access_token])

  const scheduleIdleCheck = useCallback(() => {
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current)
    }

    idleTimerRef.current = window.setTimeout(async () => {
      const token = accessTokenRef.current
      if (!token) return

      try {
        isIdleRef.current = true
        const { error } = await sendActivity('idle', token, {
          reason: 'idle_timeout',
        })
        if (error) {
          console.error('Failed to mark user idle', error)
        }
      } catch (error) {
        console.error('Failed to mark user idle', error)
      }
    }, IDLE_TIMEOUT_MS)
  }, [])

  const registerHeartbeat = useCallback(
    async (metadata?: Record<string, unknown>) => {
      const token = accessTokenRef.current
      if (!token) return

      const now = Date.now()
      const timeSinceLastHeartbeat = now - lastHeartbeatRef.current

      if (!isIdleRef.current && timeSinceLastHeartbeat < HEARTBEAT_INTERVAL_MS) {
        return
      }

      try {
        const { error } = await sendActivity('heartbeat', token, metadata)
        if (error) {
          console.error('Failed to register user activity', error)
          return
        }

        lastHeartbeatRef.current = now
        isIdleRef.current = false
      } catch (error) {
        console.error('Failed to register user activity', error)
      }
    },
    [],
  )

  const handleActivityEvent = useCallback(
    (metadata?: Record<string, unknown>) => {
      if (!accessTokenRef.current) return

      void registerHeartbeat(metadata)
      scheduleIdleCheck()
    },
    [registerHeartbeat, scheduleIdleCheck],
  )

  const handleVisibilityChange = useCallback(() => {
    if (!accessTokenRef.current) return

    if (document.hidden) {
      return
    }

    void registerHeartbeat({
      reason: 'document_visible',
    })
    scheduleIdleCheck()
  }, [registerHeartbeat, scheduleIdleCheck])

  useEffect(() => {
    if (!session?.access_token) {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }
      isTrackingRef.current = false
      return
    }

    if (isTrackingRef.current) {
      return
    }

    const handleEvent = (event: Event) => {
      handleActivityEvent({
        event: event.type,
      })
    }

    ACTIVITY_EVENTS.forEach((eventName) => {
      document.addEventListener(eventName, handleEvent, { passive: true })
    })

    window.addEventListener('focus', handleEvent)
    window.addEventListener('blur', handleEvent)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Kick off an initial heartbeat and idle timer.
    void registerHeartbeat({ reason: 'session_start' })
    scheduleIdleCheck()

    isTrackingRef.current = true

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => {
        document.removeEventListener(eventName, handleEvent)
      })

      window.removeEventListener('focus', handleEvent)
      window.removeEventListener('blur', handleEvent)
      document.removeEventListener('visibilitychange', handleVisibilityChange)

      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }
      isTrackingRef.current = false
    }
  }, [handleActivityEvent, handleVisibilityChange, registerHeartbeat, scheduleIdleCheck, session?.access_token])

  useEffect(() => {
    if (!session?.access_token) {
      return
    }

    handleActivityEvent({
      event: 'route_change',
      path: location.pathname,
    })
  }, [handleActivityEvent, location.pathname, session?.access_token])

  return null
}
