import { getCloudflareBindings } from './env'

async function getRecordingsBucket(): Promise<R2Bucket> {
  const bindings = await getCloudflareBindings()
  const bucket = bindings.RECORDINGS as R2Bucket | undefined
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

export async function getAudioObject(
  key: string,
  range?: R2Range | Headers,
): Promise<R2ObjectBody | null> {
  const bucket = await getRecordingsBucket()
  return bucket.get(key, range ? { range } : undefined)
}

export async function deleteAudioObject(key: string): Promise<void> {
  const bucket = await getRecordingsBucket()
  await bucket.delete(key)
}
