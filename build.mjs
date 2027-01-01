import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const binary = process.env.ESBUILD || '.work/package/esbuild.exe'
const web = process.argv.includes('--web')
const publisher = web && process.env.VERCEL_ENV === 'production'
const opts = {
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
}
let script
if (web) {
  const build = createRequire(import.meta.url)('esbuild').buildSync({
    ...opts,
    loader: { '.car': 'file', '.webp': 'file', '.jpg': 'file', '.mp3': 'file' },
    outdir: 'dist',
    assetNames: 'media/[name]-[hash]',
    entryNames: 'media/game-[hash]',
    publicPath: './',
    metafile: true,
  })
  const entry = Object.keys(build.metafile.outputs).find((f) => f.endsWith('.js'))
  script = '<script src="' + entry.slice(5) + '"></script>'
  fs.copyFileSync('assets/preview.jpg', 'dist/preview.jpg')
  if (publisher) fs.copyFileSync('src/ads.txt', 'dist/ads.txt')
  else if (fs.existsSync('dist/ads.txt')) fs.unlinkSync('dist/ads.txt')
} else {
  const game = fs.existsSync(binary)
    ? execFileSync(
        binary,
        [
          'src/main.js',
          '--bundle',
          '--loader:.car=dataurl',
          '--loader:.webp=dataurl',
          '--loader:.jpg=dataurl',
          '--loader:.mp3=dataurl',
          '--format=iife',
          '--minify',
          '--target=es2020',
        ],
        { encoding: 'utf8', maxBuffer: 46000000 },
      )
    : createRequire(import.meta.url)('esbuild').buildSync({
        entryPoints: ['src/main.js'],
        bundle: true,
        loader: { '.car': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.mp3': 'dataurl' },
        format: 'iife',
        minify: true,
        target: 'es2020',
        write: false,
      }).outputFiles[0].text
  script = '<script>' + game.replace(/<\/script/gi, '<\\/script') + '</script>'
}
const font = (id) =>
  'data:font/woff2;base64,' +
  fs.readFileSync('assets/barlow-condensed-latin-' + id + '.woff2').toString('base64')
const css =
  fs
    .readFileSync('src/style.css', 'utf8')
    .replace('FONT_BOLD', font('700-normal'))
    .replace('FONT_ITALIC', font('800-italic')) +
  '\n' +
  fs.readFileSync('src/panels.css', 'utf8') +
  '\n' +
  fs.readFileSync('src/home.css', 'utf8')
const html = fs
  .readFileSync('src/index.html', 'utf8')
  .replace(
    '<!--PUBLISHER-->',
    publisher ? '<meta name="google-adsense-account" content="ca-pub-8055994514715266">' : '',
  )
  .replace('/*STYLE*/', () => css)
  .replace('<script>/*GAME*/</script>', () => script)
const notices = ['THREE', 'BARLOW']
  .map((name) => fs.readFileSync('vendor/' + name + '-LICENSE.txt', 'utf8'))
  .join('\n\n')
fs.writeFileSync(web ? 'dist/index.html' : 'index.html', html + '\n<!--\n' + notices + '\n-->\n')
