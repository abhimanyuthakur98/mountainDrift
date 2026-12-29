import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify, createRemoteJWKSet, importPKCS8 } from 'jose'

export const origin = 'https://hakone-mountain-drift.vercel.app'
const callback = origin + '/api/auth'
const providers = {
  google: {
    issuer: 'https://accounts.google.com',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  },
  apple: {
    issuer: 'https://appleid.apple.com',
    authorize: 'https://appleid.apple.com/auth/authorize',
    token: 'https://appleid.apple.com/auth/token',
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  },
}
export const hash = (s) => createHash('sha256').update(s).digest('hex')
export const guestId = (key) => (typeof key === 'string' && /^[a-f0-9]{32}$/.test(key) ? hash(key) : null)
const random = () => randomBytes(32).toString('base64url')
const clientId = (p) => (p === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.APPLE_SERVICES_ID)
const secret = () => new TextEncoder().encode(process.env.GAME_SESSION_SECRET || '')
export function available() {
  const e = process.env,
    ready = secret().length >= 32
  return {
    google: !!(ready && e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
    apple: !!(ready && e.APPLE_SERVICES_ID && e.APPLE_TEAM_ID && e.APPLE_KEY_ID && e.APPLE_PRIVATE_KEY),
  }
}
export const cookie = (key, value, ttl) =>
  '__Host-md-' + key + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + ttl
async function sign(kind, data, ttl) {
  if (secret().length < 32) throw Error('Server configuration incomplete')
  const jwt = await new SignJWT(data)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(origin)
    .setAudience(kind)
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
    .sign(secret())
  return cookie(kind, jwt, ttl)
}
async function read(req, kind) {
  const prefix = '__Host-md-' + kind + '='
  const raw = req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((v) => v.startsWith(prefix))
    ?.slice(prefix.length)
  if (!raw || secret().length < 32) return null
  try {
    return (
      await jwtVerify(raw, secret(), {
        issuer: origin,
        audience: kind,
        algorithms: ['HS256'],
        requiredClaims: ['exp', 'iat'],
      })
    ).payload
  } catch {
    return null
  }
}
export const session = (req) => read(req, 'session')
export async function begin(provider, token) {
  if (!Object.hasOwn(providers, provider) || !available()[provider]) throw Error('Provider unavailable')
  const nonce = random(),
    state = random(),
    verifier = random()
  const url = new URL(providers[provider].authorize)
  const args = {
    client_id: clientId(provider),
    redirect_uri: callback,
    response_type: 'code',
    nonce,
    state,
  }
  // No email or profile access. Apple's code-only response can use a GET
  // callback, so the short-lived state cookie remains SameSite=Lax.
  if (provider === 'google') {
    args.scope = 'openid'
    args.code_challenge_method = 'S256'
    args.code_challenge = createHash('sha256').update(verifier).digest('base64url')
  } else args.response_mode = 'query'
  url.search = new URLSearchParams(args)
  return {
    url: url.href,
    cookie: await sign('flow', { provider, nonce, state, verifier, guest: guestId(token) }, 600),
  }
}
async function clientSecret(provider) {
  if (provider === 'google') return process.env.GOOGLE_CLIENT_SECRET
  const key = await importPKCS8(process.env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'), 'ES256')
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: process.env.APPLE_KEY_ID })
    .setIssuedAt()
    .setIssuer(process.env.APPLE_TEAM_ID)
    .setSubject(clientId(provider))
    .setAudience(providers.apple.issuer)
    .setExpirationTime('5m')
    .sign(key)
}
export async function complete(req, exchange = fetch, keys) {
  const flow = await read(req, 'flow')
  const query = new URL(req.url).searchParams
  if (!flow || flow.state !== query.get('state') || !query.get('code')) throw Error('Expired sign-in')
  const { provider, nonce, verifier } = flow
  const p = providers[provider]
  if (!available()[provider]) throw Error('Unavailable')
  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId(provider),
    client_secret: await clientSecret(provider),
    redirect_uri: callback,
    code: query.get('code'),
  })
  if (provider === 'google') params.set('code_verifier', verifier)
  const res = await exchange(p.token, {
    method: 'POST',
    body: params,
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) throw Error('Provider exchange failed')
  const { id_token } = await res.json()
  const { payload } = await jwtVerify(id_token, keys || p.keys, {
    algorithms: ['RS256'],
    issuer: provider === 'google' ? [p.issuer, 'accounts.google.com'] : p.issuer,
    audience: clientId(provider),
    requiredClaims: ['exp', 'iat', 'sub', 'nonce'],
    maxTokenAge: '10m',
    clockTolerance: 5,
  })
  if (
    payload.nonce !== nonce ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    (payload.azp && payload.azp !== clientId(provider))
  )
    throw Error('Invalid identity')
  const id = hash(provider + ':' + payload.sub)
  return { id, guest: flow.guest, cookie: await sign('session', { id, provider }, 30 * 86400) }
}
