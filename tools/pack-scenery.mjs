// Run after changing source PNGs. The game ships the resulting full-size WebP
// textures so web and standalone builds don't need an encoder installed.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const assets = new URL('../assets/', import.meta.url)
await mkdir(new URL('packed/', assets), { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
try {
  const page = await browser.newPage()
  let total = 0,
    packed = 0
  for (const id of [
    'asphalt',
    'stone',
    'fuji',
    'cedars',
    'maples',
    'haruna',
    'broadleaf',
    'understory',
    'canopy',
  ]) {
    const input = await readFile(new URL(id + '.png', assets))
    const encoded = await page.evaluate(async (data) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const url = canvas.toDataURL('image/webp', 0.94)
      if (!url.startsWith('data:image/webp;')) throw Error('This browser has no WebP encoder.')
      return url.split(',')[1]
    }, input.toString('base64'))
    const output = Buffer.from(encoded, 'base64')
    await writeFile(new URL('packed/' + id + '.webp', assets), output)
    total += input.length
    packed += output.length
    console.log(id, input.length, output.length)
  }
  console.log('Total scenery bytes', total, '→', packed)
} finally {
  await browser.close()
}
