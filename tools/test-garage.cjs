// Run the bundled game in a private origin with no public network access.
// Replay and score the actual automatic submissions against in-memory boards.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
async function test() {
  const { rank, InvalidRun } = await import('../server/rankings.js')
  const { apply, driver } = await import('../server/profile.js')
  const saves = new Map()
  const saveStore = (id) => ({
    async read() {
      return { value: saves.get(id), etag: saves.get(id)?.revision }
    },
    async write(next, etag) {
      if (saves.get(id)?.revision !== etag) return false
      saves.set(id, next)
      return true
    },
  })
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
    let failRanking = false,
      rewardAttempts = 0,
      adScripts = 0
    const intercept = async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      // The browser never contacts Google or production. The first offer
      // is dismissed, the second succeeds and includes a duplicate callback.
      if (url.hostname === 'pagead2.googlesyndication.com') {
        adScripts++
        return route.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          contentType: 'text/javascript',
          body: `
          let offers=0
          window.adsbygoogle={push(options){
            if(options.onReady)return options.onReady()
            if(options.type!=='reward')throw Error('Unexpected ad')
            options.beforeReward(()=>{
              options.beforeAd()
              if(offers++===0)options.adDismissed()
              else {options.adViewed();options.adViewed()}
              options.adBreakDone()
            })
          }}
        `,
        })
      }
      if (url.origin !== 'https://drift.test') return route.abort()
      if (url.pathname === '/')
        return route.fulfill({ path: path.resolve('index.html'), contentType: 'text/html' })
      if (!['/api/leaderboard', '/api/profile'].includes(url.pathname)) return route.abort()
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
        let saved = {},
          entry
        if (payload) {
          const isRank = url.pathname === '/api/leaderboard'
          if (isRank && failRanking) return route.fulfill({ status: 503, json: { error: 'Retry' } })
          if (isRank) posts.push(payload)
          const body = isRank ? { ...payload, action: 'run', publish: true } : payload
          const owner = await driver(new Request(url), body)
          owner.rewards = true
          if (body.action === 'reward') rewardAttempts++
          const result = await apply(saveStore(owner.id), owner, body)
          result.rewards = true
          if (!isRank) return route.fulfill({ json: result })
          ;({ entry, ...saved } = result)
        }
        const ranking = await rank(store, entry)
        await route.fulfill({ json: { ...saved, ...ranking } })
      } catch (e) {
        if (!(e instanceof InvalidRun)) errors.push(e.message)
        await route.fulfill({ status: 400, json: { error: e.message } })
      }
    }
    await page.route('**/*', intercept)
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
    assert.match(await read('profileLabel'), /^Guest #[A-F0-9]{6}$/)
    await click('profileButton')
    await page.keyboard.type('Wren R')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => !document.getElementById('profile').open, null, { polling: 50 })
    assert.equal(await read('profileLabel'), 'Wren R')
    await click('brand')
    await page.locator('[data-map="fuji-1"]').evaluate((b) => b.click())
    await click('changeCar')
    await page.locator('[data-car="fd"]').evaluate((b) => b.click())
    await page.waitForFunction(() => document.getElementById('badge').textContent === 'FD', null, {
      polling: 50,
    })
    await page.reload()
    await ready()
    assert.equal(await read('profileLabel'), 'Wren R')
    assert.equal(await read('badge'), 'FD')
    assert.equal(await read('routeLength'), '3.02 km')
    await click('garageButton')
    await page.locator('[data-part="0"]').evaluate((b) => b.click())
    await page.waitForFunction(() => document.getElementById('balance').textContent === '100 CR', null, {
      polling: 50,
    })
    assert.equal(await read('classLabel'), 'tuned')
    assert.equal(await read('wallet'), '100 CR')
    assert.equal(await read('buildTag'), 'tuned')
    assert.equal(await read('upgradeCount'), '1 / 15 upgrades')
    assert.equal(await page.locator('#loadout').isVisible(), true)
    await page.locator('[data-tab="paint"]').evaluate((b) => b.click())
    await page.locator('[data-paint="9"]').evaluate((b) => b.click())
    await page.waitForFunction(() => document.getElementById('paintName').textContent === 'Lagoon', null, {
      polling: 50,
    })
    assert.equal(await read('balance'), '100 CR')
    await click('closeGarage')
    await click('profileButton')
    await click('deviceLink')
    await click('showCode')
    await page.waitForFunction(() => !!document.getElementById('driverCode').value, null, { polling: 50 })
    const code = await page.locator('#driverCode').inputValue()
    await click('closeProfile')
    const other = await chrome.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    await other.route('**/*', intercept)
    await other.goto('https://drift.test/')
    await other.waitForSelector('#home')
    await other.click('#profileButton')
    await other.click('#deviceLink summary')
    await other.fill('#restoreCode', code)
    await Promise.all([other.waitForEvent('load'), other.click('#restoreSave')])
    await other.waitForSelector('#home')
    assert.equal(await other.locator('#profileLabel').textContent(), 'Wren R')
    await other.click('#garageButton')
    assert.equal(await other.locator('#balance').textContent(), '100 CR')
    assert.equal(await other.locator('#classLabel').textContent(), 'stock')
    await other.click('#garageNext')
    await other.waitForFunction(() => document.getElementById('classLabel').textContent === 'tuned')
    await other.click('[data-tab="paint"]')
    assert.equal(await other.locator('#paintName').textContent(), 'Lagoon')
    await other.close()
    await page.bringToFront()
    await click('homeSettings')
    await click('quality')
    await click('rewindPref')
    await click('resume')
    await page.keyboard.press('m')
    async function finish(rewardTest = false) {
      await click('startRun')
      await tick(1)
      await page.keyboard.down('w')
      if (rewardTest) {
        for (let i = 0; i < 2; i++) {
          await tick(15)
          await page.keyboard.down('r')
          await tick(3)
          await page.keyboard.up('r')
          await tick(24)
        }
        assert.equal(await read('hudRewinds'), 'Earn +1')
        assert.equal(adScripts, 0)
        await page.keyboard.up('w')
        await page.keyboard.press('r')
        assert(await page.locator('#broken').isVisible())
        for (let i = 0; i < 2; i++) {
          await click('adReward')
          await page.waitForFunction(
            () => document.getElementById('adReward').textContent.startsWith('Watch ad'),
            null,
            { polling: 50 },
          )
          await click('adReward')
          if (!i) {
            assert.equal(rewardAttempts, 0)
            assert.match(await read('cost'), /No completed ad/)
          }
        }
        await page.waitForFunction(
          () => document.getElementById('cost').textContent.includes('Rewind earned'),
          null,
          { polling: 50 },
        )
        assert.equal(rewardAttempts, 1)
        assert.equal(adScripts, 1)
        await page.keyboard.down('r')
        await tick(4)
        await page.keyboard.up('r')
        await tick(25)
        await page.keyboard.down('w')
      }
      for (let i = 0; i < 60 && !(await page.locator('#results').isVisible()); i++) await tick(60)
      await page.keyboard.up('w')
      assert(
        await page.locator('#results').isVisible(),
        JSON.stringify([
          await read('time'),
          await read('distance'),
          await read('hudRewinds'),
          await page.locator('#broken').isVisible(),
          errors,
        ]),
      )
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
    assert.equal(posts[0].car, 'fd')
    assert.deepEqual(posts[0].levels, [1, 0, 0, 0, 0])
    assert.equal(posts[0].token, posts[1].token)
    assert.equal(posts[0].course, 'fuji-1')
    assert.equal(boards.get('fuji-1').drift.length, 1)
    assert.equal(boards.get('fuji-1').time.length, 1)
    assert.equal(await page.locator('#personalBest').isVisible(), true)
    await click('brand')
    await page.locator('[data-map="haruna-1"]').evaluate((b) => b.click())
    await tick(2)
    assert.equal(await page.locator('#personalBest').isVisible(), false)
    await click('homeRanks')
    await page.waitForFunction(() => !document.getElementById('refreshBoard').disabled, null, {
      polling: 50,
    })
    assert.equal(await page.locator('#rows tr').count(), 0)
    assert.match(await read('rankStatus'), /Mount Haruna/)
    await click('closeBoard')
    await click('profileButton')
    await click('guest')
    await page.waitForFunction(() => !document.getElementById('profile').open, null, { polling: 50 })
    await finish()
    assert.equal(posts.length, 2)
    await page.waitForFunction(
      () => document.getElementById('viewBoard').textContent.includes('Post run'),
      null,
      { polling: 50 },
    )
    assert.match(await read('viewBoard'), /Post run/)
    await click('toHome')
    await tick(2)
    await click('profileButton')
    await click('guest')
    await page.waitForFunction(() => !document.getElementById('profile').open, null, { polling: 50 })
    const guest = await read('profileLabel')
    assert.match(guest, /^Guest #[A-F0-9]{6}$/)
    failRanking = true
    await finish(true)
    assert.match(await read('results'), /3 rewinds/i)
    await page.waitForFunction(
      () => document.getElementById('earnings').textContent.includes('Sync pending'),
      null,
      { polling: 50 },
    )
    const jobs = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith('hakone.replay.'))
        .map((k) => JSON.parse(localStorage.getItem(k))),
    )
    assert.equal(jobs.length, 1)
    assert.deepEqual(Object.keys(jobs[0]).sort(), [
      'car',
      'commands',
      'confirmPublic',
      'course',
      'levels',
      'ranked',
    ])
    assert.equal(jobs[0].ranked, true)
    assert.equal(await page.locator('#postRun input').count(), 0)
    failRanking = false
    await page.reload()
    await ready()
    await page.waitForFunction(
      () => !Object.keys(localStorage).some((k) => k.startsWith('hakone.replay.')),
      null,
      { polling: 50 },
    )
    assert.equal(boards.get('haruna-1').drift.length, 1)
    assert.equal(boards.get('haruna-1').drift[0].name, guest)
    assert.equal(boards.get('haruna-1').drift[0].rewinds, 3)
    assert.equal(posts.length, 3)
    await click('homeRanks')
    await page.waitForFunction(() => document.getElementById('rows').textContent.includes(' · You'), null, {
      polling: 50,
    })
    assert.ok((await read('rows')).includes(guest))
    assert.equal(await page.locator('#rows td:last-child').textContent(), '3')
    await click('byTime')
    assert.equal(await page.locator('#rows td:last-child').textContent(), '3')
    console.log(
      'Rewarded replay passed. Two free rewinds, dismissal, one earned rewind, three verified on both boards.',
    )
    assert.deepEqual(errors, [])
    console.log(
      'Garage passed. Two independent devices, synced tuning, saved driver, car and map, two verified automatic finishes, independent boards, one best per driver, guest opt-out and automatic guest recovery after a 503 and reload.',
    )
  } finally {
    await chrome.close()
  }
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
