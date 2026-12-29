import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { verify, rank, InvalidRun } from '../server/rankings.js'
import { version } from '../src/replay.js'

import { trackFor } from '../src/drive.js'

function standings(course) {
  const track = trackFor(course)
  if (!track) throw new InvalidRun('Unknown course.')
  const key = 'standings/' + track.id + '.json'
  return {
    async read() {
      const file = await get(key, { access: 'private', useCache: false })
      if (!file) return { board: { drift: [], time: [] } }
      if (!file.blob.etag) throw new Error('Missing version')
      return { board: await new Response(file.stream).json(), etag: file.blob.etag }
    },
    async write(board, etag) {
      try {
        await put(key, JSON.stringify(board), {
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
const headers = {
  'Access-Control-Allow-Origin': 'https://abhimanyuthakur98.github.io',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'private, no-store',
}
const reply = (data, status = 200) => Response.json(data, { status, headers })
export function OPTIONS() {
  return new Response(null, { status: 204, headers })
}
async function handle(req) {
  try {
    if (req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('course') ?? version
      return reply(await rank(standings(id)))
    }
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return reply({ error: 'Expected a JSON replay.' }, 415)
    if (Number(req.headers.get('content-length')) > 2400000)
      return reply({ error: 'Replay too large.' }, 413)
    const payload = await req.json().catch(() => null)
    if (!payload || typeof payload !== 'object') return reply({ error: 'Missing replay.' }, 400)
    const entry = verify(payload)
    return reply(await rank(standings(payload.course), entry))
  } catch (e) {
    if (e instanceof InvalidRun) return reply({ error: e.message }, 400)
    console.error('Leaderboard storage', e.name, e.message?.slice(0, 120))
    return reply({ error: 'Rankings are temporarily unavailable. Try again.' }, 503)
  }
}
export const GET = handle
export const POST = handle
