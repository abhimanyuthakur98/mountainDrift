import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const binary = process.env.ESBUILD || '.work/package/esbuild.exe'
const game = fs.existsSync(binary)
  ? execFileSync(
      binary,
      ['src/main.js', '--bundle', '--loader:.png=dataurl', '--format=iife', '--minify', '--target=es2020'],
      { encoding: 'utf8', maxBuffer: 46000000 },
    )
  : createRequire(import.meta.url)('esbuild').buildSync({
      entryPoints: ['src/main.js'],
      bundle: true,
      loader: { '.png': 'dataurl' },
      format: 'iife',
      minify: true,
      target: 'es2020',
      write: false,
    }).outputFiles[0].text
const font = (id) =>
  'data:font/woff2;base64,' +
  fs.readFileSync('assets/barlow-condensed-latin-' + id + '.woff2').toString('base64')
const css = fs
  .readFileSync('src/style.css', 'utf8')
  .replace('FONT_BOLD', font('700-normal'))
  .replace('FONT_ITALIC', font('800-italic'))
const html = fs
  .readFileSync('src/index.html', 'utf8')
  .replace('/*STYLE*/', () => css)
  .replace('/*GAME*/', () => game.replace(/<\/script/gi, '<\\/script'))
const notices = ['THREE', 'BARLOW']
  .map((name) => fs.readFileSync('vendor/' + name + '-LICENSE.txt', 'utf8'))
  .join('\n\n')
fs.writeFileSync('index.html', html + '\n<!--\n' + notices + '\n-->\n')
