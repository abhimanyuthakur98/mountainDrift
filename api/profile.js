import { apply, driver } from '../server/profile.js'
import { available, origin } from '../server/auth.js'
import { profileStore } from '../server/storage.js'
import { api, options, reply } from '../server/http.js'

export const OPTIONS = options
export function GET() {
  return reply({ providers: available() })
}
export const POST = api(async (req, body) => {
  const owner = await driver(req, body)
  owner.rewards =
    process.env.H5_REWARDED_ADS === '1' &&
    new URL(req.url).origin === origin &&
    req.headers.get('origin') === origin
  const { entry, ...result } = await apply(profileStore(owner.id), owner, body)
  return { ...result, providers: available(), rewards: owner.rewards }
})
