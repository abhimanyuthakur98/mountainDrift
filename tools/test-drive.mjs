import assert from 'node:assert/strict'
import { at, length, spawn, step, settle, corners, halfWidth, tracks, selectTrack } from '../src/drive.js'
const run = (p, n, steer = 0, hand = false, gas = 1, brake = 0) => {
  for (let i = 0; i < n; i++) step(p, { gas, brake, steer, hand }, 1 / 120)
}
const p = spawn()
run(p, 264)
run(p, 48, 1, true)
assert(p.angle > 24 && p.bank > 0 && p.skid > 0.4, 'Slide initiation')
const holding = p.bank
run(p, 312)
assert(p.points >= holding && p.bank === 0 && p.angle < 1, 'Recovery and banking')
console.log('Opening drift banked', p.points, 'points')
run(p, 300, 0, false, 0, 1)
assert(p.speed === 0, 'Braking')
// Replay the same 72 km/h entry with three different driver reactions.
const entry = spawn(25)
entry.speed = 20
run(entry, 48, 1, true)
assert(entry.wheelSlip < -0.95 && entry.rearGrip < 0.2, 'Rear wheels lock under the handbrake')
assert(entry.rack < 0 && entry.slide > 0, 'Front wheels countersteer into a right slide')
const powered = { ...entry },
  lifted = { ...entry },
  caught = { ...entry }
run(powered, 12)
assert(powered.angle > entry.angle, 'Yaw carries through release')
run(powered, 36)
run(lifted, 48, 0, false, 0)
run(caught, 20, -1)
run(caught, 28)
for (const test of [powered, lifted, caught]) assert(!test.contacts)
assert(
  powered.wheelSlip > 0.35 && powered.heat > entry.heat + 0.25,
  'Wheel spin and smoke build after release',
)
assert(
  powered.angle > 16 && powered.angle < 36 && lifted.angle < 10 && caught.angle < 10,
  'Lift and countersteer catch the slide',
)
assert(lifted.rearGrip > powered.rearGrip && lifted.heat < powered.heat, 'Lifting restores grip')
console.log(
  'Slide 0.4 s after release (gas, lift, short countersteer)',
  [powered, lifted, caught].map((p) => p.angle.toFixed(1)),
)
run(powered, 540, 0, true)
assert.equal(powered.speed, 0, 'Holding the handbrake brings the car to rest')
run(powered, 24)
assert(powered.speed > 0, 'Handbrake release allows a fresh launch')

const test = spawn(100)
Object.assign(test, { speed: 21, offset: 4.1, dir: 0.52, bank: 1000 })
run(test, 15)
assert(test.contacts > 0 && test.bank === 0, 'Wall penalty')
const linked = spawn(25)
linked.speed = 20
run(linked, 38, 1, true)
run(linked, 58, -1, true)
assert(linked.link > 0 && linked.driftTime > 0)
for (const track of Object.values(tracks)) {
  selectTrack(track.id)
  console.log(track.name, length, corners.length, Math.round(-at(length).y))
  for (let i = 0; i < length; i += 5) {
    const a = at(i)
    for (let j = i + 50; j < length; j += 5) {
      const b = at(j)
      assert(Math.hypot(a.x - b.x, a.z - b.z) > 25, 'Overlapping roads at ' + i + ' and ' + j)
    }
  }
  for (const assist of [true, false]) {
    const p = spawn()
    let steer = 0
    for (let i = 0; i < 120 * 210 && p.s < length; i++) {
      // A simple keyboard driver. Sample the bend ahead every 150 ms.
      const target = at(p.s + p.speed * 0.44).k * p.speed - (p.offset * 0.09 + p.dir * 1.62)
      if (i % 18 === 0) steer = Math.abs(target) > 0.26 ? Math.sign(target) : 0
      const brake = p.speed > 24 && Math.abs(at(p.s + 30).k) > 0.019
      step(p, { steer, gas: +!brake, brake: +brake, hand: false }, 1 / 120, assist)
      assert(Math.abs(p.offset) < halfWidth)
      assert(Number.isFinite(p.dir + p.s + p.speed + p.bank))
    }
    settle(p)
    console.log({
      assist,
      finish: p.s,
      time: p.elapsed,
      points: p.points,
      combo: p.bestCombo,
      contacts: p.contacts,
    })
    assert(p.s >= length && p.points > 10000)
  }
}
selectTrack('hakone-1')
const coast = spawn()
while (coast.s < length && coast.elapsed < 240) run(coast, 120)
console.log('No steering', coast.elapsed, coast.contacts, coast.points)
assert(coast.points === 0)
console.log(corners.length, 'corners, descent', Math.round(-at(length).y), 'm')
