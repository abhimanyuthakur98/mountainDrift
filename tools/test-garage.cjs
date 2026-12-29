// Run the bundled game in a private origin with no public network access.
// Replay and score the actual automatic submissions against in-memory boards.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
async function test() {
  const { verify, rank } = await import('../server/rankings.js')
  const boards = new Map(),
    posts = [],
    errors = []
  const chrome = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await chrome.newPage({ viewport: { width: 640, height: 360 }, reducedMotion: 'reduce' })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== 'https://drift.test') return route.abort()
      if (url.pathname === '/')
        return route.fulfill({ path: path.resolve('index.html'), contentType: 'text/html' })
      if (url.pathname !== '/api/leaderboard') return route.abort()
      const payload = request.method() === 'POST' ? request.postDataJSON() : null
      const id = payload?.course || url.searchParams.get('course')
      const store = {
        async read() {
          return { board: boards.get(id) || { time: [], drift: [] } }
        },
        async write(board) {
          boards.set(id, board)
          return true
        },
      }
      try {
        if (payload) posts.push(payload)
        const json = await rank(store, payload ? verify(payload) : undefined)
        await route.fulfill({ json })
      } catch (e) {
        errors.push(e.message)
        await route.fulfill({ status: 400, json: { error: e.message } })
      }
    })
    await page.addInitScript(() => {
      let cb,
        now = 1000
      window.requestAnimationFrame = (f) => ((cb = f), 1)
      window.started = () => !!cb
      window.tick = (n) => {
        while (n-- > 0) cb((now += 100))
      }
    })
    const tick = (n) => page.evaluate((n) => tick(n), n)
    const click = (id) => page.evaluate((id) => document.getElementById(id).click(), id)
    const read = (id) => page.locator('#' + id).textContent()
    const ready = async () => {
      await page.waitForFunction(() => started(), null, { polling: 50 })
      await tick(3)
    }
    await page.goto('https://drift.test/')
    await ready()
    await click('profileButton')
    await page.keyboard.type('Wren R')
    await page.keyboard.press('Enter')
    assert.equal(await read('profileLabel'), 'Wren R')
    await click('brand')
    await click('changeCar')
    await page.waitForFunction(() => document.getElementById('badge').textContent === 'FD', null, {
      polling: 50,
    })
    await page.reload()
    await ready()
    assert.equal(await read('profileLabel'), 'Wren R')
    assert.equal(await read('badge'), 'FD')
    assert.equal(await read('routeLength'), '3.02 km')
    await click('homeSettings')
    await click('quality')
    await click('rewindPref')
    await click('resume')
    await page.keyboard.press('m')
    async function finish() {
      await click('startRun')
      await tick(1)
      await page.keyboard.down('w')
      for (let i = 0; i < 30 && !(await page.locator('#results').isVisible()); i++) await tick(60)
      await page.keyboard.up('w')
      assert(await page.locator('#results').isVisible())
      assert.match(await read('results'), /PTS/)
    }
    for (let i = 0; i < 2; i++) {
      await finish()
      console.log('Automatic run', i + 1, await read('viewBoard'), errors)
      await page.waitForFunction(
        () => document.getElementById('viewBoard').textContent.includes('Verified'),
        null,
        { polling: 50, timeout: 6000 },
      )
      await click('viewBoard')
      assert.equal(await page.locator('#postRun').isVisible(), false)
      assert.equal(await page.locator('#rows tr').count(), 1)
      assert.match(await read('rows'), /Wren R · You/)
      await click('byTime')
      assert.equal(await page.locator('#rows tr').count(), 1)
      await click('closeBoard')
      await click('toHome')
      await tick(2)
    }
    assert.equal(posts.length, 2)
    assert.equal(posts[0].token, posts[1].token)
    assert.equal(posts[0].course, 'fuji-1')
    assert.equal(boards.get('fuji-1').drift.length, 1)
    assert.equal(boards.get('fuji-1').time.length, 1)
    assert.equal(await page.locator('#personalBest').isVisible(), true)
    await click('brand')
    await tick(2)
    assert.equal(await page.locator('#personalBest').isVisible(), false)
    await click('homeRanks')
    await page.waitForFunction(() => !document.getElementById('refreshBoard').disabled, null, {
      polling: 50,
    })
    assert.equal(await page.locator('#rows tr').count(), 0)
    assert.match(await read('rankStatus'), /Hakone Pass/)
    await click('closeBoard')
    await click('profileButton')
    await click('guest')
    await finish()
    assert.equal(posts.length, 2)
    assert.match(await read('viewBoard'), /Post run/)
    assert.deepEqual(errors, [])
    console.log(
      'Garage passed. Saved driver, car and map, two verified automatic finishes, independent boards, one best per driver and guest opt-out.',
    )
  } finally {
    await chrome.close()
  }
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
