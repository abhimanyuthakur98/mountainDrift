import { InvalidRun } from './rankings.js'
import { origin } from './auth.js'
const pages = 'https://abhimanyuthakur98.github.io'
const headers = {
  'Access-Control-Allow-Origin': pages,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'private, no-store',
}
export const reply = (body, status = 200) => Response.json(body, { status, headers })
export const options = () => new Response(null, { status: 204, headers })
export function api(handler) {
  return async (req) => {
    try {
      const from = req.headers.get('origin')
      if (req.method === 'GET') return reply(await handler(req))
      if (from && from !== origin && from !== pages) return reply({ error: 'Origin not permitted.' }, 403)
      if (!req.headers.get('content-type')?.startsWith('application/json'))
        return reply({ error: 'Expected JSON.' }, 415)
      if (Number(req.headers.get('content-length')) > 2400000)
        return reply({ error: 'Replay too large.' }, 413)
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return reply({ error: 'Invalid request.' }, 400)
      return reply(await handler(req, body))
    } catch (e) {
      if (e instanceof InvalidRun) return reply({ error: e.message }, 400)
      // Never log the body, driver code, private object path or auth header.
      const conflict = ['Missing strong version', 'Busy leaderboard', 'Concurrent profile writes']
      console.error(
        'Save unavailable',
        new URL(req.url).pathname,
        conflict.includes(e.message) ? e.message : e.constructor.name,
      )
      return reply({ error: 'Service temporarily unavailable. Try again.' }, 503)
    }
  }
}
