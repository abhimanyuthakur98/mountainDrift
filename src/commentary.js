import { halfWidth, length } from './drive.js'

// Decisions use race time, so pausing the game also pauses the commentary.
// The caller owns the audio. Returning a cue never alters the car or the replay.
export function commentary() {
  let previous,
    halfway = false,
    next = 0,
    nextEntry = 0,
    lastRail = -Infinity,
    nextRoast = 0
  let sliding, tier, close, hand, dragging, switchTime, missed, comeback, lastRepeat

  function clearDrift() {
    sliding = tier = switchTime = 0
    close = missed = false
  }
  function reset(recovered = false) {
    previous = null
    hand = 0
    dragging = false
    clearDrift()
    lastRail = lastRepeat = -Infinity
    next = nextEntry = nextRoast = 0
    comeback = false
    if (!recovered) halfway = false
  }
  reset()

  function cue(group, t, gap) {
    next = t + gap
    return group
  }
  function update(p, busy = false) {
    const t = p.elapsed
    const old = previous
    previous = { t, side: p.side, contacts: p.contacts, combo: p.combo, drift: p.driftTime }
    if (!old) {
      if (p.s < 15 && t < 1) return cue('start', t, 4.8)
      halfway ||= p.s >= length / 2
      return
    }
    const dt = Math.min(0.1, Math.max(0, t - old.t))
    const drifting = p.driftTime > old.drift
    if (p.contacts > old.contacts) {
      // A big chain takes precedence over the repeat-hit punchline.
      const lost = old.combo >= 3 || sliding >= 2.2
      const repeat = t - lastRail < 10 && t - lastRepeat > 16
      lastRail = t
      hand = 0
      dragging = false
      clearDrift()
      comeback = true
      if (t >= nextRoast || lost) {
        if (repeat && !lost) lastRepeat = t
        nextRoast = t + (repeat ? 7.5 : 4.6)
        return cue(lost ? 'lost' : repeat ? 'again' : 'rail', t, 4.2)
      }
      return
    }
    // A crash just before halfway gets its punchline before the handoff.
    if (!halfway && p.s >= length / 2 && !busy && t - lastRail > 4) {
      halfway = true
      return cue('half', t, 5)
    }
    // The score can bank before a handbrake slide slows to a stop. Remember
    // the lock only while the driver continues to pull the handbrake.
    const locked = p.wheelSlip < -0.7
    hand = locked ? hand + dt : 0
    if (!locked) dragging = false
    else if (sliding > 0.35 && hand > 0.65 && p.speed > 6) dragging = true
    if (dragging && p.speed < 4 && !busy && t >= nextRoast && t >= next) {
      missed = dragging = false
      nextRoast = t + 7
      return cue('stall', t, 4.5)
    }
    if (!p.bank) {
      const failed = missed && p.speed > 8 && Math.abs(p.steer) < 0.4
      clearDrift()
      if (failed && !busy && t >= next && t >= nextRoast) {
        nextRoast = t + 6
        return cue('miss', t, 4)
      }
      return
    }

    const switched = p.link > 0 && old.side && p.side !== old.side
    sliding += Math.max(0, p.driftTime - old.drift)
    // Only count an attempted switch with the rear wheels locked under
    // opposite steering. A normal countersteer or bank isn't a mistake.
    switchTime = locked && p.steer * p.side < -0.5 ? switchTime + dt : 0
    if (switchTime > 0.16 && sliding > 0.45) missed = true
    if (switched) missed = false

    // Match the projected half-width in the guardrail collision test.
    // Wait for the body to move back off the rail before calling a save.
    const gap = halfWidth - Math.abs(p.offset) - 0.98 - 0.93 * Math.abs(Math.sin(p.dir + p.slide))
    if (drifting && gap < 0.18 && p.speed > 12 && p.lastHit <= 0) close = true
    const escaped = close && gap > 0.38
    if (escaped) close = false
    if (busy || t < next) return
    if (escaped) return cue('near', t, 3.5)
    if (!drifting || close) return

    let level = 0
    if (p.combo >= 5 || sliding >= 5.5) level = 4
    else if (p.combo >= 4 || sliding >= 3.2) level = 3
    else if (sliding >= 1.8) level = 2
    else if (sliding >= 0.85) level = 1
    if (switched && level < 3) {
      tier = Math.max(1, level)
      return cue('switch', t, 3.2)
    }
    if (level <= tier || (level === 1 && t < nextEntry)) return
    tier = level
    if (level === 1) nextEntry = t + 13
    if (comeback && t - lastRail < 14 && level === 2) {
      comeback = false
      return cue('save', t, 3)
    }
    return cue(['', 'hold', 'link', 'wild', 'legend'][level], t, level >= 3 ? 3.6 : 2.8)
  }
  function finish(p) {
    if (p.contacts >= 4) return 'rough'
    return p.contacts === 0 ? 'clean' : 'finish'
  }
  return { update, finish, reset }
}
