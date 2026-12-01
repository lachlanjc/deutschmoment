import { useEffect } from 'react'

/**
 * Keeps the screen awake while `active` is true, re-acquiring on tab return.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (
      !active ||
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator)
    ) {
      return
    }

    let cancelled = false
    let sentinel: WakeLockSentinel | null = null

    const requestLock = async () => {
      if (cancelled || sentinel) return
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void lock.release().catch(() => undefined)
          return
        }
        sentinel = lock
        lock.addEventListener('release', () => {
          if (sentinel === lock) sentinel = null
        })
      } catch {
        // Ignore browser denials (e.g. background tab or battery saver)
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestLock()
      }
    }

    void requestLock()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void sentinel?.release().catch(() => undefined)
      sentinel = null
    }
  }, [active])
}
