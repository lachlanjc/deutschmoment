import { describe, expect, it, vi } from 'vitest'
import {
  createWakeLockController,
  type VisibilityTargetLike,
  type WakeLockApiLike,
  type WakeLockSentinelLike,
} from './wake-lock'

function createMockSentinel() {
  const releaseListeners = new Set<() => void>()
  let released = false

  const sentinel: WakeLockSentinelLike & { triggerExternalRelease: () => void } =
    {
      get released() {
        return released
      },
      release: vi.fn(async () => {
        released = true
      }),
      addEventListener: vi.fn((type, listener) => {
        if (type === 'release') releaseListeners.add(listener)
      }),
      removeEventListener: vi.fn((type, listener) => {
        if (type === 'release') releaseListeners.delete(listener)
      }),
      triggerExternalRelease: () => {
        released = true
        for (const listener of [...releaseListeners]) {
          listener()
        }
      },
    }

  return sentinel
}

function createMockVisibilityTarget(
  initialState: DocumentVisibilityState = 'visible',
) {
  let state: DocumentVisibilityState = initialState
  const listeners = new Set<() => void>()

  const target: VisibilityTargetLike & {
    setVisibilityState: (next: DocumentVisibilityState) => void
  } = {
    get visibilityState() {
      return state
    },
    addEventListener: vi.fn((type, listener) => {
      if (type === 'visibilitychange') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type, listener) => {
      if (type === 'visibilitychange') listeners.delete(listener)
    }),
    setVisibilityState: (next) => {
      state = next
      for (const listener of [...listeners]) {
        listener()
      }
    },
  }

  return target
}

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

describe('createWakeLockController', () => {
  it('safely no-ops when wakeLock API is unavailable', () => {
    const onStateChange = vi.fn()
    const controller = createWakeLockController({
      wakeLock: null,
      visibilityTarget: null,
      onStateChange,
    })

    expect(() => {
      controller.acquire()
      controller.release()
    }).not.toThrow()
    expect(controller.isLocked()).toBe(false)
    expect(onStateChange).not.toHaveBeenCalled()
  })

  it('acquires a screen wake lock and releases it cleanly', async () => {
    const sentinel = createMockSentinel()
    const wakeLock: WakeLockApiLike = {
      request: vi.fn(async () => sentinel),
    }
    const visibilityTarget = createMockVisibilityTarget('visible')
    const onStateChange = vi.fn()

    const controller = createWakeLockController({
      wakeLock,
      visibilityTarget,
      onStateChange,
    })

    controller.acquire()
    await flushMicrotasks()

    expect(wakeLock.request).toHaveBeenCalledWith('screen')
    expect(controller.isLocked()).toBe(true)
    expect(onStateChange).toHaveBeenLastCalledWith(true)

    controller.release()

    expect(sentinel.removeEventListener).toHaveBeenCalledWith(
      'release',
      expect.any(Function),
    )
    expect(sentinel.release).toHaveBeenCalledTimes(1)
    expect(controller.isLocked()).toBe(false)
    expect(onStateChange).toHaveBeenLastCalledWith(false)
  })

  it('releases sentinel immediately if release() is called before request resolves', async () => {
    const sentinel = createMockSentinel()
    let resolveRequest!: (s: WakeLockSentinelLike) => void
    const wakeLock: WakeLockApiLike = {
      request: vi.fn(
        () =>
          new Promise<WakeLockSentinelLike>((resolve) => {
            resolveRequest = resolve
          }),
      ),
    }
    const onStateChange = vi.fn()

    const controller = createWakeLockController({
      wakeLock,
      visibilityTarget: null,
      onStateChange,
    })

    controller.acquire()
    controller.release()
    resolveRequest(sentinel)
    await flushMicrotasks()

    expect(sentinel.release).toHaveBeenCalledTimes(1)
    expect(controller.isLocked()).toBe(false)
    expect(onStateChange).not.toHaveBeenCalledWith(true)
  })

  it('re-acquires on visibilitychange when visible and stops after release()', async () => {
    const sentinel1 = createMockSentinel()
    const sentinel2 = createMockSentinel()
    const requestMock = vi
      .fn<WakeLockApiLike['request']>()
      .mockResolvedValueOnce(sentinel1)
      .mockResolvedValueOnce(sentinel2)
    const visibilityTarget = createMockVisibilityTarget('visible')
    const onStateChange = vi.fn()

    const controller = createWakeLockController({
      wakeLock: { request: requestMock },
      visibilityTarget,
      onStateChange,
    })

    controller.acquire()
    await flushMicrotasks()
    expect(controller.isLocked()).toBe(true)

    sentinel1.triggerExternalRelease()
    expect(controller.isLocked()).toBe(false)
    expect(onStateChange).toHaveBeenLastCalledWith(false)

    visibilityTarget.setVisibilityState('hidden')
    await flushMicrotasks()
    expect(requestMock).toHaveBeenCalledTimes(1)

    visibilityTarget.setVisibilityState('visible')
    await flushMicrotasks()
    expect(requestMock).toHaveBeenCalledTimes(2)
    expect(controller.isLocked()).toBe(true)
    expect(onStateChange).toHaveBeenLastCalledWith(true)

    controller.release()
    visibilityTarget.setVisibilityState('visible')
    await flushMicrotasks()
    expect(requestMock).toHaveBeenCalledTimes(2)
    expect(controller.isLocked()).toBe(false)
  })

  it('swallows rejected wakeLock.request promises without throwing', async () => {
    const wakeLock: WakeLockApiLike = {
      request: vi.fn(async () => {
        throw new Error('NotAllowedError')
      }),
    }
    const onStateChange = vi.fn()

    const controller = createWakeLockController({
      wakeLock,
      visibilityTarget: null,
      onStateChange,
    })

    controller.acquire()
    await flushMicrotasks()

    expect(controller.isLocked()).toBe(false)
    expect(onStateChange).not.toHaveBeenCalled()
  })
})
