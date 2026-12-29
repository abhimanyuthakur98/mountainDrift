import { spawn, clamp } from './drive.js'

// Capture changes in the controls at the same 120 Hz that the simulation uses.
// Each segment is [ticks, steering, throttle, brake, handbrake + assist bits].
export const version = 'hakone-1'
export const maxTicks = 120 * 600
export function recover(old) {
  const next = spawn(old.s)
  for (const k of ['points', 'contacts', 'driftTime', 'bestCombo', 'bestStreak', 'nearMisses', 'perfects'])
    next[k] = old[k]
  next.elapsed = old.elapsed + 2
  return next
}
export function quantize(input) {
  return {
    steer: Math.round(clamp(input.steer, -1, 1) * 1000) / 1000,
    gas: Math.round(clamp(input.gas) * 1000) / 1000,
    brake: Math.round(clamp(input.brake) * 1000) / 1000,
    hand: input.hand,
  }
}
export function record(commands, input, assist) {
  const row = commands[commands.length - 1]
  const s = Math.round(input.steer * 1000),
    g = Math.round(input.gas * 1000),
    b = Math.round(input.brake * 1000)
  const flags = (input.hand ? 1 : 0) | (assist ? 2 : 0)
  if (row && row[1] === s && row[2] === g && row[3] === b && row[4] === flags) row[0]++
  else commands.push([1, s, g, b, flags])
}
