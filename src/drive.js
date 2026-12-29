import { baseline } from './progression.js'
export const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
export const mix = (a, b, t) => a + (b - a) * t
export const chase = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt))
export const rad = Math.PI / 180
export const halfWidth = 5.65
export function random(seed = 42) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}

// Centreline integrated at 1 m spacing. Each turn includes a smooth entry and exit.
function buildTrack(id, name, jp, grade, sections, runout) {
  const corners = []
  const path = []
  let distance = 0,
    heading = 0,
    x = 0,
    z = 0,
    y = 0

  function section(length, degrees = 0) {
    const blend = Math.min(18, Math.floor(length / 4))
    if (degrees)
      corners.push({ start: distance, length, degrees, radius: (length - blend) / Math.abs(degrees * rad) })
    for (let n = 0; n < length; n++, distance++) {
      const k =
        ((degrees * rad) / (length - blend)) * Math.min(1, (n + 0.5) / blend, (length - n - 0.5) / blend)
      path.push({ x, y, z, a: heading, k })
      heading += k / 2
      x += Math.sin(heading)
      z -= Math.cos(heading)
      y -= grade(distance)
      heading += k / 2
    }
  }
  for (const [straight, length, angle] of sections) {
    section(straight)
    section(length, angle)
  }
  section(runout)
  const length = distance
  section(180)
  function at(s, offset = 0, h = 0) {
    s = Math.min(s, path.length - 2)
    let i = Math.max(Math.floor(s), 0),
      t = Math.max(s - i, 0)
    const p = path[i],
      q = path[i + 1],
      a = mix(p.a, q.a, t)
    return {
      x: mix(p.x, q.x, t) + Math.cos(a) * offset,
      y: mix(p.y, q.y, t) + h - Math.min(s, 0) * grade(0),
      z: mix(p.z, q.z, t) + Math.sin(a) * offset - Math.min(s, 0),
      a,
      k: p.k,
    }
  }

  return { id, name, jp, grade, corners, path, length, at }
}

export const tracks = {
  'hakone-1': buildTrack(
    'hakone-1',
    'Hakone Pass',
    '箱根峠',
    (s) => 0.077 + 0.021 * Math.cos(s * 0.011) + 0.021 * Math.sin(s * 0.028),
    [
      [12, 103, 68],
      [52, 108, -106],
      [48, 84, 49],
      [36, 74, 59],
      [73, 114, -148],
      [101, 103, 139],
      [67, 79, -71],
      [7, 85, -69],
      [118, 119, 151],
      [62, 84, -55],
      [12, 68, -52],
      [45, 63, 65],
      [87, 120, -120],
      [65, 108, 144],
      [111, 121, -153],
      [32, 74, 60],
      [4, 73, 62],
      [90, 107, -132],
      [80, 119, 151],
      [113, 143, -102],
      [27, 88, 68],
      [55, 98, -81],
    ],
    118,
  ),
  // Spring sprint. A long left off the bridge leads into two linked esses,
  // then a pair of hairpins and a fast, less steep run down to the finish.
  'fuji-1': buildTrack(
    'fuji-1',
    'Fuji Ridge',
    '富士の稜線',
    (s) => 0.064 + 0.024 * Math.sin(0.009 * s) + 0.013 * Math.cos(0.021 * s),
    [
      [82, 144, -72],
      [35, 115, 98],
      [18, 97, -60],
      [23, 102, 77],
      [91, 126, -133],
      [67, 122, 140],
      [124, 150, -87],
      [27, 87, -46],
      [48, 127, 139],
      [85, 124, -154],
      [68, 120, 113],
      [37, 103, 58],
      [74, 138, -129],
      [103, 133, 80],
      [20, 96, -76],
      [46, 136, 59],
    ],
    148,
  ),
  // A fictional lakeside descent. The five linked switchbacks trade speed
  // for rhythm before opening out onto the lower cedar-lined sweepers.
  'haruna-1': buildTrack(
    'haruna-1',
    'Mount Haruna',
    '榛名山',
    (s) =>
      0.081 +
      0.017 * Math.sin(s * 0.0081) +
      0.012 * Math.cos(s * 0.026) +
      0.013 * Math.exp(-(((s - 1930) / 600) ** 2)),
    [
      [58, 116, 73],
      [34, 105, -96],
      [21, 81, 56],
      [39, 108, -105],
      [84, 132, 142],
      [58, 105, -115],
      [37, 83, 73],
      [15, 96, -111],
      [105, 118, 155],
      [67, 121, -158],
      [49, 112, 150],
      [52, 118, -154],
      [70, 125, 157],
      [89, 103, -93],
      [21, 68, -55],
      [34, 89, 91],
      [28, 75, -64],
      [22, 99, 101],
      [113, 145, -153],
      [79, 106, 110],
      [18, 72, -58],
      [67, 115, 84],
      [109, 126, -144],
      [58, 116, 135],
      [46, 87, -67],
      [30, 103, 64],
      [65, 123, -91],
    ],
    155,
  ),
}
export function trackFor(id) {
  return typeof id === 'string' && Object.hasOwn(tracks, id) ? tracks[id] : null
}
// Rendering and input use live bindings. Server replays always provide
// their own immutable choice of track, independent of this local selection.
export let activeTrack = tracks['hakone-1']
export let { at, grade, corners, length } = activeTrack
export function selectTrack(id) {
  const track = trackFor(id)
  if (!track) throw Error('Unknown course')
  activeTrack = track
  ;({ at, grade, corners, length } = track)
}

