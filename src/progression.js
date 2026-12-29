// Shared by the client and the authoritative 120 Hz replay.
import { cars, makeBuild, advance, owned, paints, dayAt } from './career.js'
export { cars } from './career.js'
export const parts = [
  ['Engine', 'Stronger pull out of corners', '+3% torque'],
  ['Tires', 'More cornering grip', '+1.5% grip'],
  ['Brakes', 'Stronger braking before turn-in', '+4% force'],
  ['Suspension', 'Settle faster between slides', '+5% damping'],
  ['Steering', 'Quicker steering transitions', '+6% response'],
]
export const prices = [400, 800, 1400]
export const stock = Object.freeze(parts.map(() => 0))
export function validBuild(car, levels) {
  return (
    cars.includes(car) &&
    Array.isArray(levels) &&
    levels.length === parts.length &&
    levels.every((v) => Number.isInteger(v) && v >= 0 && v <= prices.length)
  )
}
export function division(levels) {
  return levels.some(Boolean) ? 'tuned' : 'stock'
}
export function handling(car = 'r34', levels = stock) {
  if (!validBuild(car, levels)) throw Error('Invalid setup')
  const [power, grip, brake, damping, rack] = levels,
    fd = car === 'fd'
  const setup = {
    front: fd ? 1.22 : 1.27,
    rear: fd ? 1.24 : 1.39,
    inertia: fd ? 1.04 : 1.19,
    power: (fd ? 0.946 : 1) * (1 + 0.03 * power),
    grip: (fd ? 0.99 : 1) * (1 + 0.015 * grip),
    braking: (fd ? 1.025 : 1) * (1 + 0.04 * brake),
    damping: 1 + 0.05 * damping,
    response: (fd ? 1.2 : 1) * (1 + 0.06 * rack),
    rotation: fd ? 1.095 : 1,
    steer: fd ? 1.055 : 1,
    release: fd ? 0.89 : 1,
    shift: fd ? 0.145 : 0.17,
  }
  if (car === 'ae86') {
    Object.assign(setup, {
      front: 1.17,
      rear: 1.25,
      inertia: 0.96,
      steer: 1.07,
      rotation: 1.07,
      release: 0.92,
      shift: 0.155,
    })
    setup.power *= 0.888
    setup.grip *= 0.985
    setup.response *= 1.16
    setup.braking *= 1.06
  }
  if (car === 's13') {
    Object.assign(setup, {
      front: 1.27,
      rear: 1.21,
      inertia: 1.09,
      steer: 1.04,
      rotation: 1.13,
      release: 0.86,
    })
    setup.power *= 0.973
    setup.grip *= 0.969
    setup.damping *= 0.95
    setup.response *= 1.1
  }
  if (car === 'nsx') {
    Object.assign(setup, {
      front: 1.39,
      rear: 1.14,
      inertia: 1.01,
      steer: 1.02,
      rotation: 1.055,
      release: 1.08,
      shift: 0.136,
    })
    setup.power *= 1.014
    setup.grip *= 1.035
    setup.damping *= 1.07
    setup.response *= 1.14
  }
  return setup
}
export const baseline = handling()
export function fresh() {
  return {
    revision: 0,
    xp: 0,
    credits: 500,
    finishes: 0,
    name: '',
    best: {},
    cars: Object.fromEntries(cars.map((id) => [id, makeBuild(id)])),
  }
}
export function fitted(profile, car) {
  const build = profile.cars[car]
  return build.enabled ? build.levels : stock
}
export function change(profile, op) {
  if (op.revision !== profile.revision)
    throw Error('Your garage changed. Check the refreshed balance and try again.')
  if (!cars.includes(op.car)) throw Error('Unknown car.')
  if (!owned(profile, op.car)) throw Error('Level up to unlock this car.')
  const car = profile.cars[op.car]
  if (op.action === 'paint' && Number.isInteger(op.paint) && op.paint >= 0 && op.paint < paints.length) {
    car.paint = op.paint
  } else if (op.action === 'equip' && typeof op.enabled === 'boolean') {
    car.enabled = op.enabled
  } else if (op.action === 'buy' && Number.isInteger(op.part) && op.part >= 0 && op.part < parts.length) {
    const price = prices[car.levels[op.part]]
    if (!price) throw Error('Already at maximum level.')
    if (profile.credits < price) throw Error('Earn more credits by finishing a run.')
    profile.credits -= price
    car.levels[op.part]++
    car.enabled = true
  } else throw Error('Unknown part.')
}
export function bestKey(course, levels) {
  return course + '.' + division(levels)
}
export function payout(score) {
  return 300 + Math.min(700, Math.floor(score / 100))
}
export function reward(profile, course, levels, { score, ms }, stats = { score }, day = dayAt()) {
  const key = bestKey(course, levels),
    prev = profile.best[key]
  profile.best[key] = { score: Math.max(prev?.score || 0, score), ms: Math.min(prev?.ms || Infinity, ms) }
  profile.finishes++
  const career = advance(profile, course, stats, day)
  const earned = payout(score) + career.bonus
  profile.credits += earned
  return { earned, career }
}
