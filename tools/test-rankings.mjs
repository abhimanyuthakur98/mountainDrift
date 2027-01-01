import assert from 'node:assert/strict'
import { spawn, step, tracks, settle } from '../src/drive.js'
import { version, record, quantize } from '../src/replay.js'
import { verify, InvalidRun, rank, update, display } from '../server/rankings.js'

function replay(course = version) {
  const track = tracks[course],
    { length, at } = track
  const p = spawn()
  const commands = []
  for (let i = 0; i < 36000 && p.s < length; i++) {
    const steer = at(p.s + p.speed * 0.48).k * p.speed - p.dir * 1.62 - p.offset * 0.09
    const input = quantize({ gas: 1, steer, hand: i >= 1200 && i < 1250, brake: 0 })
    const assist = i < 4500
    record(commands, input, assist)
    step(p, input, 1 / 120, assist, track)
  }
  settle(p)
  const info = { commands, token: 'ab'.repeat(16), course, name: 'Fujii 88' }
  const result = verify(info)
  for (const key of [
    'score',
    'points',
    'ms',
    'elapsed',
    'time',
    'id',
    'credits',
    'xp',
    'best',
    'results',
  ]) {
    assert.throws(() => verify({ ...info, [key]: 9999999 }), InvalidRun)
  }
  assert.equal(result.ms, Math.floor(p.elapsed * 1000))
  assert.equal(result.score, p.points)
  return { info, result }
}
const { info, result } = replay()
// Discard two branches. Replay both, including the steering that was undone.
const undo = [
  [180, 450, 1000, 0, 3],
  ['rewind', 180],
]
const twice = verify({ ...info, commands: [...undo, ...undo, ...info.commands] })
assert.deepEqual(twice, { ...result, rewinds: 2 })
for (const marker of [
  ['rewind', 0],
  ['rewind', 481],
  ['rewind', -1],
  ['rewind', 181],
  ['rewind', 1.5],
  ['rewind', 12, 'x'],
]) {
  assert.throws(() => verify({ ...info, commands: [undo[0], marker, ...info.commands] }), InvalidRun)
}
assert.throws(
  () => verify({ ...info, commands: [...undo, ...undo, ...undo, ...info.commands] }),
  InvalidRun,
)
assert.throws(() => verify({ ...info, rewinds: 42 }), InvalidRun)
assert.equal(display({ drift: [{ id: 'older' }], time: [] }).drift[0].rewinds, 0)
const second = replay('fuji-1')
const third = replay('haruna-1')
assert.deepEqual(verify(third.info), third.result)
assert.throws(() => verify({ ...third.info, course: 'fuji-1' }), InvalidRun)
assert.throws(() => verify({ ...second.info, course: version }), InvalidRun)
assert.deepEqual(verify(info), result)
for (const patch of [
  { course: 'constructor' },
  { course: ['hakone-1'] },
  { name: '<svg>' },
  { course: 'other' },
  { token: 'bad' },
  { commands: [] },
  // The retired recovery command must not work inside a ranked replay.
  { commands: [info.commands[0], [0], ...info.commands.slice(1)] },
  { commands: [[72001, 0, 0, 0, 2]] },
  { commands: [[100, 1001, 0, 0, 3]] },
  { commands: [[1.1, 0, 0, 0, 0]] },
  { commands: [...info.commands, [1, 0, 0, 0, 0]] },
]) {
  assert.throws(() => verify({ ...info, ...patch }), InvalidRun)
}
let board = { drift: [], time: [] }
let etag = 0
const store = {
  async read() {
    return { board, etag }
  },
  async write(next, old) {
    if (old !== etag) return false
    etag++
    board = next
    return true
  },
}
const fast = { ...result, id: 'second', score: 0, ms: 90000, rewinds: 1 }
const high = { ...result, id: 'third', score: 99999, ms: 230000, rewinds: 2 }
await Promise.all([result, fast, high].map((e) => rank(store, e)))
assert.equal(board.drift.length, 3)
assert.equal(board.time[0], fast)
assert.equal(board.drift[0], high)
await rank(store, { ...high, score: 1, ms: 101000, rewinds: 0 })
assert.equal(board.drift[0].rewinds, 2)
assert.equal(board.time[1].rewinds, 0)
assert.equal(board.drift[0].ms, 230000)
assert.equal(board.time[1].score, 1)
assert.equal(display(board).time[0].id, undefined)
for (let i = 0; i < 128; i++) board = update(board, { ...result, id: String(i) })
assert.equal(board.time.length, 100)
assert.equal(board.drift.length, 100)
console.log(
  'Leaderboard passed: replay, rejected inputs, two independent personal bests, concurrent submissions and top 100.',
)
