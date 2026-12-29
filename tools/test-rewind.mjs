import assert from 'node:assert/strict'
import { spawn, step, settle, rating, bonuses } from '../src/drive.js'
import { recover } from '../src/replay.js'
import { historyBuffer, hz } from '../src/rewind.js'

// Roll past the end of the ring before impact. The follow-through after
// contact must not shift the five-second target by even one tick.
const history = historyBuffer()
const rig = { dir: 0, front: 0, rear: 0 }
const p = spawn()
history.clear(p, rig)
let target
function tick(i) {
  p.elapsed = i / hz
  p.s = i / 4
  rig.dir = i / 900
  rig.front -= 0.2
  rig.rear -= 0.33
  return history.record(p, rig)
}
for (let i = 1; i < 1100; i++) {
  p.streak = i / hz
  p.bank = i * 12.45
  p.combo = Math.min(5, Math.ceil(i / 160))
  p.speed = 12 + i / 80
  p.slide = Math.sin(i / 30)
  tick(i)
  if (i === 500) target = structuredClone({ p, rig })
}
p.contacts++
settle(p)
const loss = tick(1100)
assert.equal(loss.seconds, 5)
assert.equal(loss.combo, 5)
assert.equal(loss.lost, Math.floor(1099 * 12.45))
assert.equal(loss.restored, Math.floor(target.p.bank))
for (let i = 1101; i <= 1113; i++) tick(i)
history.begin()
history.seek(0.5, p, rig)
assert(p.elapsed < 1100 / hz && p.elapsed > 500 / hz)
history.seek(1, p, rig)
assert.deepEqual({ p, rig }, target)
p.bank = 8325
tick(501)
p.contacts++
p.bank = 0
const repeated = tick(502)
assert.equal(repeated.lost, 8325)
assert(repeated.seconds > 0 && repeated.seconds < 5)
history.begin()
history.seek(1, p, rig)
assert.equal(p.elapsed, 393 / hz, 'A second rewind must stop at the oldest retained tick')
history.clear(p, rig)
p.contacts++
p.bank = 0
assert.equal(tick(394).seconds, 1 / hz)
assert.equal(tick(395), undefined)
p.contacts++
assert.equal(tick(396), undefined, 'A crash without a streak should not interrupt driving')

const run = (driver, frames, steer, hand = false) => {
  for (let i = 0; i < frames; i++) step(driver, { gas: 1, steer, hand, brake: 0 }, 1 / hz)
}
const pass = spawn(20)
Object.assign(pass, { speed: 24, offset: 4.3, slide: 0.35, dir: -0.06 })
run(pass, 1, -1)
assert.equal(pass.nearMisses, 0, 'No bonus just for approaching the rail')
const hit = { ...pass, dir: 0.8 }
run(hit, 3, 1)
assert.equal(hit.contacts, 1)
assert.equal(hit.nearMisses, 0)
assert.equal(hit.bank, 0)
run(pass, 36, -1)
const before = pass.bank
run(pass, 5, -1)
assert.equal(pass.bank, before + bonuses.near)
assert.equal(pass.nearMisses, 1)
assert.equal(pass.bonus, 'near')
const linked = spawn(25)
linked.speed = 20
run(linked, 38, 1, true)
run(linked, 58, -1, true)
assert.equal(linked.perfects, 1)
assert.equal(linked.bonus, 'perfect')
assert(linked.bank > bonuses.perfect)
const saved = recover(linked)
assert.equal(saved.bestStreak, linked.bestStreak)
assert.equal(saved.streak, 0)
assert.equal(saved.perfects, 1)
assert.deepEqual(
  [0.2, 1, 2, 4, 6].map((streak) => rating({ streak, combo: 1 })),
  ['Good', 'Great', 'Insane', 'Legendary', 'Godlike'],
)
assert.equal(rating({ streak: 2, combo: 5 }), 'Godlike')
console.log(
  'Rewind passed: exact snapshots, repeat rewind, empty contact, near miss, perfect switch and ratings.',
)
