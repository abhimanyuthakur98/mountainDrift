import { randomBytes } from 'node:crypto'
import { migrate, owned, dayAt } from '../src/career.js'
import { InvalidRun, verify } from './rankings.js'
import { fresh, change, reward, stock, validBuild } from '../src/progression.js'
import { validName } from '../src/replay.js'
import { guestId, hash, session } from './auth.js'

export async function driver(req, payload) {
  const signed = await session(req)
  const id = signed?.id || guestId(payload.token)
  if (!id) throw new InvalidRun('Open your driver profile to reconnect.')
  const tag = id.slice(0, 12)
  if (payload.action !== 'load' && (payload.account || signed) && payload.account !== tag)
    throw new InvalidRun('Your session changed. Reload before continuing.')
  return { id, tag, provider: signed?.provider || null }
}

export function snapshot(profile, owner) {
  const { recent, adTickets, lastAd, ...publicData } = profile
  return { serverTime: Date.now(), profile: publicData, tag: owner.tag, provider: owner.provider }
}

// All numeric progress is server-owned. Only recorded inputs, the requested
// setup, part number or display name ever cross the boundary from the game.
export async function apply(store, owner, body) {
  const { action, course, car = 'r34', levels = stock } = body
  let receipt, entry
  const stats = {}
  if (action === 'run') {
    entry = verify({ ...body, name: body.name || 'Guest' }, owner.id, stats)
    receipt = hash(JSON.stringify([course, car, levels, body.commands]))
  }
  for (let i = 0; i < 5; i++) {
    const { value, etag } = await store.read()
    if (action === 'restore' && !value) throw new InvalidRun('No save found. Check the code and try again.')
    const profile = migrate(structuredClone(value || fresh()))
    if (owner.provider && !profile.name) profile.private ??= true
    let earned = 0,
      career
    if (action === 'load' || action === 'restore') return snapshot(profile, owner)
    if (action === 'run') {
      if (
        !owned(profile, car) ||
        !validBuild(car, levels) ||
        levels.some((v, j) => v > profile.cars[car].levels[j])
      )
        throw new InvalidRun('That build is not unlocked. Refresh your garage.')
      // The public name comes from this driver's save, never a run form.
      entry.name = profile.name || 'Guest #' + owner.tag.slice(0, 6).toUpperCase()
      if (body.publish === true && profile.private && body.confirmPublic !== true)
        throw new InvalidRun('This driver is private. Confirm publishing in the leaderboard.')
      const recent = profile.recent ?? []
      if (recent.includes(receipt)) return { ...snapshot(profile, owner), earned, entry }
      // A retry of an already accepted replay must succeed even though its
      // single-use reward tickets were consumed by the original write.
      if (stats.tickets) {
        const remaining = new Set(profile.adTickets || [])
        for (const ticket of stats.tickets)
          if (!remaining.delete(ticket))
            throw new InvalidRun('This extra rewind was not earned for this driver.')
        profile.adTickets = [...remaining]
      }
      ;({ earned, career } = reward(profile, course, levels, entry, stats, dayAt()))
      profile.recent = [receipt, ...recent.slice(0, 127)]
    } else if (action === 'reward') {
      // The H5 completion callback is client-side. Restrict issuance to the
      // approved deployment and make retries idempotent and rate limited.
      if (!owner.rewards || typeof body.request !== 'string' || !/^[0-9a-f]{32}$/.test(body.request))
        throw new InvalidRun('Rewarded ads are unavailable.')
      if (profile.lastAd?.request === body.request)
        return { ...snapshot(profile, owner), ticket: profile.lastAd.ticket }
      const now = Date.now()
      if (profile.lastAd && now - profile.lastAd.at < 30000)
        throw new InvalidRun('Wait before requesting another reward.')
      const ticket = randomBytes(16).toString('hex')
      profile.lastAd = { ticket, at: now, request: body.request }
      profile.adTickets = [ticket, ...(profile.adTickets || []).slice(0, 63)]
    } else if (action === 'name') {
      if (body.revision !== profile.revision)
        throw new InvalidRun('Your garage changed. Review your name and try again.')
      if (body.name !== '' && !validName(body.name))
        throw new InvalidRun('Choose a driver name with 1–16 characters.')
      profile.name = body.name.trim()
      profile.private = !profile.name && body.rankedGuest !== true
    } else if (action === 'create') {
      if (value) return snapshot(profile, owner)
    } else {
      try {
        change(profile, body)
      } catch (e) {
        throw new InvalidRun(e.message)
      }
    }
    profile.revision++
    if (await store.write(profile, etag))
      return {
        ...snapshot(profile, owner),
        earned,
        career,
        entry,
        ...(action === 'reward' ? { ticket: profile.lastAd.ticket } : {}),
      }
  }
  throw Error('Concurrent profile writes')
}
