import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT, exportPKCS8 } from 'jose'
import { spawn, step, settle, tracks } from '../src/drive.js'
import { record, quantize } from '../src/replay.js'
import { handling, stock, fitted, division, change, fresh } from '../src/progression.js'
import { verify, InvalidRun } from '../server/rankings.js'
import { apply, driver } from '../server/profile.js'
import { begin, complete, session, origin, available } from '../server/auth.js'

// Entirely local issuer fixtures. Never call an external provider or storage.
const { privateKey, publicKey } = await generateKeyPair('RS256')
const apple = await generateKeyPair('ES256', { extractable: true })
Object.assign(process.env, {
  GAME_SESSION_SECRET: 'test-only'.repeat(6),
  GOOGLE_CLIENT_ID: 'example-google',
  GOOGLE_CLIENT_SECRET: 'test-only',
  APPLE_SERVICES_ID: 'example-apple',
  APPLE_TEAM_ID: 'example-team',
  APPLE_KEY_ID: 'test-key',
  APPLE_PRIVATE_KEY: await exportPKCS8(apple.privateKey),
})
assert.deepEqual(available(), { google: true, apple: true })
const token = 'ab'.repeat(16)
const guest = await driver(new Request(origin), { token, action: 'load' })
const identities = new Set()
for (const provider of ['google', 'apple']) {
  const start = await begin(provider, token)
  const url = new URL(start.url),
    args = url.searchParams
  assert.equal(args.get('redirect_uri'), origin + '/api/auth')
  if (provider === 'google') assert.equal(args.get('code_challenge_method'), 'S256')
  const req = (state) =>
    new Request(origin + '/api/auth?code=test&state=' + state, {
      headers: { cookie: start.cookie.split(';')[0] },
    })
  const request = req(args.get('state'))
  const exchange = async (url, { body }) => {
    assert.equal(body.get('code'), 'test')
    assert.equal(body.has('code_verifier'), provider === 'google')
    assert(body.get('client_secret'))
    const id_token = await new SignJWT({ nonce: args.get('nonce') })
      .setProtectedHeader({ alg: 'RS256' })
      .setSubject('same-sub')
      .setAudience(args.get('client_id'))
      .setIssuedAt()
      .setExpirationTime('2m')
      .setIssuer(provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com')
      .sign(privateKey)
    return Response.json({ id_token })
  }
  const result = await complete(request, exchange, publicKey)
  assert.equal(result.guest, guest.id)
  assert.match(result.cookie, /Secure; HttpOnly; SameSite=Lax/)
  const authenticated = new Request(origin, { headers: { cookie: result.cookie.split(';')[0] } })
  const signed = await session(authenticated)
  assert.equal(signed.provider, provider)
  assert.equal(signed.id, result.id)
  identities.add(result.id)
  await assert.rejects(() => driver(authenticated, { action: 'buy', account: guest.tag }), InvalidRun)
  await assert.rejects(() => complete(req('expired'), exchange, publicKey))
  args.set('nonce', 'wrong')
  await assert.rejects(() => complete(request, exchange, publicKey))
}
assert.equal(identities.size, 2)
console.log(
  'Google and Apple fixtures passed. Verified code exchange, identity isolation, session binding, state and nonce.',
)

function drive(track, car, levels) {
  const setup = handling(car, levels),
    p = spawn(),
    commands = []
  for (let i = 0; i < 30000 && p.s < track.length; i++) {
    const steer = track.at(p.s + p.speed * 0.48).k * p.speed - p.dir * 1.62 - p.offset * 0.09
    const brake = p.speed > 24 && Math.abs(track.at(p.s + 30).k) > 0.019
    const input = quantize({ gas: +!brake, steer, hand: false, brake: +brake })
    record(commands, input, true)
    step(p, input, 1 / 120, true, track, setup)
  }
  settle(p)
  const body = { action: 'run', car, course: track.id, commands, levels, token, name: 'Fixture' }
  const entry = verify(body)
  assert.equal(entry.score, p.points)
  assert.equal(entry.ms, Math.floor(p.elapsed * 1000))
  assert(p.s >= track.length && p.elapsed < 200)
  console.log(track.name, car, division(levels), p.elapsed.toFixed(2) + 's', p.contacts, 'contacts')
  return body
}
for (const track of Object.values(tracks))
  for (const car of ['r34', 'fd']) {
    drive(track, car, stock)
    drive(track, car, [3, 3, 3, 3, 3])
  }
function response(car, hand) {
  const setup = handling(car),
    p = spawn()
  if (hand) p.speed = 20
  for (let i = 0; i < (hand ? 48 : 220); i++)
    step(p, { gas: 1, brake: 0, steer: +hand, hand }, 1 / 120, true, tracks['hakone-1'], setup)
  return p
}
assert(response('r34', false).speed > response('fd', false).speed)
assert(response('r34', true).angle + 1 < response('fd', true).angle)

let value
const store = {
  async read() {
    return { value, etag: value?.revision }
  },
  async write(record, etag) {
    if (value?.revision !== etag) return false
    value = record
    return true
  },
}
const save = (body) => apply(store, guest, body)
const buy = { action: 'buy', car: 'fd', part: 0, revision: 0 }
const purchase = await Promise.allSettled([save(buy), save(buy)])
assert.equal(purchase.filter((r) => r.status === 'fulfilled').length, 1)
assert.equal(value.credits, 100)
assert.equal(fitted(value, 'fd')[0], 1)
assert.equal(fitted(value, 'r34')[0], 0)
await assert.rejects(() => save({ ...buy, revision: 1 }), InvalidRun)
const replay = drive(tracks['fuji-1'], 'fd', [1, 0, 0, 0, 0])
await assert.rejects(() => save({ ...replay, levels: [1, 1, 0, 0, 0] }), InvalidRun)
await assert.rejects(() => save({ ...replay, levels: [3.1, 0, 0, 0, 0] }), InvalidRun)
await assert.rejects(() => save({ ...replay, car: 'missing' }), InvalidRun)
const results = await Promise.all([save(replay), save(replay)])
assert.equal(value.finishes, 1)
assert.equal(value.credits, 100 + results[0].earned + results[1].earned)
assert(value.best['fuji-1.tuned'] && !value.best['fuji-1.stock'])
assert(!('recent' in results[0].profile))
await save({ action: 'equip', car: 'fd', revision: value.revision, enabled: false })
assert.equal(division(fitted(value, 'fd')), 'stock')
assert.equal(value.cars.fd.levels[0], 1)
const full = fresh()
full.credits = 10000
for (let i = 0; i < 3; i++) change(full, buy)
assert.throws(() => change(full, buy))
console.log(
  'Garage passed. Verified payouts, class separation, ownership, stale purchases, duplicate submissions and upgrade caps.',
)
