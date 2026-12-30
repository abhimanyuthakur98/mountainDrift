import { $ } from './hud.js'
import { activeTrack, tracks } from './drive.js'
import hakone from '../assets/routes/hakone.jpg'
import fuji from '../assets/routes/fuji.jpg'
import haruna from '../assets/routes/haruna.jpg'

const photos = { 'hakone-1': hakone, 'fuji-1': fuji, 'haruna-1': haruna }
const distance = (track) => (track.length / 1000).toFixed(2) + ' km'

// Rotate the centreline so the start is on the left. Exclude the extra road beyond the finish.
function outline(track) {
  const path = track.path.filter((_, i) => i < track.length && i % 8 === 0)
  path.push(track.path[track.length])
  const end = path.at(-1),
    angle = Math.atan2(end.z, end.x)
  const x = path.map((p) => p.x * Math.cos(angle) + p.z * Math.sin(angle))
  const y = path.map((p) => p.z * Math.cos(angle) - p.x * Math.sin(angle))
  const w = Math.max(...x) - Math.min(...x),
    h = Math.max(...y) - Math.min(...y)
  const scale = Math.min(141 / w, 68 / h)
  const dx = 80 - (Math.min(...x) + w / 2) * scale,
    dy = 40 - (Math.min(...y) + h / 2) * scale
  const points = path.map((_, i) => [(x[i] * scale + dx).toFixed(1), (y[i] * scale + dy).toFixed(1)])
  return (
    '<svg viewBox="0 0 160 80" aria-hidden="true"><polyline points="' +
    points.join(' ') +
    '"/><circle cx="' +
    points[0][0] +
    '" cy="' +
    points[0][1] +
    '" r="5"/><circle cx="' +
    points.at(-1)[0] +
    '" cy="' +
    points.at(-1)[1] +
    '" r="4"/></svg>'
  )
}

export function mapPicker(change) {
  const dialog = $('mapPicker'),
    list = $('mapList')
  for (const track of Object.values(tracks)) {
    const button = document.createElement('button')
    button.dataset.map = track.id
    button.innerHTML =
      '<img alt=""><span class="mapSelection">✓ Selected</span><span class="mapCaption"><strong></strong><small lang="ja"></small><span class="mapStats"></span></span>' +
      outline(track)
    button.querySelector('img').src = photos[track.id]
    button.querySelector('strong').textContent = track.name
    button.querySelector('small').textContent = track.jp
    button.querySelector('.mapStats').textContent = [
      distance(track),
      track.corners.length + ' bends',
      Math.round(-track.at(track.length).y) + ' m descent',
    ].join('  /  ')
    button.onclick = () => {
      dialog.close()
      if (track === activeTrack) return
      change(track.id)
      label()
    }
    list.append(button)
  }
  function label() {
    for (const b of list.children) b.setAttribute('aria-pressed', b.dataset.map === activeTrack.id)
    for (const el of document.querySelectorAll('[data-course]')) el.textContent = activeTrack.name
    for (const el of document.querySelectorAll('[data-jp]')) el.textContent = activeTrack.jp
    $('routeLength').textContent = distance(activeTrack)
    $('bendCount').textContent = activeTrack.corners.length + ' bends'
  }
  $('brand').onclick = () => {
    dialog.showModal()
    list.querySelector('[aria-pressed=true]').focus()
  }
  $('closeMaps').onclick = () => dialog.close()
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) dialog.close()
  })
  label()
  return dialog
}
