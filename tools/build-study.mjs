import fs from 'node:fs'
function data(file) {
  return fs
    .readFileSync('analysis/' + file + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(',').map((s) => (s ? +s : null)))
}
const frames = data('frames').map((r) => r.slice(2))
const marks = data('corner')
fs.writeFileSync(
  'analysis/index.html',
  fs
    .readFileSync('src/study.html', 'utf8')
    .replace('/*DATA*/', () => JSON.stringify(frames))
    .replace('/*MARKS*/', () => JSON.stringify(marks)),
)
