// Local frame pacing under real requestAnimationFrame timing. Report the
// first 1.8 s separately so a route change remains visible in the results.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('path')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    await page.goto(pathToFileURL(path.resolve('index.html')).href)
    await page.waitForSelector('#loader', { state: 'hidden' })
    await page.waitForTimeout(1000)
    if (process.argv.includes('--lite')) {
      await page.click('#homeSettings')
      await page.locator('#quality').evaluate((button) => button.click())
      await page.click('#resume')
    }
    console.log('1280 × 720', await page.locator('#quality').getAttribute('data-level'))
    console.log(
      await page.evaluate(() => {
        const gl = document.getElementById('game').getContext('webgl2')
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      }),
    )
    for (const route of ['hakone', 'fuji', 'haruna']) {
      console.log(
        route,
        await page.evaluate(async (route) => {
          const click = (id) => document.getElementById(id).click()
          click('brand')
          document.querySelector('[data-map="' + route + '-1"]').click()
          if (route === 'hakone') {
            click('homeSettings')
            click('rewindPref')
            click('resume')
          }
          click('startRun')
          const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }))
          if (route === 'hakone') key('keydown', 'KeyM')
          key('keydown', 'KeyW')
          const times = []
          const start = performance.now()
          let last = start,
            action = 0
          const steer = route === 'fuji' ? 'KeyA' : 'KeyD'
          const warm = []
          while (last - start < 10500) {
            if (last - start > (route !== 'fuji' ? 2210 : 3720) && action === 0) {
              key('keydown', steer)
              key('keydown', 'Space')
              action = 1
            }
            if (last - start > (route !== 'fuji' ? 2620 : 4290) && action === 1) {
              key('keyup', steer)
              key('keyup', 'Space')
              action = 2
            }
            await new Promise(requestAnimationFrame)
            const now = performance.now()
            if (now - start > 1800) times.push(now - last)
            else warm.push(now - last)
            last = now
          }
          key('keyup', 'KeyW')
          key('keydown', 'Escape')
          click('toHome')
          times.sort((a, b) => a - b)
          return {
            initialMaxMs: Math.max(...warm).toFixed(1),
            maxMs: Math.max(...times).toFixed(1),
            over34ms: times.filter((t) => t > 34).length,
            samples: times.length,
            clock: document.getElementById('time').textContent,
            points: document.getElementById('score').textContent,
            meanFPS: ((times.length * 1000) / times.reduce((a, b) => a + b, 0)).toFixed(1),
            medianMs: times[Math.floor(0.5 * times.length)].toFixed(1),
            p95Ms: times[Math.floor(0.95 * times.length)].toFixed(1),
          }
        }, route),
      )
    }
  } finally {
    await b.close()
  }
})()
