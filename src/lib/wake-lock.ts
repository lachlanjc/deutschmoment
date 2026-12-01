import { useEffect, useState } from 'react'

export interface WakeLockSentinelLike {
  readonly released?: boolean
  release(): Promise<void>
  addEventListener?(type: 'release', listener: () => void): void
  removeEventListener?(type: 'release', listener: () => void): void
}

export interface WakeLockApiLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>
}

export interface VisibilityTargetLike {
  readonly visibilityState: DocumentVisibilityState
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export interface WakeLockControllerOptions {
  wakeLock?: WakeLockApiLike | null
  visibilityTarget?: VisibilityTargetLike | null
  onStateChange?: (locked: boolean) => void
}

export interface WakeLockController {
  acquire: () => void
  release: () => void
  isLocked: () => boolean
}

function getDefaultWakeLock(): WakeLockApiLike | null {
  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    return navigator.wakeLock as unknown as WakeLockApiLike
  }
  return null
}

function getDefaultVisibilityTarget(): VisibilityTargetLike | null {
  if (typeof document !== 'undefined') {
    return document
  }
  return null
}

/**
 * Coordinates Screen Wake Lock acquisition, release, and tab-visibility re-acquisition.
 */
export function createWakeLockController(
  options: WakeLockControllerOptions = {},
): WakeLockController {
  const wakeLock =
    options.wakeLock !== undefined ? options.wakeLock : getDefaultWakeLock()
  const visibilityTarget =
    options.visibilityTarget !== undefined
      ? options.visibilityTarget
      : getDefaultVisibilityTarget()
  const { onStateChange } = options

  let desired = false
  let sentinel: WakeLockSentinelLike | null = null
  let pendingRequest: Promise<void> | null = null
  let listeningVisibility = false

  const handleSentinelRelease = () => {
    const current = sentinel
    sentinel = null
    current?.removeEventListener?.('release', handleSentinelRelease)
    onStateChange?.(false)
  }

  const requestLock = async () => {
    if (
      !desired ||
      !wakeLock ||
      typeof wakeLock.request !== 'function' ||
      sentinel ||
      pendingRequest
    ) {
      return
    }

    const requestPromise = (async () => {
      try {
        const acquired = await wakeLock.request('screen')
        if (!desired) {
          void acquired.release().catch(() => undefined)
          return
        }
        sentinel = acquired
        acquired.addEventListener?.('release', handleSentinelRelease)
        onStateChange?.(true)
      } catch {
        // Ignore browser denials (e.g. background tab or battery saver)
      } finally {
        pendingRequest = null
      }
    })()

    pendingRequest = requestPromise
    await requestPromise
  }

  const handleVisibilityChange = () => {
    if (
      desired &&
      visibilityTarget?.visibilityState === 'visible' &&
      !sentinel
    ) {
      void requestLock()
    }
  }

  const acquire = () => {
    desired = true
    if (visibilityTarget && !listeningVisibility) {
      visibilityTarget.addEventListener(
        'visibilitychange',
        handleVisibilityChange,
      )
      listeningVisibility = true
    }
    void requestLock()
  }

  const release = () => {
    desired = false
    if (visibilityTarget && listeningVisibility) {
      visibilityTarget.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      )
      listeningVisibility = false
    }
    if (sentinel) {
      const prev = sentinel
      sentinel = null
      prev.removeEventListener?.('release', handleSentinelRelease)
      onStateChange?.(false)
      void prev.release().catch(() => undefined)
    }
  }

  return {
    acquire,
    release,
    isLocked: () => sentinel !== null && !sentinel.released,
  }
}

/**
 * Keeps the screen awake while `active` is true, re-acquiring on tab return.
 */
export function useWakeLock(active: boolean): boolean {
  const [isLocked, setIsLocked] = useState(false)

  useEffect(() => {
    if (!active) {
      setIsLocked(false)
      return
    }
    const controller = createWakeLockController({ onStateChange: setIsLocked })
    controller.acquire()
    return () => {
      controller.release()
    }
  }, [active])

  return isLocked
}
