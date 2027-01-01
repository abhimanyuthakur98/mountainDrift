// Rewinds move the simulation playhead, never the per-attempt allowance.
// Keep two full holds available even if the second follows the first immediately.
export const hz = 120
export const seconds = 4
export const freeRewinds = 2
export const maxBack = hz * seconds
const capacity = maxBack * freeRewinds + 1

// Two seconds of holding traverses four seconds of driving. A quick tap
// still clears the collision follow-through and lands before contact.
export function heldTicks(held, available) {
  return Math.min(available, Math.max(hz / 4, Math.round(held * hz * 2)))
}

export function historyBuffer() {
  const frames = Array.from({ length: capacity }, () => ({ car: {}, rig: {} }))
  let tick, oldest, origin
  const frame = (i) => frames[i % capacity]
  const available = () => Math.min(maxBack, tick - oldest)
  function save(p, rig) {
    const slot = frame(tick)
    Object.assign(slot.car, p)
    if (rig) Object.assign(slot.rig, rig)
  }
  function clear(p, rig) {
    tick = oldest = origin = 0
    save(p, rig)
  }
  function record(p, rig) {
    const before = frame(tick).car
    tick++
    oldest = Math.max(oldest, tick - capacity + 1)
    save(p, rig)
    if (p.contacts > before.contacts && before.bank >= 1)
      return { lost: Math.floor(before.bank), duration: before.streak, combo: before.combo }
  }
  function begin() {
    origin = tick
    return available()
  }
  function seek(ticks, p, rig) {
    if (!Number.isInteger(ticks) || ticks < 0 || ticks > maxBack || origin - ticks < oldest)
      throw RangeError('Outside rewind history')
    tick = origin - ticks
    const sample = frame(tick)
    Object.assign(p, sample.car)
    if (rig) Object.assign(rig, sample.rig)
  }
  return { clear, record, available, begin, seek }
}
