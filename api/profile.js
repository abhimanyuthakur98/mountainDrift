import { apply, driver } from '../server/profile.js'
import { available } from '../server/auth.js'
import { profileStore } from '../server/storage.js'
import { api, options, reply } from '../server/http.js'

export const OPTIONS = options
export function GET() {
  return reply({ providers: available() })
}
export const POST = api(async (req, body) => {
  const owner = await driver(req, body)
  const { entry, ...result } = await apply(profileStore(owner.id), owner, body)
  return { ...result, providers: available() }
})
