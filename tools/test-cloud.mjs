// Optional integration test. Requires credentials for a private Blob store.
// The two files use a random test prefix outside drivers/ and standings/.
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { del } from '@vercel/blob'
import { blobStore } from '../server/storage.js'
import { apply } from '../server/profile.js'
import { rank } from '../server/rankings.js'
import { guestId } from '../server/auth.js'
import { spawn, tracks, step } from '../src/drive.js'
import { quantize, record } from '../src/replay.js'

const prefix = 'checks/' + randomUUID() + '/'
const keys = ['driver', 'board'].map((file) => prefix + file + '.json')
const [profile, board] = keys.map(blobStore)
const track = tracks['hakone-1']
const p = spawn(),
  commands = []
for (let i = 0; i < 36000 && p.s < track.length; i++) {
  const steer = track.at(p.s + p.speed * 0.48).k * p.speed - p.dir * 1.62 - p.offset * 0.09
  const input = quantize({ gas: 1, steer, hand: false, brake: 0 })
  record(commands, input, true)
  step(p, input, 1 / 120, true, track)
}
const id = guestId(randomUUID().replaceAll('-', ''))
const owner = { id, tag: id.slice(0, 12) }
const save = (payload) => apply(profile, owner, payload)
const run = { course: track.id, commands, action: 'run', publish: true }
const list = {
  read: async () => {
    const { value, etag } = await board.read()
    return { board: value, etag }
  },
  write: board.write,
}
try {
  const result = await save(run)
  assert.match(result.entry.name, /^Guest #[A-F0-9]{6}$/)
  const original = await profile.read()
  const history = original.value.recent
  // Grow a driver beyond compression size before a purchase and another finish.
  for (let i = 0; i < 24; i++) history.push(randomUUID())
  assert.ok(await profile.write(original.value, original.etag))
  assert.equal(await profile.write(original.value, original.etag), false)
  const purchase = await save({ action: 'buy', car: 'r34', revision: result.profile.revision, part: 3 })
  assert.equal(purchase.profile.cars.r34.levels[3], 1)
  assert.equal(purchase.profile.credits, result.profile.credits - 400)
  assert.equal((await save(run)).earned, 0)
  const rows = Array.from({ length: 12 }, (_, i) => ({ ...result.entry, id: randomUUID(), score: i }))
  assert.ok(await board.write({ drift: rows, time: rows }))
  await rank(list, result.entry)
  const updated = await rank(list, { ...result.entry, score: result.entry.score + 1 })
  assert.equal(updated.drift.filter((row) => row.tag === owner.tag).length, 1)
  assert.equal(updated.time.length, 13)
  assert.equal((await rank(list)).drift[0].score, result.entry.score + 1)
  console.log(
    'Private storage passed: large profile, stale write rejected, upgrade, replay deduplication, large board update.',
  )
} finally {
  for (const key of keys) {
    const { etag } = await blobStore(key).read()
    if (etag) await del(key, { ifMatch: etag })
  }
}
