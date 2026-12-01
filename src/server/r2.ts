import { getCloudflareBindings } from './env'

export interface R2ObjectHeadLike {
  size: number
  httpMetadata?: {
    contentType?: string
  }
}

export interface R2ObjectBodyLike extends R2ObjectHeadLike {
  body: ReadableStream<Uint8Array> | null
  arrayBuffer(): Promise<ArrayBuffer>
}

export interface R2BucketLike {
  put(
    key: string,
    value:
      | ArrayBuffer
      | ArrayBufferView
      | ReadableStream<Uint8Array>
      | Blob
      | string,
    options?: {
      httpMetadata?: {
        contentType?: string
      }
    },
  ): Promise<unknown>
  head(key: string): Promise<R2ObjectHeadLike | null>
  get(
    key: string,
    options?: {
      range?: { offset?: number; length?: number }
    },
  ): Promise<R2ObjectBodyLike | null>
  delete(key: string): Promise<void>
}

async function getRecordingsBucket(): Promise<R2BucketLike> {
  const bindings = await getCloudflareBindings()
  const bucket = bindings.RECORDINGS as R2BucketLike | undefined
  if (
    !bucket ||
    typeof bucket.put !== 'function' ||
    typeof bucket.get !== 'function'
  ) {
    throw new Error(
      'R2 bucket binding "RECORDINGS" is unavailable. Ensure wrangler.jsonc defines r2_buckets with binding "RECORDINGS".',
    )
  }
  return bucket
}

export async function putAudioObject(
  key: string,
  data: ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<void> {
  const bucket = await getRecordingsBucket()
  await bucket.put(key, data, {
    httpMetadata: { contentType },
  })
}

export async function headAudioObject(
  key: string,
): Promise<R2ObjectHeadLike | null> {
  const bucket = await getRecordingsBucket()
  return bucket.head(key)
}

export async function getAudioObject(
  key: string,
  range?: { offset?: number; length?: number },
): Promise<R2ObjectBodyLike | null> {
  const bucket = await getRecordingsBucket()
  return bucket.get(key, range ? { range } : undefined)
}

export async function deleteAudioObject(key: string): Promise<void> {
  const bucket = await getRecordingsBucket()
  await bucket.delete(key)
}
