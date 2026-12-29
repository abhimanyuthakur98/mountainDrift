// One sample per physics tick. Leave room for the short slow-motion
// follow-through without moving the target away from the contact tick.
export const hz = 120
export const seconds = 5
const capacity = hz * (seconds + 1) + 1

export function historyBuffer() {
  const frames = Array.from({ length: capacity }, () => ({ car: {}, rig: {} }))
  let tick, oldest, target, origin
  const frame = (i) => frames[i % capacity]
  function save(p, rig) {
    const slot = frame(tick)
    Object.assign(slot.car, p)
    Object.assign(slot.rig, rig)
  }
  function clear(p, rig) {
    tick = oldest = 0
    save(p, rig)
  }
  function record(p, rig) {
    const before = frame(tick).car
    tick++
    oldest = Math.max(oldest, tick - capacity + 1)
    save(p, rig)
    if (p.contacts > before.contacts && before.bank >= 1) {
      target = Math.max(oldest, tick - seconds * hz)
      return {
        lost: Math.floor(before.bank),
        duration: before.streak,
        combo: before.combo,
        seconds: (tick - target) / hz,
        atStart: frame(target).car.elapsed === 0,
        restored: Math.floor(frame(target).car.bank),
      }
    }
  }
  function begin() {
    origin = tick
    return (origin - target) / hz
  }
  function seek(progress, p, rig) {
    // Discard the abandoned future as the playhead moves back.
    tick = origin - Math.round((origin - target) * progress)
    const sample = frame(tick)
    Object.assign(p, sample.car)
    Object.assign(rig, sample.rig)
    return (origin - tick) / hz
  }
  return { clear, record, begin, seek }
}
