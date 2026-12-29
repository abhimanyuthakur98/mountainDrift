import { rank, InvalidRun } from '../server/rankings.js'
import { version } from '../src/replay.js'
import { division, stock } from '../src/progression.js'
import { trackFor } from '../src/drive.js'
import { apply, driver } from '../server/profile.js'
import { standings, profileStore } from '../server/storage.js'
import { api, options } from '../server/http.js'

export const OPTIONS = options
export const GET = api(async (req) => {
  const query = new URL(req.url).searchParams
  const track = trackFor(query.get('course') ?? version)
  const group = query.get('class') ?? 'stock'
  if (!track || !['stock', 'tuned'].includes(group)) throw new InvalidRun('Unknown course or class.')
  return rank(standings(track.id, group))
})
export const POST = api(async (req, payload) => {
  if (!payload.name) throw new InvalidRun('Enter a driver name.')
  const owner = await driver(req, { ...payload, action: 'run' })
  const { entry, ...saved } = await apply(profileStore(owner.id), owner, { ...payload, action: 'run' })
  const group = division(payload.levels ?? stock)
  const result = await rank(standings(payload.course, group), entry)
  return { ...result, ...saved }
})
