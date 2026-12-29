// Shared by the client and the authoritative 120 Hz replay.
export const cars = ['r34', 'fd']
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
  return {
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
}
export const baseline = handling()
export function fresh() {
  return {
    revision: 0,
    credits: 500,
    finishes: 0,
    name: '',
    best: {},
    cars: Object.fromEntries(cars.map((id) => [id, { levels: [...stock], enabled: true }])),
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
  const car = profile.cars[op.car]
  if (op.action === 'equip' && typeof op.enabled === 'boolean') {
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
export function reward(profile, course, levels, { score, ms }) {
  const key = bestKey(course, levels),
    prev = profile.best[key]
  profile.best[key] = { score: Math.max(prev?.score || 0, score), ms: Math.min(prev?.ms || Infinity, ms) }
  profile.finishes++
  const cr = payout(score)
  profile.credits += cr
  return cr
}
