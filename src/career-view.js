import { $, points } from './hud.js'
import {
  cars,
  fleet,
  paints,
  levelOf,
  owned,
  xpStep,
  dayAt,
  dayLength,
  dailyProgress,
  challenges,
} from './career.js'

export function careerView({ choose, paint, restore }) {
  const dialog = $('tuning'),
    tabs = [...$('garageTabs').children]
  let shown = 'tune',
    day,
    offset = 0,
    data,
    preview
  function switchTo(tab) {
    shown = tab
    $('garageTitle').textContent = {
      tune: 'Upgrades',
      cars: 'Change car',
      paint: 'Paint',
      daily: 'Daily challenges',
    }[tab]
    restore()
    preview = null
    for (const b of tabs) {
      const on = b.dataset.tab === tab
      b.setAttribute('aria-pressed', on)
      $(b.dataset.tab + 'Page').hidden = !on
    }
    dialog.dataset.page = tab
    $('carSpecs').hidden = tab === 'daily' || tab === 'cars'
    $('garageNotice').textContent = ''
    dialog.scrollTop = 0
    drawList()
    drawDaily()
  }
  for (const b of tabs) b.onclick = () => switchTo(b.dataset.tab)
  dialog.addEventListener('close', () => {
    restore()
    preview = null
  })
  function drawList() {
    if (!data) return
    const { profile, current, busy } = data
    $('carCount').textContent =
      cars.filter((id) => owned(profile, id)).length + ' / ' + cars.length + ' unlocked'
    for (const b of $('carList').children) {
      const id = b.dataset.car,
        spec = fleet[id],
        locked = !owned(profile, id)
      b.querySelector('i').style.backgroundColor = paints[profile.cars[id].paint][1]
      b.setAttribute('aria-pressed', id === (preview || current))
      b.disabled = busy
      b.querySelector('em').textContent = locked
        ? (preview === id ? 'Preview · ' : '') + 'LV ' + spec.level
        : id === current
          ? 'Selected'
          : 'Drive'
      b.classList.toggle('locked', locked)
    }
  }
  for (const id of cars) {
    const spec = fleet[id],
      b = document.createElement('button')
    b.dataset.car = id
    b.innerHTML = '<i></i><span><b></b><small></small></span><em></em>'
    b.querySelector('b').textContent = spec.name + ' ' + spec.badge
    b.querySelector('small').textContent = spec.trait
    b.onclick = () => choose(id)
    $('carList').append(b)
  }
  paints.forEach(([name, color], index) => {
    const b = document.createElement('button')
    b.setAttribute('aria-label', name)
    b.style.setProperty('--shade', color)
    b.title = name
    b.dataset.paint = index
    b.onclick = () => paint(index)
    $('paints').append(b)
  })
  $('factory').onclick = () => paint(fleet[data.current].paint)
  function countdown() {
    const ms = Date.now() + offset
    const left = Math.ceil((dayLength - (ms % dayLength)) / 60000)
    $('resetTime').textContent =
      'Resets in ' + Math.floor(left / 60) + 'h ' + String(left % 60).padStart(2, '0') + 'm'
  }
  function drawDaily() {
    if (!data) return
    day = dayAt(Date.now() + offset)
    const goals = challenges(day),
      progress = dailyProgress(data.profile, day)
    const count = goals.filter((g, i) => progress[i] >= g.target).length
    $('dailyCount').textContent = count + '/3'
    countdown()
    $('dailyList').replaceChildren(
      ...goals.map((g, i) => {
        const row = document.createElement('div')
        const done = progress[i] >= g.target
        row.className = done ? 'goal complete' : 'goal'
        row.innerHTML =
          '<div><b></b><em></em></div><progress></progress><div><small></small><span></span></div>'
        row.querySelector('b').textContent = g.title
        row.querySelector('em').textContent = done ? '✓ Complete' : g.sum ? 'Cumulative' : 'One run'
        const bar = row.querySelector('progress')
        bar.max = g.target
        bar.value = progress[i]
        bar.setAttribute('aria-label', g.title)
        row.querySelector('small').textContent =
          points(progress[i]) + ' / ' + points(g.target) + ' ' + g.unit
        row.querySelector('span').textContent = '+' + g.xp + ' XP   ·   +' + g.credits + ' CR'
        return row
      }),
    )
  }
  setInterval(() => {
    if (day !== dayAt(Date.now() + offset)) drawDaily()
    else if (shown === 'daily' && dialog.open) countdown()
  }, 15000)
  return {
    switchTo,
    serverTime(time) {
      if (Number.isFinite(time)) offset = time - Date.now()
    },
    preview(id) {
      preview = id
      drawList()
    },
    draw(profile, current, busy, available) {
      data = { profile, current, busy }
      const level = levelOf(profile.xp),
        progress = profile.xp % xpStep
      $('homeLevel').textContent = 'LV ' + level
      $('careerLevel').textContent = 'Driver level ' + level
      $('xpBar').max = xpStep
      $('xpBar').value = progress
      $('xpCount').textContent = progress + ' / ' + xpStep + ' XP'
      const next = cars.map((id) => fleet[id]).find((spec) => spec.level > level)
      $('nextUnlock').textContent = next
        ? 'Next · ' +
          next.name +
          ' ' +
          next.badge +
          ' at LV ' +
          next.level +
          '   /   ' +
          points((next.level - 1) * xpStep - profile.xp) +
          ' XP left'
        : 'All cars unlocked · ' + points(profile.xp) + ' total XP'
      const color = profile.cars[current].paint
      $('paintName').textContent = paints[color][0]
      for (const b of $('paints').children) {
        b.setAttribute('aria-pressed', Number(b.dataset.paint) === color)
        b.disabled = busy || !available
      }
      $('factory').disabled = busy || !available || color === fleet[current].paint
      for (const b of tabs) b.disabled = busy
      drawList()
      drawDaily()
    },
  }
}
