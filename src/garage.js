import { $, points, time } from './hud.js'
import { activeTrack } from './drive.js'
import { validName, version } from './replay.js'
import { parts, prices, fitted, division, fresh, reward, bestKey, change } from './progression.js'
import { cars, fleet as models, paints, owned, metrics, migrate } from './career.js'
import { careerView } from './career-view.js'

const offline = location.protocol === 'file:'
const pages = location.hostname === 'abhimanyuthakur98.github.io'
const base = pages ? 'https://hakone-mountain-drift.vercel.app' : ''
export const boardURL = base + '/api/leaderboard'
function read(k) {
  try {
    return localStorage.getItem('hakone.' + k)
  } catch {
    return null
  }
}
function store(k, v) {
  try {
    localStorage.setItem('hakone.' + k, v)
    return true
  } catch {
    return false
  }
}
function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
async function send(path, body) {
  // A replay receipt protects run retries. Purchases carry their original
  // revision, so an interrupted response cannot buy the next level as well.
  const payload = JSON.stringify(body)
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        cache: 'no-store',
        signal: AbortSignal.timeout(body.commands ? 20000 : 10000),
      })
      const json = await res.json()
      if (!res.ok) {
        const e = Error(json.error || 'Could not sync. Try again.')
        e.permanent = res.status >= 400 && res.status < 500 && ![408, 425, 429].includes(res.status)
        throw e
      }
      return json
    } catch (e) {
      if (e.permanent || attempt || !navigator.onLine) throw e
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

export async function openGarage(current, swap, repaint, restore) {
  const dialog = $('tuning'),
    profile = $('profile'),
    nickname = $('nickname')
  const local = read('key') || newKey()
  store('key', local)
  const token = read('linkedKey') || local
  let data = fresh(),
    provider = null,
    tag = '',
    methods = {},
    busy = false,
    online = false,
    rewards = false
  const cacheKey = 'lastDriver.' + token.slice(0, 12)
  let pending = 0
  const isPrivate = () => data.private ?? (!data.name && token === local && read('autoName') === '')
  const guestName = () => (tag ? 'Guest #' + tag.slice(0, 6).toUpperCase() : 'Guest')
  const available = () => cars.filter((id) => owned(data, id))
  let preview = null,
    pendingPaint = null
  const view = careerView({
    choose,
    restore() {
      preview = null
      restore()
      repaint(data.cars[current()].paint)
    },
    async paint(index) {
      if (busy || data.cars[current()].paint === index) return
      pendingPaint = index
      await mutate('paint', { car: current(), paint: index }, paints[index][0] + ' applied')
      pendingPaint = null
      draw()
    },
  })
  const levels = () => fitted(data, current())
  const group = () => division(levels())
  const identity = () => ({ token: provider ? undefined : token, account: tag })
  const profileCall = (action, fields = {}) => send('/api/profile', { action, ...identity(), ...fields })
  function applyResult(response) {
    if (!response.profile || (tag && tag !== response.tag) || response.profile.revision < data.revision)
      return
    tag = response.tag
    provider = response.provider
    methods = response.providers || methods
    rewards = response.rewards ?? rewards
    data = migrate(response.profile)
    view.serverTime(response.serverTime)
    if (!provider && token === local && !data.revision && validName(read('autoName')))
      data.name = read('autoName')
    online = true
    store(cacheKey, JSON.stringify({ tag, provider, private: isPrivate() }))
    draw()
  }
  function best() {
    const key = bestKey(activeTrack.id, levels())
    const saved = data.best[key] || {}
    let score = saved.score || 0,
      ms = saved.ms || 0
    if (offline && token === local && group() === 'stock') {
      const old = (activeTrack.id === version ? 'hakone' : activeTrack.id) + 'Best'
      try {
        score = Math.max(score, Number(localStorage.getItem(old)) || 0)
        ms = Math.min(ms || Infinity, Number(localStorage.getItem(old + 'Time')) || Infinity)
        if (!Number.isFinite(ms)) ms = 0
      } catch {}
    }
    $('personalBest').hidden = !ms && !score && !pending
    $('personalBest').textContent =
      (score || ms
        ? group() + ' best  ' + points(score) + ' pts' + (ms ? '  /  ' + time((ms + 0.01) / 1000) : '')
        : '') +
      (pending
        ? (score || ms ? ' · ' : '') + pending + (pending === 1 ? ' run' : ' runs') + ' pending sync'
        : '')
    return score
  }
  function draw() {
    const id = current(),
      spec = models[id],
      car = data.cars[id]
    const label =
      provider === 'google'
        ? 'Google'
        : provider === 'apple'
          ? 'Apple'
          : token === local
            ? ''
            : 'Linked driver'
    $('profileLabel').textContent =
      data.name || (offline ? 'Enter driver name' : isPrivate() ? 'Private driver' : guestName())
    $('profileButton').title =
      'Driver profile · ' + (isPrivate() ? 'Private' : 'Ranked finishes saved automatically')
    $('guest').textContent = isPrivate() ? 'Rank as guest' : 'Play privately'
    $('guest').hidden = offline
    $('wallet').textContent = $('balance').textContent = points(data.credits) + ' CR'
    $('buildTag').textContent = group()
    $('garageModel').textContent = spec.name + ' ' + spec.badge
    $('traits').textContent = spec.trait
    view.draw(data, id, busy, offline || online)
    if (!preview) repaint(pendingPaint ?? car.paint)
    $('garageMeta').textContent =
      data.finishes +
      ' finishes · ' +
      (offline ? 'Device save' : online ? 'Cloud save' : 'Sync unavailable')
    $('loadout').hidden = !car.levels.some(Boolean)
    $('loadout').disabled = busy || $('loadout').hidden
    $('upgradeCount').textContent =
      car.levels.reduce((sum, n) => sum + n, 0) + ' / ' + prices.length * parts.length + ' upgrades'
    $('loadout').textContent = group() === 'stock' ? 'Fit upgrades' : 'Return to stock'
    $('classLabel').textContent = group()
    $('garageNext').disabled = busy
    $('garageParts').replaceChildren(
      ...parts.map(([name, hint, gain], i) => {
        const level = car.levels[i],
          price = prices[level]
        const row = document.createElement('div')
        row.className = 'part'
        row.innerHTML =
          '<div><strong></strong><span class="pips"></span><small></small></div><button></button>'
        row.querySelector('strong').textContent = name
        row.querySelector('small').textContent = price ? gain + ' · ' + hint : hint + ' · Fully upgraded'
        for (let j = 0; j < prices.length; j++) {
          const bar = document.createElement('i')
          if (j < level) bar.className = 'owned'
          row.querySelector('.pips').append(bar)
        }
        const b = row.querySelector('button')
        b.dataset.part = i
        b.textContent = price ? points(price) + ' CR' : 'Max'
        b.setAttribute(
          'aria-label',
          name + ' level ' + level + (price ? ', upgrade for ' + price + ' credits' : ', maximum'),
        )
        b.disabled = busy || !price || price > data.credits || (!offline && !online)
        b.onclick = () =>
          mutate(
            'buy',
            { car: id, part: i, revision: data.revision },
            name + ' upgraded to level ' + (level + 1),
          )
        return row
      }),
    )
    $('syncLabel').textContent = offline
      ? 'Device save'
      : !online
        ? 'Sync unavailable'
        : label
          ? label + ' · Connected'
          : 'Cloud save · Guest'
    $('social').hidden = offline || !!provider || pages
    $('switchSite').hidden = !pages
    $('deviceLink').hidden = offline || !!provider
    $('logout').hidden = !(provider || token !== local)
    $('logout').textContent = provider ? 'Sign out' : 'Return to this device’s driver'
    for (const p of ['google', 'apple']) {
      $(p).disabled = !methods[p] || busy
      $(p).title = methods[p] ? 'Continue with ' + p : 'Provider registration pending'
    }
    $('pending').hidden = !!(methods.google && methods.apple)
    $('syncRetry').hidden = offline || online
    for (const id of ['saveName', 'guest', 'restoreSave', 'showCode']) $(id).disabled = busy
    best()
  }
  async function refresh() {
    if (offline) return
    try {
      const result = await profileCall('load')
      if (tag && tag !== result.tag) {
        if (!$('home').hidden) location.reload()
        return
      }
      applyResult(result)
      // Migrate an existing opt-in only on this browser's own guest profile.
      if (!provider && token === local && !data.revision && data.name) {
        applyResult(await profileCall('name', { name: data.name, revision: data.revision }))
      }
    } catch {
      online = false
      draw()
    }
  }
  async function mutate(action, fields, success) {
    if (busy) return
    const editing = action === 'name',
      notice = $(editing ? 'profileStatus' : 'garageNotice')
    busy = true
    draw()
    notice.textContent = offline ? 'Saving…' : 'Syncing…'
    try {
      if (offline) {
        const next = structuredClone(data)
        if (editing) next.name = fields.name
        else change(next, { action, revision: data.revision, ...fields })
        next.revision++
        if (!store('offline', JSON.stringify(next))) throw Error('Allow browser storage to save changes.')
        data = next
      } else applyResult(await profileCall(action, { revision: data.revision, ...fields }))
      if (editing) {
        if (!provider && token === local) store('autoName', fields.name)
        profile.close()
      }
      notice.textContent = success
    } catch (e) {
      const revision = data.revision,
        before = data.cars[fields.car]?.levels[fields.part]
      if (!offline) await refresh()
      const car = data.cars[fields.car]
      const applied =
        online &&
        data.revision === revision + 1 &&
        ((action === 'buy' && car.levels[fields.part] === before + 1) ||
          (action === 'equip' && car.enabled === fields.enabled) ||
          (action === 'paint' && car.paint === fields.paint))
      notice.textContent = applied ? success : e.message
    } finally {
      busy = false
      draw()
    }
  }
  $('loadout').onclick = () =>
    mutate(
      'equip',
      { car: current(), enabled: !data.cars[current()].enabled, revision: data.revision },
      group() === 'stock' ? 'Upgrades fitted' : 'Stock setup restored. Your parts are saved.',
    )
  $('changeCar').onclick = () => openPage('cars')
  $('paintButton').onclick = () => openPage('paint')
  $('garageButton').onclick = () => openPage('tune')
  $('dailyButton').onclick = () => openPage('daily')
  function openPage(page) {
    view.switchTo(page)
    $('garageNotice').textContent = ''
    dialog.showModal()
    dialog.scrollTop = 0
    draw()
    if (!offline) refresh()
  }
  $('closeGarage').onclick = () => dialog.close()
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return
    const bounds = dialog.getBoundingClientRect()
    if (e.clientX < bounds.left || e.clientY < bounds.top) dialog.close()
  })
  $('garageNext').onclick = () => choose()
  async function choose(id) {
    if (busy) return
    const locked = id && !owned(data, id)
    busy = true
    draw()
    $('garageNotice').textContent = 'Loading car…'
    try {
      if (!(await swap(id, locked))) {
        $('garageNotice').textContent = 'Could not load car. Try again.'
        return
      }
      if (id && !locked && dialog.open && dialog.dataset.page === 'cars') dialog.close()
      preview = locked && dialog.open ? id : null
      view.preview(preview)
      $('garageNotice').textContent = preview ? 'Preview only · Unlocks at level ' + models[id].level : ''
    } finally {
      busy = false
      draw()
    }
  }
  const userMessage = (msg) => ($('profileStatus').textContent = msg)
  function openProfile() {
    nickname.value = data.name || ''
    nickname.setCustomValidity('')
    userMessage(!offline && !online ? 'Unable to reach cloud saves.' : '')
    profile.showModal()
    profile.scrollTop = 0
    nickname.select()
  }
  $('profileButton').onclick = openProfile
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !busy && !profile.open && !$('home').hidden) refresh()
  })
  $('closeProfile').onclick = () => profile.close()
  profile.onclose = () => {
    $('deviceLink').open = false
    $('privacy').open = false
    $('driverCode').value = $('restoreCode').value = ''
    $('driverCode').hidden = true
    $('copyCode').hidden = true
  }
  $('syncRetry').onclick = async () => {
    await refresh()
    userMessage(online ? 'Garage synced.' : 'Unable to reach the save service.')
  }
  nickname.oninput = () => nickname.setCustomValidity('')
  $('guest').onclick = () => mutate('name', { name: '', rankedGuest: isPrivate() }, '')
  $('nameForm').onsubmit = (e) => {
    e.preventDefault()
    if (!validName(nickname.value)) {
      nickname.setCustomValidity(
        'Start with a letter or number. Use up to 16 letters, numbers, spaces, periods, underscores or hyphens.',
      )
      nickname.reportValidity()
      return
    }
    mutate('name', { name: nickname.value.trim() }, '')
  }
  $('showCode').onclick = async () => {
    try {
      const result = await profileCall('create')
      if (!profile.open || result.provider) return
      applyResult(result)
      $('driverCode').hidden = false
      $('copyCode').hidden = false
      $('driverCode').value = token.match(/.{4}/g).join('-')
      $('driverCode').select()
    } catch (e) {
      userMessage(e.message)
    }
  }
  $('copyCode').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('driverCode').value)
      userMessage('Private code copied. Keep it somewhere safe.')
    } catch {
      $('driverCode').select()
      userMessage('Copy the selected driver code.')
    }
  }
  $('restoreSave').onclick = async () => {
    const key = $('restoreCode').value.trim().toLowerCase().replace(/[\s-]/g, '')
    if (!/^[0-9a-f]{32}$/.test(key)) return userMessage('Enter the complete driver code.')
    try {
      const saved = await send('/api/profile', { action: 'restore', token: key })
      if (!profile.open || saved.provider) return
      if (!store('linkedKey', key === local ? '' : key)) throw Error('Enable browser storage first.')
      location.reload()
    } catch (e) {
      userMessage(e.message)
    }
  }
  for (const method of ['google', 'apple', 'logout'])
    $(method).onclick = async () => {
      if (method === 'logout' && !provider) {
        store('linkedKey', '')
        location.reload()
        return
      }
      try {
        const result = await send('/api/auth', { provider: method, token })
        if (result.url) location.assign(result.url)
        else location.reload()
      } catch (e) {
        userMessage(e.message)
      }
    }
  if (offline) {
    try {
      data = migrate(JSON.parse(read('offline')) || fresh())
    } catch {}
    $('privacy').hidden = true
    $('profileInfo').textContent =
      'This offline edition saves progress in your browser. Open the online game to sync across devices.'
  } else {
    await refresh()
    if (!online) {
      try {
        const previous = JSON.parse(read(cacheKey))
        if (previous?.tag) {
          tag = previous.tag
          provider = previous.provider
          data.private = previous.private
        }
      } catch {}
    }
    const login = new URLSearchParams(location.search).get('login')
    if (login) {
      history.replaceState(null, '', location.pathname)
      openProfile()
      userMessage(provider ? 'Signed in. Your garage is ready.' : 'Sign-in did not finish. Try again.')
    }
  }
  draw()
  return {
    draw,
    available,
    best,
    identity,
    group,
    get name() {
      return data.name || guestName()
    },
    get private() {
      return isPrivate()
    },
    get scope() {
      return provider ? tag : 'guest.' + token.slice(0, 12)
    },
    pending(count) {
      pending = count
      best()
    },
    async sendRun(body, publish) {
      const res = publish
        ? await send('/api/leaderboard', { ...body, ...identity() })
        : await profileCall('run', body)
      applyResult(res)
      return res
    },
    get tag() {
      return tag
    },
    get open() {
      return dialog.open || profile.open
    },
    get busy() {
      return busy
    },
    setup() {
      return { car: current(), levels: [...levels()] }
    },
    get rewards() {
      return rewards
    },
    async claimReward(request) {
      const result = await profileCall('reward', { request })
      applyResult(result)
      return result.ticket
    },
    async saveRun(p, body) {
      if (offline) {
        const next = structuredClone(data)
        const receipt = reward(
          next,
          body.course,
          body.levels,
          {
            score: p.points,
            ms: Math.floor(p.elapsed * 1000),
          },
          metrics(p),
        )
        if (!store('offline', JSON.stringify(next))) throw Error('Storage unavailable')
        data = next
        draw()
        return receipt
      }
      throw Error('Use the replay outbox for online saves.')
    },
    applyResult,
  }
}
