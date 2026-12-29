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
    await page.waitForFunction(() => window.ready(), null, { polling: 50 })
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
    await tick(1)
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
    await k.press('r')
    await tick(3)
    await k.press('Escape')
    await click('assist')
    if (process.env.HIGH === '1') await click('quality')
    await click('restart')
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
    for (let i = 0; i < commands.length; i += 64) {
      await page.evaluate(
        (chunk) => {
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
        },
        commands.slice(i, i + 64),
      )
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
    await click('restart')
    await tick(2)
    assert.equal(await read('distance'), '3.55')
    assert.equal(await read('score'), '0')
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
