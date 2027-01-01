/* Playwright browser smoke test on the single-file build.
   A synthetic clock steps the game's requestAnimationFrame loop in 100 ms increments. */
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const path = require('node:path')

async function test() {
  const chrome = process.env.CHROME_PATH
  const browser = await chromium.launch({
    executablePath: chrome || undefined,
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    // Run the real private save path. Never publish a synthetic driver on a live leaderboard.
    if (process.env.GAME_URL)
      await page.route('**/api/leaderboard**', (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        errors.push('Unexpected public submission')
        return route.abort()
      })
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await page.addInitScript(() => {
      let cb,
        now = 1000
      window.requestAnimationFrame = (f) => {
        cb = f
        return 1
      }
      // An opening call should reach Web Audio, independently of the looping engine and music.
      window.spoken = 0
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop && this.buffer?.duration > 3) window.spoken++
        return start.apply(this, args)
      }
      // Observe the actual preview media independently of the suspended engine.
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        window.lastPreview = this
        return play.call(this)
      }
      window.ready = () => !!cb
      window.tick = (n) => {
        for (let i = 0; i < n; i++) {
          now += 100
          cb(now)
        }
      }
    })
    const response = await page.goto(
      process.env.GAME_URL || pathToFileURL(path.resolve('index.html')).href,
      {
        timeout: 90000,
      },
    )
    if (process.env.GAME_URL) assert(response?.ok(), 'Game URL did not return a successful response')
    await page.waitForFunction(() => window.ready(), null, { polling: 50, timeout: 90000 })
    const tick = (n) => page.evaluate((n) => tick(n), n)
    const read = (id) => page.evaluate((id) => document.getElementById(id).innerText, id)
    const click = (id) => page.evaluate((id) => document.getElementById(id).click(), id)
    const shot = async (name) => {
      if (process.env.CAPTURES)
        await page.screenshot({
          path: path.join(process.env.CAPTURES, name + '.jpg'),
          quality: 96,
          timeout: 60000,
        })
    }
    const k = page.keyboard
    const restart = async () => {
      await click('restart')
      assert.equal(await page.locator('#intro').isVisible(), true)
      await click('skip')
    }
    await tick(3)
    assert.equal(await page.locator('#home').isVisible(), true)
    assert.equal(await page.locator('#hud').isVisible(), false)
    // Check visible main actions and actual hit targets, even in phone landscape.
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [844, 390],
      [768, 700],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      await tick(2)
      const actions = await page.locator('#setupChoices button, #startRun').evaluateAll((buttons) =>
        buttons.map((b) => {
          const { left, top, right, bottom, width, height } = b.getBoundingClientRect()
          const hit = document.elementFromPoint(left + width / 2, top + height / 2)
          return [
            b.id,
            b.contains(hit) && left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight,
            b.innerText.split('\n')[0].trim(),
          ]
        }),
      )
      assert.deepEqual(
        actions,
        [
          ['brand', true, 'CHANGE MAP'],
          ['changeCar', true, 'CHANGE CAR'],
          ['garageButton', true, 'UPGRADES'],
          ['startRun', true, 'START RUN'],
        ],
        width + 'x' + height,
      )
      if (width === 390 || width === 568) await shot('menu-' + width)
    }
    await shot('home')
    const pickMap = async (id) => {
      const option = page.locator('[data-map="' + id + '"]')
      await option.evaluate((b) => b.click())
      assert.equal(await page.locator('#mapPicker').isVisible(), false)
      assert.equal(await option.getAttribute('aria-pressed'), 'true')
    }
    const pickCar = async (id) => {
      await click('changeCar')
      assert.equal(await page.locator('#carsPage').isVisible(), true)
      await page.locator('[data-car="' + id + '"]').evaluate((b) => b.click())
      await page.waitForFunction(() => !document.getElementById('tuning').open, null, { polling: 50 })
    }
    assert.equal(await read('badge'), 'R34')
    await click('profileButton')
    await k.type('Wren')
    assert.equal(await page.locator('#nickname').inputValue(), 'Wren')
    await shot('profile')
    if (process.env.GAME_URL) {
      // Live QA explicitly opts out. The POST guard above remains in force.
      await click('guest')
      await page.waitForFunction(() => !document.getElementById('profile').open, null, { polling: 50 })
      assert.equal(await page.locator('#profileLabel').textContent(), 'Private driver')
    } else await click('closeProfile')
    await click('garageButton')
    await tick(2)
    assert.equal((await read('classLabel')).toLowerCase(), 'stock')
    assert.equal(await page.locator('#garageParts .part').count(), 5)
    assert.equal(await page.locator('#tunePage').isVisible(), true)
    await shot('garagePanel')
    const chooseTab = (tab) => page.locator('[data-tab="' + tab + '"]').evaluate((b) => b.click())
    await chooseTab('cars')
    assert.equal(await page.locator('#carList button').count(), 5)
    for (const id of ['ae86', 's13', 'nsx']) {
      await page.locator('[data-car="' + id + '"]').evaluate((b) => b.click())
      await page.waitForFunction(() => !document.getElementById('garageNext').disabled, null, {
        polling: 50,
      })
      assert.match(await read('garageNotice'), /preview only/i)
      assert.equal(await page.locator('#badge').textContent(), 'R34')
      await tick(2)
      await shot(id)
    }
    await click('closeGarage')
    await click('paintButton')
    assert.equal(await page.locator('#paintPage').isVisible(), true)
    assert.equal(await page.locator('#paints button').count(), 12)
    if (!process.env.GAME_URL) {
      await page.locator('[data-paint="7"]').evaluate((b) => b.click())
      assert.match(await read('paintName'), /sakura/i)
      await tick(2)
      await shot('paint')
      await click('factory')
      assert.match(await read('paintName'), /bayside blue/i)
    }
    await click('closeGarage')
    await click('dailyButton')
    assert.equal(await page.locator('#dailyList .goal').count(), 3)
    assert.equal(await page.locator('#dailyCount').textContent(), '0/3')
    await shot('daily')
    await click('closeGarage')
    await click('brand')
    assert.equal(await page.locator('#mapList button').count(), 3)
    assert.equal(await page.locator('#mapList [aria-pressed=true]').getAttribute('data-map'), 'hakone-1')
    for (const img of await page.locator('#mapList img').all())
      await img.evaluate((image) => image.decode())
    await tick(2)
    await page.waitForTimeout(220)
    await shot('maps')
    await k.press('w')
    assert.equal(await page.locator('#mapPicker').isVisible(), true)
    await k.press('Escape')
    assert.equal(await page.locator('#mapPicker').isVisible(), false)
    assert.equal(await read('routeLength'), '3.55 KM')
    await click('brand')
    await pickMap('fuji-1')
    assert.equal(await read('routeLength'), '3.02 KM')
    await pickCar('fd')
    await page.waitForFunction(() => document.getElementById('badge').textContent === 'FD', null, {
      polling: 50,
    })
    await tick(2)
    await shot('garage')
    await click('startRun')
    await click('skip')
    await tick(3)
    assert.equal(await read('distance'), '3.02')
    await shot('fuji')
    await k.press('Escape')
    await click('toHome')
    await click('brand')
    assert.match(await page.locator('[data-map="haruna-1"]').innerText(), /378 M DESCENT/)
    await pickMap('haruna-1')
    assert.equal(await read('routeLength'), '4.47 KM')
    assert.match(await read('brand'), /MOUNT HARUNA/i)
    assert.equal(await read('bendCount'), '27 BENDS')
    await tick(3)
    await shot('haruna-menu')
    await click('startRun')
    await tick(6)
    await shot('haruna-intro')
    await click('skip')
    await tick(3)
    assert.equal(await read('distance'), '4.47')
    await shot('haruna')
    // With a stationary camera and car, wind and drifting mist should
    // still change the forest and lake while the race clock stays at zero.
    const moved = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 192
      canvas.height = 108
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const capture = (frames) => {
        tick(frames)
        ctx.drawImage(document.getElementById('game'), 0, 0, 192, 108)
        return ctx.getImageData(0, 19, 192, 33).data
      }
      const a = capture(1)
      const b = capture(36)
      let changed = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i + 1] - b[i + 1]) > 1) changed++
      return changed
    })
    assert.ok(moved > 100, 'Expected movement in the mountain view at idle')
    assert.equal(await read('time'), '00:00.000')
    assert.equal(await read('unbanked'), '')
    assert.equal(await page.locator('#hud').evaluate((el) => el.inert), false)
    await k.press('Escape')
    await click('toHome')
    await click('brand')
    await pickMap('hakone-1')
    await pickCar('r34')
    await tick(2)
    assert.equal(await read('badge'), 'R34')
    assert.equal(await read('routeLength'), '3.55 KM')
    await click('homeRanks')
    assert.equal(await page.locator('#board').isVisible(), true)
    assert.equal(await page.locator('#postRun').isVisible(), false)
    await click('closeBoard')
    await click('homeSettings')
    assert.equal(await page.locator('#restart').isVisible(), false)
    await click('lights')
    assert.equal(await page.locator('#lights').getAttribute('aria-pressed'), 'false')
    await click('resume')
    await k.press('h')
    await k.press('ArrowRight')
    assert.equal(await page.locator('[data-sky="night"]').getAttribute('aria-pressed'), 'true')
    await tick(3)
    await shot('night')
    await k.press('Enter')
    await tick(4)
    assert.equal(await page.locator('#intro').isVisible(), true)
    await shot('intro')
    await tick(35)
    assert.equal(await page.locator('#intro').isVisible(), false)
    assert.equal(await read('time'), '00:00.000')
    await shot('night-road')
    // Read the road in front of the parked car in the actual WebGL frame.
    // An illuminated button alone should never satisfy the headlights test.
    const roadLight = () =>
      page.evaluate(() => {
        const capture = document.createElement('canvas')
        capture.width = 120
        capture.height = 68
        const ctx = capture.getContext('2d')
        tick(1)
        ctx.drawImage(document.getElementById('game'), 0, 0, 120, 68)
        const px = ctx.getImageData(40, 30, 42, 13).data
        return px.reduce((sum, v, i) => (i % 4 === 3 ? sum : sum + v), 0)
      })
    const lit = await roadLight()
    await k.press('h')
    const dark = await roadLight()
    assert(lit > dark * 1.02, 'Headlights must visibly illuminate the road')
    await k.press('h')
    await k.press('Escape')
    assert.equal(await page.locator('#lights').getAttribute('aria-pressed'), 'true')
    await click('toHome')
    await page.setViewportSize({ width: 390, height: 844 })
    await click('garageButton')
    await page.waitForTimeout(240)
    const lastPart = await page.locator('[data-part="4"]').boundingBox()
    assert(
      lastPart && lastPart.y + lastPart.height <= 844,
      'All five upgrades should fit on a portrait phone',
    )
    await shot('mobile-parts')
    await click('closeGarage')
    await page.locator('[data-sky="rain"]').evaluate((el) => el.click())
    await tick(3)
    await shot('rain-mobile')
    const launch = await page.locator('#startRun').boundingBox()
    assert(launch.x > 0 && launch.x + launch.width < 390 && launch.y + launch.height < 844)
    await click('startRun')
    await k.press('Space')
    await tick(2)
    assert.equal(await page.locator('#hud').isVisible(), true)
    await shot('rain-road')
    await k.press('Escape')
    await click('toHome')
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.locator('[data-sky="golden"]').evaluate((el) => el.click())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await click('startRun')
    await tick(2)
    assert.equal(await page.locator('#intro').isVisible(), false)
    assert.equal(await page.locator('#hud').isVisible(), true)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    console.log('Menu, weather, lights, camera intro, skip and reduced motion passed.')
    await shot('start')
    await k.down('w')
    await tick(22)
    await k.down('d')
    await k.down('Space')
    await tick(4)
    console.log(await read('combo'))
    await page.waitForTimeout(300)
    await page.waitForFunction(() => window.spoken > 0, null, { polling: 30, timeout: 6500 })
    await shot('drift')
    await k.up('Space')
    await k.up('d')
    await tick(26)
    assert(+(await read('score')) > 0)
    await k.up('w')
    await k.press('Escape')
    await tick(2)
    const paused = await read('time')
    const waitForDrawer = () =>
      page.evaluate(() =>
        Promise.all(
          document
            .querySelector('#menu')
            .getAnimations({ subtree: true })
            .map((a) => a.finished.then(() => true)),
        ),
      )
    await waitForDrawer()
    const drawer = await page.locator('.preferences').boundingBox()
    assert(drawer.x > 640 && Math.abs(drawer.x + drawer.width - 1280) < 1)
    assert.equal(drawer.height, 720)
    assert.equal(
      await page.locator('#pages').evaluate((el) => getComputedStyle(el).fontFamily.includes('Race')),
      true,
    )
    await shot('settings')
    await click('preview')
    await page.waitForFunction(() => window.lastPreview?.currentTime > 0, null, { polling: 30 })
    const lead = await page.evaluate(() => window.lastPreview.src)
    await click('preview')
    await click('preview')
    await page.waitForFunction(() => window.lastPreview?.currentTime > 0, null, { polling: 30 })
    assert.notEqual(await page.evaluate(() => window.lastPreview.src), lead)
    await tick(2)
    assert.equal(await read('time'), paused)
    await click('keysPage')
    assert.equal(await page.evaluate(() => window.lastPreview.paused), true)
    assert.equal(await page.locator('#keys').isVisible(), true)
    assert.equal(await page.locator('#vol-voice').isVisible(), false)
    assert.equal(await page.locator('#keys dt:has-text("Rewind") + dd').innerText(), 'R')
    assert.doesNotMatch(await read('keys'), /recover|\bQ\b/i)
    await shot('controls')
    await click('setupPage')
    await page.locator('#vol-voice').fill('0')
    assert.equal(await page.locator('#preview').isDisabled(), true)
    await page.locator('#vol-voice').fill('38')
    assert.equal(await page.locator('#vol-voice + output').textContent(), '38%')
    assert.equal(await page.locator('#preview').isEnabled(), true)
    await click('viewBoard')
    await tick(1)
    assert.equal(await page.locator('#board').isVisible(), true)
    await click('byTime')
    assert.equal((await read('metric')).toUpperCase(), 'TIME')
    if (process.env.GAME_URL) {
      await page.waitForFunction(() => !document.getElementById('refreshBoard').disabled, null, {
        polling: 60,
      })
      assert.doesNotMatch(await read('rankStatus'), /could not|unavailable|retry/i)
    }
    await shot('board')
    await click('closeBoard')
    await click('quality')
    await click('camera')
    await click('assist')
    await tick(2)
    assert.equal(await read('time'), paused)
    await click('resume')
    await tick(3)
    await k.press('c')
    await k.press('m')
    await tick(3)
    // A short hold while driving seeks back twice the hold time and freezes at release.
    const ms = async () => {
      const [minutes, seconds, millis] = (await read('time')).split(/[:.]/).map(Number)
      return minutes * 60000 + seconds * 1000 + millis
    }
    const beforeR = await ms()
    await k.down('r')
    await tick(4)
    await k.up('r')
    assert(Math.abs(beforeR - (await ms()) - 800) <= 1)
    assert.equal(await read('count'), '3')
    await tick(22)
    await k.press('Escape')
    await click('assist')
    if (process.env.HIGH === '1') await click('quality')
    await restart()
    await k.press('c')
    await tick(1)
    assert.equal(await read('time'), '00:00.000')
    await k.down('w')
    await tick(22)
    await k.down('d')
    await k.down('Space')
    await tick(4)
    await k.up('Space')
    await k.up('d')
    // Replay deterministic keyboard commands, with no access to browser game state.
    const { at, spawn, step, length } = await import('../src/drive.js')
    const model = spawn(),
      commands = []
    for (let i = 0; i < 1550 && model.s < length; i++) {
      const target =
        at(model.s + model.speed * 0.44).k * model.speed - (model.offset * 0.09 + model.dir * 1.62)
      const brake = i >= 26 && model.speed > 24 && Math.abs(at(model.s + 30).k) > 0.019
      const steer = i < 22 ? 0 : i < 26 ? 1 : Math.abs(target) > 0.26 ? Math.sign(target) : 0
      if (i >= 26) commands.push([steer, brake])
      for (let j = 0; j < 12 && model.s < length; j++)
        step(model, { steer, gas: +!brake, brake: +brake, hand: i >= 22 && i < 26 }, 1 / 120, true)
    }
    const drive = (chunk) =>
      page.evaluate((chunk) => {
        for (const [steer, brake] of chunk) {
          for (const [code, state] of [
            ['KeyW', !brake],
            ['KeyS', brake],
            ['KeyA', steer < 0],
            ['KeyD', steer > 0],
          ]) {
            window.dispatchEvent(new KeyboardEvent(state ? 'keydown' : 'keyup', { code }))
          }
          tick(1)
        }
      }, chunk)
    for (let i = 0; i < commands.length; i += 64) {
      await drive(commands.slice(i, i + 64))
      if (i % 320 === 0) {
        console.log('km left', await read('distance'))
        await shot('course-' + i)
      }
    }
    await tick(3)
    await k.up('w')
    await waitForDrawer()
    await shot('complete')
    const finish = await read('results')
    console.log(finish)
    assert.match(finish, /PTS/)
    assert.match(finish, /×5 top multiplier/)
    await page.waitForFunction(
      () => document.getElementById('earnings').textContent.includes('Garage saved'),
      null,
      { polling: 100, timeout: 25000 },
    )
    console.log('Verified private finish:', await read('earnings'))
    assert.match(await read('earnings'), /XP/)
    assert.match(await read('earnings'), /AE86/)
    assert.equal(await page.locator('#homeLevel').textContent(), 'LV 2')
    assert.equal(await page.locator('[data-car="ae86"] em').textContent(), 'Drive')
    assert((await page.locator('#dailyList .complete').count()) >= 2)
    await shot('careerFinish')
    await restart()
    await tick(2)
    assert.equal(await read('distance'), '3.55')
    assert.equal(await read('score'), '0')
    // Deliberately hit the rail on the approach to bend two.
    const opening = async () => {
      await k.down('w')
      await tick(22)
      await k.down('d')
      await k.down('Space')
      await tick(4)
      await k.up('Space')
      await k.up('d')
    }
    await k.press('m')
    await opening()
    await drive(commands.slice(0, 33))
    await k.up('d')
    await k.down('w')
    await k.down('a')
    await k.down('Space')
    await tick(31)
    await k.up('a')
    await k.up('Space')
    await k.up('w')
    assert.equal(await page.locator('#broken').isVisible(), true)
    assert.match(await read('rewindLabel'), /4 S/i)
    assert.equal(await read('lostPoints'), '3,190')
    assert.match(await read('cost'), /ranked/i)
    const frozen = await read('time')
    await tick(3)
    assert.equal(await read('time'), frozen)
    await page.waitForTimeout(250)
    await shot('broken')
    const checkPromptSize = async () => {
      const fits = await page.locator('#broken').evaluate((el) => el.scrollHeight <= el.clientHeight)
      assert(fits, 'The rewind prompt should fit without scrolling')
    }
    await page.setViewportSize({ width: 568, height: 320 })
    await checkPromptSize()
    await shot('landscape')
    await page.setViewportSize({ width: 1280, height: 720 })
    const checkStock = async (n) => {
      const expected = n === 1 ? '1 rewind left' : n + ' rewinds left'
      assert.equal(await page.locator('#rewindsLeft').textContent(), expected)
      assert.equal(await page.locator('#rewindBars .full').count(), n)
      assert.equal(await page.locator('#hudRewinds').textContent(), n ? 'Rewind ×' + n : '0 left')
    }
    await checkStock(2)
    assert.equal(await page.locator('#rewind kbd').textContent(), 'R')
    await k.press('q')
    assert.equal(await page.locator('#broken').isVisible(), true)
    const crashedAt = await ms()
    await k.down('r')
    await tick(10)
    await checkStock(1)
    assert(Math.abs((await ms()) - crashedAt + 2000) <= 1)
    await shot('reverse')
    await tick(6)
    await k.up('r')
    const chosen = await ms()
    assert(Math.abs(chosen - crashedAt + 3200) <= 1)
    assert.equal(await read('count'), '3')
    await shot('countdown')
    await tick(15)
    assert.equal(await read('count'), '1')
    assert.equal(await ms(), chosen)
    await k.down('w')
    await tick(10)
    assert.equal(await page.locator('#transport').isVisible(), false)
    await k.up('w')
    await k.press('Escape')
    await restart()
    await checkStock(2)
    // Early crashes can go back to the grid without resetting the two credits.
    const earlyCrash = async (left) => {
      await k.down('w')
      await tick(22)
      await k.down('a')
      await k.down('Space')
      await tick(21)
      await k.up('a')
      await k.up('Space')
      await k.up('w')
      await checkStock(left)
      assert.equal(await page.locator('#broken').isVisible(), left > 0)
      if (left) assert.match(await read('rewindLabel'), /HOLD TO REWIND/i)
    }
    await earlyCrash(2)
    await click('continueRun')
    await checkStock(2)
    const continued = await read('time')
    await tick(2)
    assert((await read('time')) > continued)
    await k.press('Escape')
    await restart()
    for (let left = 2; left > 0; left--) {
      await earlyCrash(left)
      await page.setViewportSize(left === 2 ? { width: 568, height: 320 } : { width: 320, height: 568 })
      await checkPromptSize()
      await page.waitForTimeout(235)
      await shot('left-' + left)
      if (left === 2) await k.down('r')
      else {
        const box = await page.locator('#rewind').boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down()
      }
      await tick(21)
      if (left === 2) await k.up('r')
      else await page.mouse.up()
      await tick(23)
      assert.equal(await read('time'), '00:00.000')
      assert.equal(await page.locator('#transport').isVisible(), false)
      await checkStock(left - 1)
      if (left === 2) {
        await k.press('Escape')
        await click('rewindPref')
        await click('rewindPref')
        await click('resume')
        await checkStock(1)
        await tick(1)
      }
    }
    await shot('empty')
    await page.setViewportSize({ width: 1280, height: 720 })
    await earlyCrash(0)
    const afterCrash = await ms()
    await k.press('r')
    await tick(3)
    assert(Math.abs((await ms()) - afterCrash - 300) <= 1)
    await checkStock(0)
    await k.press('Escape')
    await restart()
    await earlyCrash(2)
    await k.down('r')
    await tick(21)
    await k.up('r')
    await tick(23)
    await checkStock(1)
    await opening()
    for (let i = 0; i < commands.length; i += 64) await drive(commands.slice(i, i + 64))
    await k.up('w')
    await tick(3)
    assert.match(await read('results'), /1 rewind/i)
    assert.doesNotMatch(await read('results'), /unranked|practice/i)
    await page.waitForFunction(
      () => document.getElementById('earnings').textContent.includes('Garage saved'),
      null,
      { polling: 60, timeout: 45000 },
    )
    await click('viewBoard')
    if (process.env.GAME_URL)
      await page.waitForFunction(() => !document.getElementById('refreshBoard').disabled, null, {
        polling: 55,
      })
    assert.equal(await page.locator('#postRun').isVisible(), !!process.env.GAME_URL)
    await click('closeBoard')
    await restart()
    await k.press('m')
    await tick(2)
    console.log(
      'Rewind passed: variable holds, pointer control, two uses, reset, ranked save after rewind.',
    )
    // Landscape phones keep the sound mixer on its own page.
    await page.setViewportSize({ width: 844, height: 390 })
    await k.press('Escape')
    await waitForDrawer()
    await click('audioPage')
    const mixer = await page.locator('#mixer').boundingBox()
    const footer = await page.locator('#viewBoard').boundingBox()
    assert(mixer.x > 420 && mixer.y + mixer.height <= footer.y + 1)
    await shot('compact')
    assert.equal(await page.locator('#preview').isDisabled(), true)
    await k.press('m')
    await click('preview')
    assert.equal(await page.locator('#preview').getAttribute('aria-pressed'), 'true')
    await click('dismiss')
    assert.equal(await page.evaluate(() => window.lastPreview.paused), true)
    assert.equal(await page.locator('#menu').isVisible(), false)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
test().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