export function spawn(s = 0) {
  return {
    s,
    offset: s === 0 ? -1.95 : 0,
    speed: 0,
    dir: 0,
    yaw: 0,
    slide: 0,
    spin: 0,
    rack: 0,
    wheelSlip: 0,
    heat: 0,
    rearGrip: 1,
    frontSlip: 0,
    rearSlip: 0,
    lateral: 0,
    rollRate: 0,
    pitchRate: 0,
    steer: 0,
    power: 0,
    brake: 0,
    drift: 0,
    rpm: 950,
    gear: 1,
    shift: 0,
    accel: 0,
    skid: 0,
    hit: 0,
    lastHit: 0,
    roll: 0,
    pitch: 0,
    intensity: 0,
    angle: 0,
    elapsed: 0,
    points: 0,
    bestCombo: 1,
    driftTime: 0,
    contacts: 0,
    bank: 0,
    streak: 0,
    bestStreak: 0,
    sideTime: 0,
    nearArmed: false,
    nearPaid: false,
    bonus: '',
    bonusUntil: 0,
    lastPerfect: -2,
    nearMisses: 0,
    perfects: 0,
    chain: 0,
    combo: 1,
    side: 0,
    grace: 0,
    link: 0,
    scored: 0,
  }
}

function endChain(p) {
  p.streak = p.sideTime = p.grace = p.bank = p.chain = p.side = p.link = 0
  p.nearArmed = p.nearPaid = false
  p.bonusUntil = 0
  p.combo = 1
}

export function rating(p) {
  const level = Math.max(p.combo, 1 + [0.85, 1.8, 3.2, 5.5].filter((t) => p.streak >= t).length)
  return ['', 'Good', 'Great', 'Insane', 'Legendary', 'Godlike'][level]
}

export function railGap(p) {
  return halfWidth - 0.98 - 0.93 * Math.abs(Math.sin(p.dir + p.slide)) - Math.abs(p.offset)
}
export const bonuses = { near: 150, perfect: 250 }
function award(p, type) {
  p.bank += bonuses[type]
  p.bonus = type
  p.bonusUntil = p.elapsed + 1.3
}

export function settle(p) {
  p.scored = Math.floor(p.bank)
  p.points += p.scored
  endChain(p)
}

