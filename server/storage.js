import { get, put, BlobPreconditionFailedError } from '@vercel/blob'

// Private objects are never served to players. Each mutation compares the
// previous ETag, including first creation when no file exists.
export function blobStore(key) {
  return {
    async read() {
      const file = await get(key, { access: 'private', useCache: false })
      if (!file) return {}
      if (!file.blob.etag) throw Error('Missing version')
      return { value: await new Response(file.stream).json(), etag: file.blob.etag }
    },
    async write(value, etag) {
      try {
        await put(key, JSON.stringify(value), {
          access: 'private',
          contentType: 'application/json',
          addRandomSuffix: false,
          allowOverwrite: !!etag,
          ifMatch: etag,
        })
        return true
      } catch (err) {
        if (err instanceof BlobPreconditionFailedError || (!etag && /already exists/i.test(err.message)))
          return false
        throw err
      }
    },
  }
}
export const profileStore = (id) => blobStore('drivers/' + id + '.json')
export function standings(course, division) {
  const store = blobStore('standings/' + course + (division === 'stock' ? '' : '-tuned') + '.json')
  return {
    ...store,
    async read() {
      const { value, etag } = await store.read()
      return { board: value || { time: [], drift: [] }, etag }
    },
  }
}
