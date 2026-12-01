export interface PendingRecording {
  id: string
  blob: Blob
  mimeType: string
  date: string
  durationSeconds: number
  createdAt: number
  lastError?: string
}

const DB_NAME = 'deutschmoment-db'
const DB_VERSION = 1
const STORE_NAME = 'pending_recordings'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () =>
      reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

export async function savePendingRecording(
  recording: PendingRecording,
): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(recording)
      tx.oncomplete = () => resolve()
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to save recording'))
    })
  } finally {
    db.close()
  }
}

export async function listPendingRecordings(): Promise<PendingRecording[]> {
  if (typeof indexedDB === 'undefined') return []
  const db = await openDb()
  try {
    return await new Promise<PendingRecording[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => {
        const items = (req.result as PendingRecording[]) ?? []
        items.sort((a, b) => b.createdAt - a.createdAt)
        resolve(items)
      }
      req.onerror = () =>
        reject(req.error ?? new Error('Failed to read pending recordings'))
    })
  } finally {
    db.close()
  }
}

export async function updatePendingRecordingError(
  id: string,
  lastError: string,
): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const getReq = store.get(id)
      getReq.onsuccess = () => {
        const record = getReq.result as PendingRecording | undefined
        if (record) {
          record.lastError = lastError
          store.put(record)
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to update recording'))
    })
  } finally {
    db.close()
  }
}

export async function deletePendingRecording(id: string): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () =>
        reject(tx.error ?? new Error('Failed to delete pending recording'))
    })
  } finally {
    db.close()
  }
}
