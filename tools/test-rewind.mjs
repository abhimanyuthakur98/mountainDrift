import assert from 'node:assert/strict'
import { rewardOffer } from '../src/reward-ads.js'
import { spawn, step, settle, rating, bonuses } from '../src/drive.js'
import { historyBuffer, hz, heldTicks, maxBack, freeRewinds } from '../src/rewind.js'

assert.equal(freeRewinds, 2)
assert.equal(maxBack, 480)
assert.equal(heldTicks(0.5, maxBack), 120)
assert.equal(heldTicks(1.5, maxBack), 360)
assert.equal(heldTicks(100, maxBack), 480)
assert.equal(heldTicks(1, 8), 8)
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
  if (i === 633) target = structuredClone({ p, rig })
}
p.contacts++
settle(p)
const loss = tick(1100)
assert.equal(loss.combo, 5)
assert.equal(loss.lost, Math.floor(1099 * 12.45))
for (let i = 1101; i <= 1113; i++) tick(i)
assert.equal(history.begin(), 480)
history.seek(240, p, rig)
assert.equal(p.elapsed, 873 / hz)
history.seek(480, p, rig)
assert.deepEqual({ p, rig }, target)
assert.equal(history.begin(), 480)
history.seek(480, p, rig)
assert.equal(p.elapsed, 153 / hz)
assert.equal(history.begin(), 0)
assert.throws(() => history.seek(1, p, rig), RangeError)
history.clear(p, rig)
p.contacts++
p.bank = 0
assert.equal(tick(154).lost, Math.floor(153 * 12.45))
assert.equal(history.available(), 1)
p.contacts++
assert.equal(tick(155), undefined)
// Simulate the H5 placement callbacks without contacting an ad server.
async function offerTest(scenario) {
  const events = []
  let accept
  const cancel = rewardOffer(
    {
      pause: () => events.push('pause'),
      offer: (fn) => {
        events.push('offer')
        accept = fn
      },
      done: (won) => events.push(won ? 'reward' : 'no reward'),
    },
    async () => (placement) => {
      if (scenario === 'empty') return placement.adBreakDone()
      if (scenario === 'blocked') throw Error('blocked')
      placement.beforeReward(() => {
        placement.beforeAd()
        if (scenario === 'skip') placement.adDismissed()
        else placement.adViewed()
        placement.adBreakDone()
        placement.adBreakDone()
      })
    },
  )
  await new Promise((resolve) => setImmediate(resolve))
  if (scenario === 'continue') cancel()
  accept?.()
  accept?.()
  return events
}
assert.deepEqual(await offerTest('continue'), ['offer'])
assert.deepEqual(await offerTest('skip'), ['offer', 'pause', 'no reward'])
assert.deepEqual(await offerTest('watch'), ['offer', 'pause', 'reward'])
assert.deepEqual(await offerTest('empty'), ['no reward'])
assert.deepEqual(await offerTest('blocked'), ['no reward'])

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
assert.deepEqual(
  [0.2, 1, 2, 4, 6].map((streak) => rating({ streak, combo: 1 })),
  ['Good', 'Great', 'Insane', 'Legendary', 'Godlike'],
)
assert.equal(rating({ streak: 2, combo: 5 }), 'Godlike')
console.log(
  'Rewind passed: exact snapshots, repeat rewind, empty contact, near miss, perfect switch and ratings.',
)
