import { origin, cookie, begin, complete } from '../server/auth.js'
import { profileStore } from '../server/storage.js'
import { fresh } from '../src/progression.js'

const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }
export async function POST(req) {
  if (
    req.headers.get('origin') !== origin ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return new Response(null, { status: 403, headers })
  try {
    const { provider, token } = await req.json()
    if (provider === 'logout')
      return Response.json(
        { ok: true },
        { headers: { ...headers, 'Set-Cookie': cookie('session', '', 0) } },
      )
    const start = await begin(provider, token)
    return Response.json({ url: start.url }, { headers: { ...headers, 'Set-Cookie': start.cookie } })
  } catch {
    return Response.json({ error: 'This sign-in method is unavailable.' }, { status: 400, headers })
  }
}
export async function GET(req) {
  const out = new Headers(headers)
  out.append('Set-Cookie', cookie('flow', '', 0))
  let result = 'failed'
  try {
    const account = await complete(req)
    const store = profileStore(account.id)
    // Copy verified progress on first sign-in only. No account lookup by
    // email, and a device can never overwrite an existing account on login.
    if (!(await store.read()).value) {
      const source = account.guest ? (await profileStore(account.guest).read()).value : null
      const initial = source || fresh()
      initial.name = ''
      initial.private = true
      await store.write(initial)
    }
    out.append('Set-Cookie', account.cookie)
    result = 'connected'
  } catch {
    /* Do not log provider responses, cookies or authorization codes. */
  }
  out.set('Location', origin + '/?login=' + result)
  return new Response(null, { status: 303, headers: out })
}