// Track coordinates avoid a nearest-segment search at adjacent switchbacks.
// dir is momentum angle relative to road, slide is body angle relative to momentum.
export function step(p, input, dt, assist = true, track = activeTrack, setup = baseline) {
  const { path, grade } = track
  const v = p.speed,
    turn = input.steer,
    gas = input.gas,
    brake = input.brake
  const k = path[Math.floor(Math.max(0, p.s))].k
  const grip = clamp((v - 3) / 10)
  const hand = input.hand
  const reversing = turn * p.steer < 0
  p.steer = chase(p.steer, turn, (reversing ? 13 : turn ? 7.6 : 10) * setup.response, dt)
  p.power = chase(p.power, gas, gas > p.power ? 10 : 16, dt)
  p.brake = brake

  // Dynamic bicycle model. Forces are divided by mass, distances are in metres.
  // A positive yaw turns right. slide = heading minus velocity bearing.
  const { front: a, rear: b, inertia } = setup
  const sin = Math.sin(p.slide),
    cos = Math.cos(p.slide)
  const forward = Math.max(5, v * cos),
    sideways = -v * sin
  const frontFlow = Math.atan2(sideways + p.spin * a, forward)
  const rearSlip = -Math.atan2(sideways - p.spin * b, forward)
  const weight = clamp(b / (a + b) - 0.011 * p.accel, 0.42, 0.66)
  const response = clamp((v - 12) / 10)
  const steerLoad = Math.abs(p.steer) * response
  const powerOver = clamp((steerLoad - 0.54) * 2.55) * p.power
  const slideLoad = clamp((Math.abs(rearSlip) - 0.105) / 0.21)
  const throttle = p.power * (p.shift > 0.075 ? 0.45 : 1)
  // Releasing rear lock leaves a short recovery window. With the throttle open
  // the driven wheels can keep spinning after the handbrake comes off.
  const demand = Math.max(powerOver, slideLoad * p.power, hand ? 1 : 0)
  p.drift = chase(p.drift, demand, hand ? 20 : demand > p.drift ? 6.6 : 5.2, dt)
  const wheelTarget = hand ? -1 : (0.065 + 0.65 * p.drift) * throttle - brake * 0.17
  p.wheelSlip = chase(p.wheelSlip, wheelTarget, hand ? 26 : 11, dt)
  const tireLimit = (22.9 + 2.1 * clamp((v - 23) / 10)) * setup.grip
  const frontLimit = tireLimit * weight
  const rearLimit = tireLimit * (1 - weight)
  const drive = setup.power * throttle * (10.35 - 0.091 * v) * (1 - 0.22 * slideLoad)
  const rearX = clamp(
    (hand ? -4.75 * cos : drive) - brake * 6.8 * setup.braking,
    -rearLimit,
    rearLimit * 0.94,
  )
  const frontX = -Math.min(frontLimit * 0.9, brake * 10.8 * setup.braking)
  const frontCap = Math.sqrt(frontLimit ** 2 - frontX ** 2)
  const combined = Math.sqrt(1 - (rearX / rearLimit) ** 2)
  const spinning = clamp(p.wheelSlip / 0.6) * slideLoad
  const utilization = hand
    ? 0.105
    : combined * (1 - 0.15 * p.drift - 0.52 * spinning * clamp((22 - v) / 5 + 0.17))
  p.rearGrip = chase(p.rearGrip, utilization, hand ? 32 : 9.3 * setup.release * setup.damping, dt)
  const rearY = rearLimit * p.rearGrip * Math.tanh(19.6 * rearSlip) + (hand ? 4.75 * sin : 0)

  // Speed-sensitive steering and self-aligning rack. Driver input requests a
  // turn rate. Counter-lock acts on the front wheels, never on the body angle.
  const lock = clamp(v * 0.095, 0, Math.min(1.25, 0.62 + 10.3 / Math.max(9, v)))
  const alignment = clamp(-p.dir * 2.45 - p.offset * 0.103, -0.74, 0.74)
  const help = assist ? (alignment + 0.42 * v * k) * (1 - 0.83 * Math.abs(p.steer)) * grip : 0
  const desiredYaw = p.steer * lock * setup.steer + help
  const unwind = (assist ? 3.6 : 3.81) - 2.65 * p.drift * p.power
  const counter = turn * p.slide < -0.03 || (hand && turn * p.spin < -0.2)
  const flick = hand ? turn * 1.58 * clamp(1.4 - Math.abs(p.slide) * 1.9) : p.steer * p.drift * 0.65
  const spinTarget = desiredYaw + flick * setup.rotation - (hand ? 3.3 : unwind) * p.slide
  const effort = (b * rearY + inertia * (spinTarget - p.spin) * 12.0) / a
  const slipRequest = Math.atanh(clamp(effort / frontCap, -0.993, 0.993)) * 0.091
  const steerTarget = clamp(frontFlow + slipRequest, -1.05, 1.05)
  p.rack = chase(p.rack, steerTarget, 42 * setup.response, dt)
  p.frontSlip = p.rack - frontFlow
  p.rearSlip = rearSlip
  const fy = frontCap * Math.tanh(p.frontSlip / 0.091)
  const frontY = fy * Math.cos(p.rack) + frontX * Math.sin(p.rack)
  const thrust = rearX + frontX * Math.cos(p.rack) - fy * Math.sin(p.rack)
  const lateral = frontY + rearY
  // Stability assist represents differential brake torque when the rack reaches its stop.
  const brakeAssist = (assist ? 1 : 0.82) * (counter ? 1 : clamp((Math.abs(p.slide) - 0.4) * 3))
  const angularAccel =
    (a * frontY - b * rearY) / inertia +
    brakeAssist * clamp((spinTarget - p.spin) * (hand ? 6 : 3), -9, 9) -
    Math.sign(p.slide) * 10 * clamp((Math.abs(p.slide) - 0.74) * 5.2)
  const dynamic = clamp((v - 3) / 4)
  const parkingYaw = p.steer * v * 0.083
  p.spin = mix(parkingYaw, p.spin + angularAccel * dt, dynamic)
  p.lateral = lateral * dynamic
  p.yaw = mix(parkingYaw, (lateral * cos + thrust * sin) / Math.max(v, 4), dynamic)
  p.slide = dynamic * clamp(p.slide + (p.spin - p.yaw) * dt, -0.97, 0.97)
  const slope = 9.81 * grade(p.s) * clamp(v / 3)
  p.accel = thrust * cos - lateral * sin + slope - 0.94 - 0.00465 * v * v
  p.speed = clamp(v + p.accel * dt, 0, 48)
  const ds = (v * Math.cos(p.dir)) / Math.max(0.55, 1 - k * p.offset)
  p.s += ds * dt
  p.offset += Math.sin(p.dir) * v * dt
  p.dir = clamp(p.dir + (p.yaw - ds * k) * dt, -1.2, 1.2)
  p.hit = Math.max(0, p.hit - dt * 2.4)
  p.lastHit = Math.max(0, p.lastHit - dt)
  const extent = 0.98 + 0.93 * Math.abs(Math.sin(p.dir + p.slide))
  const edge = halfWidth - extent
  if (Math.abs(p.offset) > edge) {
    const side = Math.sign(p.offset)
    const impact = Math.max(0, Math.sin(p.dir) * side * v)
    p.offset = edge * side
    if (impact > 0) {
      p.dir = -side * Math.min(0.18, 0.05 + 0.25 * Math.abs(p.dir))
      p.yaw *= 0.1
      p.spin *= 0.15
      p.rack *= 0.45
      p.slide *= 0.45
      p.drift *= 0.28
      p.speed *= clamp(0.86 - 0.034 * impact, 0.42, 0.91)
      if (p.lastHit <= 0) {
        p.hit = clamp(0.24 + impact * 0.06)
        p.lastHit = 0.54
        p.contacts++
        endChain(p)
      }
    }
  }
  // Independently damped suspension axes keep a little weight on the outside
  // wheels during the transition through neutral steering.
  p.rollRate += (0.32 * p.lateral - 110 * p.roll - 14.7 * setup.damping * p.rollRate) * dt
  p.pitchRate +=
    (0.26 * clamp(p.accel, -15, 10) * clamp(v / 2) - 131 * p.pitch - 16 * setup.damping * p.pitchRate) * dt
  p.roll += p.rollRate * dt
  p.pitch += p.pitchRate * dt
  p.angle = Math.abs(p.slide) / rad
  p.intensity = clamp((p.angle - 5) / 24) * grip
  p.skid = grip * clamp((Math.abs(rearSlip) - 0.096) * 2.35 + Math.abs(p.wheelSlip) * 0.41)
  const heatInput = p.skid * clamp(v / 18) * (hand ? 0.22 : 0.38 + 0.78 * throttle)
  p.heat = chase(p.heat, heatInput, p.heat < heatInput ? 3.9 : 6.2, dt)
  const ratios = [0, 504, 350, 261, 207, 170, 142]
  p.shift = Math.max(0, p.shift - dt)
  let revs = v * ratios[p.gear]
  if (p.shift === 0) {
    if (revs > 7720 && p.gear < 6) {
      p.gear++
      p.shift = setup.shift
    } else if (revs < 4080 && p.gear > 1) {
      p.gear--
      p.shift = 0.11
    }
  }
  p.rpm = chase(
    p.rpm,
    clamp(Math.max(960 + gas * 1660, v * ratios[p.gear]) + Math.max(0, p.wheelSlip) * 2090, 900, 8680),
    10,
    dt,
  )
  p.link = Math.max(0, p.link - dt)
  if (p.angle > 9 && v > 8 && p.lastHit <= 0) {
    if (p.side && p.side !== Math.sign(p.slide)) {
      p.link = 1
      p.chain += 1.25
      // Reward a quick switch after a committed slide, not steering chatter.
      if (p.sideTime >= 0.3 && p.grace >= 1.32 && v >= 13 && p.elapsed - p.lastPerfect >= 1) {
        award(p, 'perfect')
        p.perfects++
        p.lastPerfect = p.elapsed
      }
      p.sideTime = 0
    }
    p.side = Math.sign(p.slide)
    p.grace = 1.7
    p.chain += dt
    p.combo = 1 + Math.min(4, Math.floor(p.chain / 1.6))
    p.driftTime += dt
    p.streak += dt
    p.sideTime += dt
    p.bestStreak = Math.max(p.bestStreak, p.streak)
    if (!p.nearPaid && v >= 12 && railGap(p) < 0.18) p.nearArmed = true
    p.bestCombo = Math.max(p.bestCombo, p.combo)
    p.bank += p.combo * v * dt * 1.65 * (p.angle - 5)
  } else if (p.grace > 0 && (p.grace -= dt) <= 0) settle(p)
  // Count the exit, not the approach. Only one near miss per chain.
  if (p.nearArmed && p.grace <= 1.1) p.nearArmed = false
  if (p.nearArmed && railGap(p) > 0.5) {
    p.nearArmed = false
    p.nearPaid = true
    p.nearMisses++
    award(p, 'near')
  }
  p.elapsed += dt
}
