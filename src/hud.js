import { at, length, clamp, corners, rating, bonuses } from './drive.js'
export const $ = (id) => document.getElementById(id)
const dial = $('dial').getContext('2d'),
  map = $('map').getContext('2d')
const red = '#ff4437',
  white = '#fff',
  tau = Math.PI * 2
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const points = (n) => fmt.format(Math.floor(n))
export function time(t) {
  const ms = Math.floor(t * 1000)
  return (
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
function arc(c, r, a, b, color, width = 1) {
  c.beginPath()
  c.arc(0, 0, r, a, b)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}
function shade(c, r) {
  let g = c.createRadialGradient(0, 0, 0.22 * r, 0, 0, r)
  g.addColorStop(0, 'rgba(9,12,20,.63)')
  g.addColorStop(0.8, 'rgba(9,12,20,.42)')
  g.addColorStop(1, 'rgba(9,12,20,.17)')
  c.fillStyle = g
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.fill()
}
function text(c, s, x, y, size, italic = true, color = white) {
  c.font = (italic ? 'italic 800 ' : '700 ') + size + 'px Race, sans-serif'
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(s, x, y)
}
function tach(p) {
  const c = dial
  c.clearRect(0, 0, 602, 550)
  c.save()
  c.translate(301, 289)
  c.scale(2, 2)
  const start = Math.PI * 0.76,
    end = Math.PI * 2.24
  const a = (n) => start + ((end - start) * n) / 9
  shade(c, 135)
  arc(c, 132, start, end, '#ffffff4a', 1)
  arc(c, 126, start, a(7), '#ffffff5c', 4)
  arc(c, 126, a(7), end, red, 4)
  arc(c, 126, start, a(p.rpm / 1000), white, 4)
  for (let j = 0; j <= 45; j++) {
    const ang = a(j / 5),
      big = j % 5 === 0,
      r = big ? 104 : 114
    c.strokeStyle = j >= 35 ? red : '#fff'
    c.lineWidth = big ? 2.15 : 1.21
    c.beginPath()
    c.moveTo(Math.cos(ang) * r, Math.sin(ang) * r)
    c.lineTo(Math.cos(ang) * 120, Math.sin(ang) * 120)
    c.stroke()
    if (big) text(c, j / 5, Math.cos(ang) * 92, Math.sin(ang) * 92, 16, true, j >= 35 ? red : white)
  }
  c.save()
  c.rotate(a(p.rpm / 1000))
  c.shadowColor = red
  c.shadowBlur = 12
  c.fillStyle = red
  c.beginPath()
  c.moveTo(69, -2.6)
  c.lineTo(131, 0)
  c.lineTo(69, 2.6)
  c.fill()
  c.restore()
  text(c, 'RPM × 1000', 0, -60, 10.7, false, '#ffffffbc')
  text(c, Math.round(p.speed * 3.6), -1, -4, 84)
  text(c, 'KM/H', 0, 41, 16.5, true)
  c.save()
  c.translate(0, 79)
  c.transform(1, 0, -0.19, 1, 0, 0)
  c.fillStyle = red
  c.beginPath()
  c.roundRect(-19, -16, 38, 32, 3)
  c.fill()
  c.restore()
  text(c, p.speed < 0.14 && p.power === 0 ? 'N' : p.gear, 0, 79, 26)
  c.restore()
}
function nav(p) {
  const c = map
  c.clearRect(0, 0, 490, 490)
  c.save()
  c.translate(245, 245)
  c.scale(2, 2)
  shade(c, 118)
  arc(c, 118, 0, tau, '#ffffff70', 1.35)
  arc(c, 113, -1.8, -1.34, '#fff', 1.7)
  c.beginPath()
  c.arc(0, 0, 115, 0, tau)
  c.clip()
  const pos = at(p.s, p.offset),
    a = pos.a + p.dir * 0.7,
    cs = Math.cos(a),
    sn = Math.sin(a)
  const convert = (s) => {
    const b = at(s),
      x = b.x - pos.x,
      z = b.z - pos.z
    return [(cs * x + sn * z) * 0.95, 51 + (cs * z - sn * x) * 0.95]
  }
  c.lineJoin = c.lineCap = 'round'
  for (const [color, size, done] of [
    ['#10121a9a', 13, false],
    ['white', 6, false],
    [red, 6, true],
  ]) {
    c.beginPath()
    for (let s = Math.max(-64, p.s - 100); s <= Math.min(done ? p.s : p.s + 307, length); s += 2)
      c.lineTo(...convert(s))
    c.strokeStyle = color
    c.lineWidth = size
    c.stroke()
  }
  if (length - p.s < 285) {
    const [x, y] = convert(length)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        c.fillStyle = (i + j) % 2 ? '#111' : 'white'
        c.fillRect(x + i * 5 - 10, y + j * 5 - 8, 5, 5)
      }
  }
  c.translate(0, 51)
  c.rotate(p.dir * 0.3 + p.slide)
  c.shadowBlur = 14
  c.shadowColor = '#140a0d'
  c.lineWidth = 3.1
  c.strokeStyle = '#fff'
  c.fillStyle = red
  c.beginPath()
  c.moveTo(0, -17)
  c.lineTo(11, 12)
  c.lineTo(0, 7)
  c.lineTo(-11, 12)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}
// Force the first paint of the instruments, grade and points while loading.
// Hidden elements alone never rasterize. Keep the samples out of live regions.
export function prepareHud(p) {
  const panel = $('hud')
  panel.classList.add('preparing')
  panel.inert = true
  hud(p)
  const samples = {
    rating: 'Good',
    unbanked: '+100',
    multiplier: '×1',
    angle: '14° Slide',
    bonus: 'Linked',
    message: 'Banked',
  }
  for (const [id, label] of Object.entries(samples)) $(id).textContent = label
  $('turn').lastElementChild.textContent = 'Hairpin'
  return () => {
    for (const id of Object.keys(samples)) $(id).textContent = ''
    $('turn').lastElementChild.textContent = ''
    panel.classList.remove('preparing')
    panel.inert = false
  }
}

let until = 0
export function message(s, seconds = 1.2) {
  $('message').textContent = s
  until = performance.now() + 1000 * seconds
}
export function hud(p) {
  nav(p)
  tach(p)
  $('time').textContent = time(p.elapsed)
  $('score').textContent = points(p.points)
  $('distance').textContent = (Math.max(0, length - p.s) / 1000).toFixed(2)
  const progress = clamp(p.s / length) * 100 + '%'
  $('progress').firstElementChild.style.width = progress
  $('progress').children[1].style.left = progress
  const combo = $('combo')
  combo.style.opacity = p.bank > 0 ? 1 : 0
  const approaching = corners.find((t) => t.start > p.s && t.start - p.s < Math.min(92, p.speed * 2.6))
  const warn = $('turn')
  if (approaching && Math.abs(approaching.degrees) > 86 && p.speed > 7) {
    const left = approaching.degrees < 0
    warn.style.opacity = 1
    warn.firstElementChild.style.transform = left ? 'scaleX(-1)' : ''
    warn.lastElementChild.textContent =
      (Math.abs(approaching.degrees) > 120 ? 'HAIRPIN' : 'TIGHT TURN') +
      '   ' +
      Math.ceil(approaching.start - p.s) +
      ' m'
  } else warn.style.opacity = 0
  if (p.bank) {
    const grade = rating(p)
    if (combo.dataset.grade !== grade) {
      combo.dataset.grade = grade
      $('rating').textContent = grade
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        $('rating').animate([{ transform: 'scale(1.32)' }, { transform: 'scale(1)' }], {
          duration: 230,
          easing: 'ease-out',
        })
    }
    $('unbanked').textContent = '+' + points(p.bank)
    $('multiplier').textContent = '×' + p.combo
    $('grace').style.width = clamp(p.grace / 1.7) * 100 + '%'
    $('angle').textContent =
      (p.angle > 9 ? Math.round(p.angle) + '° SLIDE' : 'HOLD THE LINK') +
      '  /  ' +
      p.streak.toFixed(1) +
      ' S'
    $('bonus').textContent =
      p.bonusUntil > p.elapsed
        ? (p.bonus === 'near' ? 'Near miss' : 'Perfect switch') + '  +' + bonuses[p.bonus]
        : p.link > 0
          ? 'Linked'
          : ''
  } else combo.dataset.grade = ''
  $('hints').style.opacity = p.elapsed > 2.1 || p.bank > 0 ? 0 : 1
  $('message').style.opacity = performance.now() < until ? 1 : 0
}
