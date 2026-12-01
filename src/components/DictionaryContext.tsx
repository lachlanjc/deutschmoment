import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { WordItem } from '../server/functions'

export interface OpenDrawerOptions {
  initialQuery?: string
  entryId?: string | null
}

interface DictionaryContextValue {
  isOpen: boolean
  initialQuery: string
  currentEntryId: string | null
  setCurrentEntryId: (id: string | null) => void
  recentLookups: WordItem[]
  recordLookup: (word: WordItem) => void
  openDrawer: (opts?: OpenDrawerOptions) => void
  closeDrawer: () => void
  toggleDrawer: () => void
  clearInitialQuery: () => void
}

const DictionaryContext = createContext<DictionaryContextValue | null>(null)

export function DictionaryProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [initialQuery, setInitialQuery] = useState('')
  const [currentEntryId, setCurrentEntryId] = useState<string | null>(null)
  const [recentLookups, setRecentLookups] = useState<WordItem[]>([])

  const openDrawer = useCallback((opts?: OpenDrawerOptions) => {
    if (opts?.initialQuery !== undefined) {
      setInitialQuery(opts.initialQuery)
    }
    if (opts?.entryId !== undefined) {
      setCurrentEntryId(opts.entryId)
    }
    setIsOpen(true)
  }, [])

  const closeDrawer = useCallback(() => {
    setIsOpen(false)
  }, [])

  const toggleDrawer = useCallback(() => {
    setIsOpen((prev) => !prev)
  }, [])

  const clearInitialQuery = useCallback(() => {
    setInitialQuery('')
  }, [])

  const recordLookup = useCallback((word: WordItem) => {
    setRecentLookups((prev) => {
      const filtered = prev.filter((item) => item.id !== word.id)
      return [word, ...filtered].slice(0, 8)
    })
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <DictionaryContext.Provider
      value={{
        isOpen,
        initialQuery,
        currentEntryId,
        setCurrentEntryId,
        recentLookups,
        recordLookup,
        openDrawer,
        closeDrawer,
        toggleDrawer,
        clearInitialQuery,
      }}
    >
      {children}
    </DictionaryContext.Provider>
  )
}

export function useDictionary(): DictionaryContextValue {
  const ctx = useContext(DictionaryContext)
  if (!ctx) {
    throw new Error('useDictionary must be used inside DictionaryProvider')
  }
  return ctx
}
