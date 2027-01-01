import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT, exportPKCS8 } from 'jose'
import { spawn, step, settle, tracks } from '../src/drive.js'
import { record, quantize } from '../src/replay.js'
import {
  advance,
  owned,
  challenges,
  dayAt,
  dayLength,
  dailyProgress,
  migrate,
  paints,
  levelOf,
} from '../src/career.js'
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
  for (const car of ['r34', 'fd', 'ae86', 's13', 'nsx']) {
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
const lockedReplay = drive(tracks['fuji-1'], 'nsx', stock)
await assert.rejects(() => save({ ...lockedReplay, xp: 99999, level: 500 }), InvalidRun)
await assert.rejects(() => save({ ...buy, car: 'nsx' }), InvalidRun)
await assert.rejects(() => save({ action: 'paint', car: 'ae86', revision: 0, paint: 1 }), InvalidRun)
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
assert.equal(results.filter((r) => r.career).length, 1)
assert.equal(value.xp, results.find((r) => r.career).career.xp)
assert.equal(value.credits, 100 + results[0].earned + results[1].earned)
assert(value.best['fuji-1.tuned'] && !value.best['fuji-1.stock'])
assert(!('recent' in results[0].profile))
const publicRun = { ...replay, publish: true }
assert.equal(results[0].entry.name, 'Guest #' + guest.tag.slice(0, 6).toUpperCase())
await assert.rejects(() => save({ ...publicRun, score: 900000 }), InvalidRun)
await save({ action: 'name', name: '', revision: value.revision })
await assert.rejects(() => save(publicRun), InvalidRun)
assert.equal((await save({ ...publicRun, confirmPublic: true })).earned, 0)
await save({ action: 'name', name: 'Rin', revision: value.revision })
const named = await save({ ...publicRun, name: 'Forged' })
assert.equal(named.entry.name, 'Rin')
assert.equal(named.earned, 0)
assert.equal(value.finishes, 1)
await save({ action: 'equip', car: 'fd', revision: value.revision, enabled: false })
assert.equal(division(fitted(value, 'fd')), 'stock')
assert.equal(value.cars.fd.levels[0], 1)
const request = { action: 'reward', request: 'f'.repeat(32) }
await assert.rejects(() => save(request), InvalidRun)
const withAds = (body) => apply(store, { ...guest, rewards: true }, body)
const grant = await withAds(request)
assert.equal((await withAds(request)).ticket, grant.ticket)
assert(!('adTickets' in grant.profile))
await assert.rejects(() => withAds({ ...request, request: 'e'.repeat(32) }), InvalidRun)
const branch = [
  [120, 0, 1000, 0, 2],
  ['rewind', 120],
]
const triple = (ticket) => ({
  ...publicRun,
  commands: [...branch, ...branch, branch[0], ['rewind', 120, ticket], ...replay.commands],
})
await assert.rejects(() => save(triple('e'.repeat(32))), InvalidRun)
const adsRun = await save(triple(grant.ticket))
assert.equal(adsRun.entry.rewinds, 3)
assert.equal(adsRun.entry.score, named.entry.score)
assert.equal(adsRun.entry.ms, named.entry.ms)
assert.equal((await save(triple(grant.ticket))).earned, 0)
const other = triple(grant.ticket)
other.commands[0] = [120, 1, 1000, 0, 2]
await assert.rejects(() => save(other), InvalidRun)
const full = fresh()
full.credits = 10000
for (let i = 0; i < 3; i++) change(full, buy)
assert.throws(() => change(full, buy))
console.log(
  'Garage passed. Verified payouts, class separation, ownership, stale purchases, duplicate submissions and upgrade caps.',
)
const old = {
  revision: 4,
  finishes: 8,
  best: { 'hakone-1.stock': { score: 21234, ms: 94300 } },
  credits: 1740,
  name: 'Old Driver',
  cars: {
    fd: { levels: [2, 1, 0, 0, 0], enabled: false },
    r34: { levels: [0, 0, 1, 0, 0], enabled: true },
  },
}
const upgraded = migrate(structuredClone(old))
assert.equal(migrate(upgraded).xp, 800)
assert.equal(levelOf(upgraded.xp), 4)
assert.deepEqual(upgraded.best, old.best)
assert.deepEqual(upgraded.cars.fd.levels, old.cars.fd.levels)
assert(!upgraded.cars.fd.enabled)
assert(owned(upgraded, 's13') && !owned(upgraded, 'nsx'))
upgraded.xp = 1499
assert(!owned(upgraded, 'nsx'))
upgraded.xp++
assert(owned(upgraded, 'nsx'))
for (const paint of [-1, paints.length, '1', 1.3]) {
  assert.throws(() => change(upgraded, { action: 'paint', car: 'fd', revision: 4, paint }))
}
change(upgraded, { action: 'paint', car: 'fd', revision: 4, paint: 8 })
assert.equal(upgraded.cars.fd.paint, 8)
assert.equal(upgraded.cars.r34.paint, 0)
assert.equal(upgraded.credits, old.credits)
const progress = fresh()
const day = 21000
assert.equal(challenges(20816)[1].course, 'hakone-1')
assert.equal(challenges(20816)[1].target, 15000)
assert.deepEqual(
  [0, 1, 2].map((i) => challenges(day + i)[1].course),
  ['hakone-1', 'fuji-1', 'haruna-1'],
)
assert.equal(dayAt(day * dayLength - 1), day - 1)
assert.equal(dayAt(day * dayLength), day)
assert.notDeepEqual(challenges(day), challenges(day + 1))
const [timeGoal, scoreGoal, tech] = challenges(day)
const partial = { drift: timeGoal.target / 2, score: scoreGoal.target, streak: tech.target - 1 }
assert.equal(advance(progress, 'fuji-1', partial, day).bonus, 0)
assert.equal(dailyProgress(progress, day)[1], 0)
const receipt = advance(progress, 'hakone-1', partial, day)
assert.equal(receipt.bonus, timeGoal.credits + scoreGoal.credits)
assert.deepEqual(receipt.unlocks, ['ae86'])
assert.equal(receipt.completed.length, 2)
const cleared = { ...partial, streak: tech.target }
assert.equal(advance(progress, 'hakone-1', cleared, day).bonus, tech.credits)
assert.equal(advance(progress, 'hakone-1', cleared, day).bonus, 0)
assert.deepEqual(dailyProgress(progress, day + 1), [0, 0, 0])
for (let i = 0; i < 30; i++) {
  const d = day + i,
    goals = challenges(d),
    full = { score: 60000, streak: 20, drift: 60, perfect: 8, combo: 5 }
  const profile = fresh()
  const first = advance(profile, goals[1].course, full, d)
  assert.equal(first.bonus, 700)
  assert.equal(first.xp, 425)
  assert.equal(advance(profile, goals[1].course, full, d).bonus, 0)
  assert.deepEqual(
    dailyProgress(profile, d),
    goals.map((g) => g.target),
  )
}
console.log(
  'Career passed. Previous garages, paint, XP, car locks, 30 daily rotations, reset and single payment.',
)
