// Exercise both production hosts without requesting a real Google tag.
import assert from 'node:assert/strict'

const id = 'G-DS7FKBEYMN'
const hosts = [
  'https://hakone-mountain-drift.vercel.app/',
  'https://abhimanyuthakur98.github.io/mountainDrift/',
]
const setup = { car: 'r34', levels: [0, 1, 0, 0, 0], name: 'confidential', token: 'confidential' }
let i = 0
async function load(url, choice) {
  const scripts = [],
    nodes = {},
    saved = new Map()
  if (choice) saved.set('hakone.analytics', choice)
  globalThis.window = {}
  globalThis.location = new URL(url + '?login=confidential#confidential')
  globalThis.localStorage = { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v) }
  globalThis.document = {
    getElementById: (id) =>
      (nodes[id] ??= {
        hidden: true,
        setAttribute(k, v) {
          this[k] = v
        },
      }),
    createElement: (tag) => ({ tag }),
    head: { append: (el) => scripts.push(el) },
  }
  const { analytics, gameEvent } = await import('../src/analytics.js?case=' + i++)
  analytics()
  const event = () => gameEvent('run_finish', 'haruna-1', setup)
  event()
  return { nodes, scripts, event, saved }
}
for (const host of hosts) {
  const { nodes, scripts, event, saved } = await load(host)
  assert.equal(nodes.analyticsPrompt.hidden, false)
  assert.equal(window.dataLayer, undefined)
  nodes.analyticsNo.onclick()
  assert.equal(nodes.analyticsPrompt.hidden, true)
  assert.equal(saved.get('hakone.analytics'), 'no')
  assert.equal(scripts.length, 0)
  nodes.analyticsChoice.onclick()
  assert.equal(saved.get('hakone.analytics'), 'yes')
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id)
  assert.equal(window.dataLayer[0][2].ad_storage, 'denied')
  assert.equal(window.dataLayer[2][2].send_page_view, false)
  assert.equal(window.dataLayer[3][2].page_location, host)
  event()
  assert.deepEqual(
    [...window.dataLayer.at(-1)],
    ['event', 'run_finish', { course: 'haruna-1', car: 'r34', vehicle_class: 'tuned' }],
  )
  assert.ok(!JSON.stringify(window.dataLayer).includes('confidential'))
  nodes.analyticsChoice.onclick()
  assert.equal(window['ga-disable-' + id], true)
  const count = window.dataLayer.length
  event()
  assert.equal(window.dataLayer.length, count)
  assert.equal((await load(host, 'no')).scripts.length, 0)
  assert.equal((await load(host, 'yes')).scripts.length, 1)
  const again = await load(host)
  again.nodes.analyticsYes.onclick()
  assert.equal(again.scripts.length, 1)
}
for (const url of [
  'file:///game.html',
  'https://abhimanyuthakur98.github.io/another/',
  'http://localhost:8000/',
]) {
  assert.equal((await load(url, 'yes')).scripts.length, 0)
}
console.log(
  'Analytics passed. Two hosts, opt-in only, sanitized page and game fields, revocation and offline exclusion.',
)
