import { metrics } from '../src/career.js'
import { guestId } from './auth.js'
import { validBuild, stock, handling } from '../src/progression.js'
import { spawn, step, settle, trackFor } from '../src/drive.js'
import { validName, maxTicks } from '../src/replay.js'

export class InvalidRun extends Error {}
const reject = (when, message = 'Invalid replay. Please start a new run.') => {
  if (when) throw new InvalidRun(message)
}
const inputFields = new Set([
  'token',
  'account',
  'action',
  'name',
  'course',
  'commands',
  'car',
  'levels',
  'publish',
  'confirmPublic',
])
export function verify(body, identity, stats) {
  reject(
    Object.keys(body).some((k) => !inputFields.has(k)),
    'Only driving inputs and your car setup may be submitted.',
  )
  const { course, name, token, commands, car = 'r34', levels = stock } = body
  reject(!validBuild(car, levels), 'Unknown car or upgrade level.')
  const setup = handling(car, levels)
  const track = trackFor(course)
  reject(!track, 'Course updated. Reload the game for the latest version.')
  const { length } = track
  reject(!validName(name), 'Use 1–16 letters or numbers, with spaces, periods, _ or -.')
  const id = identity || guestId(token)
  reject(!id)
  reject(!Array.isArray(commands) || commands.length > maxTicks)
  const p = spawn()
  let ticks = 0
  for (const row of commands) {
    reject(!Array.isArray(row) || row.length !== 5 || !row.every(Number.isSafeInteger))
    const [n, s, g, b, f] = row
    reject(n < 1 || Math.abs(s) > 1000 || g < 0 || g > 1000 || b < 0 || b > 1000 || f < 0 || f > 3)
    reject(n > maxTicks - ticks, 'Ranked runs must finish within ten minutes.')
    const input = { steer: s / 1000, gas: g / 1000, brake: b / 1000, hand: !!(f & 1) }
    for (let i = 0; i < n; i++) {
      reject(p.s >= length)
      step(p, input, 1 / 120, !!(f & 2), track, setup)
    }
    ticks += n
  }
  reject(p.s < length || !Number.isFinite(p.points + p.elapsed + p.bank + p.s), 'This run did not finish.')
  settle(p)
  if (stats) Object.assign(stats, metrics(p))
  return {
    id,
    car,
    name: name.trim(),
    score: p.points,
    ms: Math.floor(p.elapsed * 1000),
  }
}
export const order = {
  drift: (a, b) => b.score - a.score || a.ms - b.ms,
  time: (a, b) => a.ms - b.ms || b.score - a.score,
}
export function update(board, entry) {
  const result = {}
  for (const [key, compare] of Object.entries(order)) {
    const rows = board[key]
    const old = rows.find((r) => r.id === entry.id)
    const next = old && compare(old, entry) <= 0 ? { ...old, name: entry.name } : entry
    result[key] = (old ? rows.map((r) => (r.id === entry.id ? next : r)) : [...rows, next])
      .sort(compare)
      .slice(0, 100)
  }
  return result
}
export function display(board) {
  const show = ({ id, ...row }) => ({ ...row, tag: id.slice(0, 12) })
  return { drift: board.drift.map(show), time: board.time.map(show) }
}

// An ETag guards both categories in a single write. Retry with a fresh board
// if another driver posts a run between the read and the write.
export async function rank(store, entry) {
  for (let i = 0; i < 5; i++) {
    const { board, etag } = await store.read()
    if (!entry) return display(board)
    const next = update(board, entry)
    if (JSON.stringify(board) === JSON.stringify(next) || (await store.write(next, etag)))
      return { ...display(next), tag: entry.id.slice(0, 12), score: entry.score, ms: entry.ms }
  }
  throw new Error('Busy leaderboard')
}
