// Shared by private saves, public replays and the portable game.
export const fleet = {
  r34: {
    name: 'Nissan Skyline GT-R',
    badge: 'R34',
    level: 1,
    paint: 0,
    trait: 'Strong acceleration · Stable at speed',
  },
  fd: { name: 'Mazda RX-7', badge: 'FD', level: 1, paint: 1, trait: 'Light chassis · Quick to rotate' },
  ae86: {
    name: 'Toyota Trueno',
    badge: 'AE86',
    level: 2,
    paint: 2,
    trait: 'Lightweight · Hold momentum through bends',
  },
  s13: {
    name: 'Nissan Silvia',
    badge: 'S13',
    level: 4,
    paint: 3,
    trait: 'Loose rear · Smooth, long slides',
  },
  nsx: {
    name: 'Honda NSX',
    badge: 'NA1',
    level: 7,
    paint: 4,
    trait: 'Mid-engine balance · Precise turn-in',
  },
}
export const paints = [
  ['Bayside blue', '#0848ae'],
  ['Sunburst gold', '#ffb00c'],
  ['Pearl white', '#f3f1e6'],
  ['Alpine jade', '#247e66'],
  ['Racing red', '#cf161d'],
  ['Midnight violet', '#472776'],
  ['Graphite', '#262937'],
  ['Sakura', '#ec829c'],
  ['Liquid silver', '#abafba'],
  ['Lagoon', '#02a7bc'],
  ['Mandarin', '#f46012'],
  ['Wasabi', '#a4cb26'],
]
export const cars = Object.keys(fleet)
export const xpStep = 250
export const levelOf = (xp) => 1 + Math.floor(xp / xpStep)
export const owned = (profile, id) => Object.hasOwn(fleet, id) && levelOf(profile.xp) >= fleet[id].level
export const unlocked = (before, after) =>
  cars.filter((id) => fleet[id].level > before && fleet[id].level <= after)
export const dayLength = 86400000
export const dayAt = (ms = Date.now()) => Math.floor(ms / dayLength)
export const makeBuild = (id) => ({ levels: [0, 0, 0, 0, 0], enabled: true, paint: fleet[id].paint })
export function migrate(profile) {
  // Give returning drivers the base XP for every previously saved finish.
  profile.xp ??= profile.finishes * 100
  for (const id of cars) {
    const car = (profile.cars[id] ??= makeBuild(id))
    car.paint ??= fleet[id].paint
  }
  return profile
}
export function metrics(p) {
  return {
    drift: Math.floor(p.driftTime),
    streak: Math.floor(p.bestStreak),
    perfect: p.perfects,
    combo: p.bestCombo,
    score: p.points,
  }
}
export function challenges(day) {
  // Keep the existing daily target until the first UTC reset after rollout.
  const threeCourses = day >= 20817
  const [road, route] = [
    ['Hakone Pass', 'hakone-1'],
    ['Fuji Ridge', 'fuji-1'],
    ['Mount Haruna', 'haruna-1'],
  ][day % (threeCourses ? 3 : 2)]
  const score = [12000, 18000, 15000][(threeCourses ? Math.floor(day / 3) : day) % 3]
  const time = [24, 20, 30, 26, 22][day % 5]
  const technical = [
    ['Hold a 4 s streak', 'streak', 4, 's'],
    ['Land 2 perfect switches', 'perfect', 2, ''],
    ['Reach a ×5 multiplier', 'combo', 5, '×'],
    ['Hold a 6 s streak', 'streak', 6, 's'],
    ['Land 3 perfect switches', 'perfect', 3, ''],
    ['Reach a ×4 multiplier', 'combo', 4, '×'],
  ][day % 6]
  return [
    {
      title: 'Drift for ' + time + ' seconds',
      metric: 'drift',
      target: time,
      unit: 's',
      sum: true,
      credits: 150,
      xp: 50,
    },
    {
      title: 'Score ' + score.toLocaleString('en-US') + ' on ' + road,
      metric: 'score',
      target: score,
      unit: 'pts',
      course: route,
      credits: 250,
      xp: 75,
    },
    {
      title: technical[0],
      metric: technical[1],
      target: technical[2],
      unit: technical[3],
      credits: 300,
      xp: 100,
    },
  ]
}
export function dailyProgress(profile, day) {
  return profile.daily?.day === day ? profile.daily.progress : [0, 0, 0]
}
export function advance(profile, course, stats, day) {
  const before = levelOf(profile.xp)
  const progress = dailyProgress(profile, day).slice()
  const completed = []
  let xp = 100 + Math.min(100, Math.floor(stats.score / 500)),
    bonus = 0
  challenges(day).forEach((goal, i) => {
    if (progress[i] >= goal.target || (goal.course && goal.course !== course)) return
    const value = stats[goal.metric] || 0
    progress[i] = Math.min(goal.target, goal.sum ? progress[i] + value : Math.max(progress[i], value))
    if (progress[i] >= goal.target) {
      completed.push(goal.title)
      bonus += goal.credits
      xp += goal.xp
    }
  })
  profile.daily = { day, progress }
  profile.xp += xp
  const level = levelOf(profile.xp)
  return { xp, bonus, level, leveled: level > before, unlocks: unlocked(before, level), completed }
}
