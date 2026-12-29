import assert from 'node:assert/strict'
import { commentary } from '../src/commentary.js'
import { halfWidth, length, spawn, step } from '../src/drive.js'

const booth = commentary()
const car = spawn()
const sample = (elapsed, fields = {}, busy = false) =>
  booth.update(Object.assign(car, { elapsed }, fields), busy)
function begin() {
  booth.reset()
  Object.assign(car, spawn())
  assert.equal(sample(0.01), 'start')
  sample(6, { s: 100, speed: 22, offset: 0 })
}
function drift(t, driftTime, combo = 1) {
  return sample(t, { bank: 100, side: 1, driftTime, combo })
}
begin()
assert.equal(drift(7, 0.9), 'hold')
assert.equal(drift(10, 2.1, 2), 'link')
assert.equal(drift(13, 3.3, 4), 'wild')
assert.equal(drift(17, 5, 5), 'legend')
// Hit during a big call should reverse the commentary immediately.
assert.equal(sample(17.2, { contacts: 1, bank: 0, side: 0, combo: 1 }, true), 'lost')
assert.equal(sample(18.1, { contacts: 2 }), undefined)
assert.equal(sample(23, { contacts: 3 }), 'again')
assert.equal(sample(31, { contacts: 4 }), 'rail')
assert.equal(drift(35.5, 7, 2), 'save')
assert.equal(booth.finish(car), 'rough')
assert.equal(booth.finish({ contacts: 1 }), 'finish')
assert.equal(booth.finish({ contacts: 0 }), 'clean')

begin()
assert.equal(sample(6.2, { bank: 20, side: -1, driftTime: 0.2, offset: halfWidth - 1.05 }), undefined)
assert.equal(sample(6.3, { offset: 3.5, driftTime: 0.3 }), 'near')
assert.equal(sample(7, { s: length / 2 }, true), undefined)
assert.equal(sample(10, { s: length / 2 + 100 }), 'half')
booth.reset(true)
assert.equal(sample(13), undefined)
assert.equal(sample(19), undefined)

begin()
drift(6.5, 0.45)
assert.equal(sample(6.7, { link: 1, side: -1, driftTime: 0.5 }), 'switch')
assert.equal(sample(6.8, { link: 0.9, driftTime: 0.6 }), undefined)
assert.equal(sample(11, { bank: 0, side: 0, points: 150 }), undefined)

// The same steering gesture without rear lock is just a normal catch.
for (const locked of [false, true]) {
  begin()
  drift(6.6, 0.6)
  for (let i = 1; i <= 3; i++) sample(6.6 + i / 10, { wheelSlip: locked ? -1 : 0, steer: -0.9 })
  assert.equal(sample(8.5, { bank: 0, side: 0, steer: 0, wheelSlip: 0 }), locked ? 'miss' : undefined)
}

// Reproduce a handbrake stall with actual 120 Hz dynamics.
begin()
Object.assign(car, spawn(25), { elapsed: 7, speed: 20 })
const calls = []
for (let tick = 0; tick < 500; tick++) {
  step(car, { steer: tick < 48 ? 1 : 0, gas: 0, brake: 0, hand: true }, 1 / 120)
  const cue = booth.update(car)
  if (cue) calls.push(cue)
}
assert(calls.includes('stall'), 'Expected a handbrake roast, got ' + calls)
console.log(
  'Commentary passed: live calls, impacts, repeat spacing, near miss, recovery, handoff, switch, bank, stall and finish.',
)
