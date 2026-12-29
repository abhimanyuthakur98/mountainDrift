import { $, points, time } from './hud.js'
import { activeTrack } from './drive.js'
import { validName, version } from './replay.js'

const endpoint =
  location.hostname === 'abhimanyuthakur98.github.io'
    ? 'https://hakone-mountain-drift.vercel.app/api/leaderboard'
    : '/api/leaderboard'
function read(key) {
  try {
    return localStorage.getItem('hakone.' + key)
  } catch {
    return ''
  }
}
function save(key, value) {
  try {
    localStorage.setItem('hakone.' + key, value)
  } catch {}
}

// These records include offline finishes. Practice records are kept separate.
function recordKey(practice) {
  return (activeTrack.id === version ? 'hakone' : activeTrack.id) + (practice ? 'PracticeBest' : 'Best')
}
export function personalBest() {
  let score = 0,
    ms = 0
  try {
    score = Number(localStorage.getItem(recordKey(false)))
    ms = Number(localStorage.getItem(recordKey(false) + 'Time'))
  } catch {}
  $('personalBest').hidden = !ms && !score
  $('personalBest').textContent =
    'Best   ' + points(score) + ' pts' + (ms ? '   /   ' + time((ms + 0.01) / 1000) : '')
}
export function saveBest(p, practice) {
  const key = recordKey(practice)
  let previous = 0
  try {
    previous = Number(localStorage.getItem(key)) || 0
    const bestMs = Number(localStorage.getItem(key + 'Time')) || Infinity
    localStorage.setItem(key, Math.max(previous, p.points))
    localStorage.setItem(key + 'Time', Math.min(bestMs, Math.floor(p.elapsed * 1000)))
  } catch {}
  personalBest()
  return previous
}

export function leaderboard() {
  const board = $('board'),
    status = $('rankStatus'),
    submit = $('submitRun'),
    name = $('driver')
  let token = read('key'),
    tag = read('tag'),
    tab = 'drift',
    data = null,
    submitted = false,
    run = null
  let loading = false,
    notice = '',
    generation = 0
  name.value = read('name') || ''
  const offline = location.protocol === 'file:'
  const nickname = $('nickname')
  // A name remembered by the former manual posting form is just a
  // suggestion. Only saving from the menu enables automatic publishing.
  let driver = read('autoName') || ''
  const profile = $('profile')
  function label() {
    $('profileLabel').textContent = driver || 'Enter driver name'
    $('profileButton').title = driver
      ? offline
        ? 'Edit driver name'
        : 'Edit driver · Auto-post on'
      : 'Set driver name'
  }
  label()
  if (offline)
    $('profileInfo').textContent =
      'This offline edition saves your best runs locally. Open the online game to compete for global rankings.'
  $('profileButton').onclick = () => {
    nickname.value = driver || read('name') || ''
    nickname.setCustomValidity('')
    profile.showModal()
    nickname.select()
  }
  $('closeProfile').onclick = () => profile.close()
  nickname.oninput = () => nickname.setCustomValidity('')
  function chooseDriver(value) {
    driver = value
    save('autoName', driver)
    label()
    profile.close()
  }
  $('guest').onclick = () => chooseDriver('')
  $('nameForm').onsubmit = (e) => {
    e.preventDefault()
    if (!validName(nickname.value)) {
      nickname.setCustomValidity(
        'Start with a letter or number. Use up to 16 letters, numbers, spaces, periods, underscores or hyphens.',
      )
      nickname.reportValidity()
      return
    }
    chooseDriver(nickname.value.trim())
  }
  const setAction = (value) => ($('viewBoard').firstChild.textContent = value + ' ')
  function show(which) {
    tab = which
    const drift = tab === 'drift'
    $('byScore').setAttribute('aria-pressed', drift)
    $('byTime').setAttribute('aria-pressed', !drift)
    $('metric').textContent = drift ? 'Points' : 'Time'
    $('otherMetric').textContent = drift ? 'Time' : 'Points'
    $('tableWrap').scrollTop = 0
    const rows = $('rows')
    rows.replaceChildren()
    const list = data?.[tab] || []
    status.textContent =
      notice ||
      (!loading && data && !list.length
        ? 'No finishes yet. Set the first record on ' + activeTrack.name + '.'
        : '')
    let user = -1
    list.forEach((r, i) => {
      const tr = rows.insertRow()
      const mine = r.tag === tag
      if (mine) {
        tr.className = 'me'
        user = i
      }
      const values = [points(r.score), time((r.ms + 0.01) / 1000)]
      if (!drift) values.reverse()
      for (const val of [i + 1, r.name + (mine ? ' · You' : ''), ...values])
        tr.insertCell().textContent = val
    })
    $('myRank').textContent =
      user >= 0 ? 'Your rank   #' + (user + 1) : 'One best per driver · ' + list.length + ' ranked'
    $('postRun').hidden = !run || submitted || loading
    $('refreshBoard').disabled = submit.disabled = loading
  }
  async function sync(post = false) {
    if (loading || (post && (!run || submitted))) return
    if (offline) {
      notice = 'Offline edition. Open the online game to compete for global rankings.'
      show(tab)
      return
    }
    loading = true
    notice = post ? 'Verifying your drive…' : 'Fetching rankings…'
    const current = generation,
      course = activeTrack.id
    show(tab)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const options = { signal: controller.signal, cache: 'no-store' }
      if (post) {
        if (!token) token = read('key')
        if (!token) {
          token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
            b.toString(16).padStart(2, '0'),
          ).join('')
          save('key', token)
        }
        Object.assign(options, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.value.trim(),
            token,
            course,
            commands: run,
          }),
        })
      }
      const result = await fetch(
        post ? endpoint : endpoint + '?course=' + encodeURIComponent(course),
        options,
      )
      const value = await result.json()
      // Even if the player has already restarted, remember the same driver's public tag.
      if (post && result.ok) {
        tag = value.tag
        save('tag', tag)
      }
      if (current !== generation) return
      if (!result.ok) {
        notice = value.error || 'Unable to connect. Please retry.'
        return
      }
      data = value
      notice = ''
      if (post) {
        save('name', name.value.trim())
        submitted = true
        notice = 'Verified   ·   ' + points(value.score) + ' pts   /   ' + time((value.ms + 0.01) / 1000)
      }
    } catch {
      if (current === generation)
        notice = 'Could not reach the leaderboard. Check your connection and try again.'
    } finally {
      clearTimeout(timeout)
      if (current === generation) {
        loading = false
        if (post) setAction(submitted ? 'Verified · View rankings' : 'Post failed · Retry')
        show(tab)
      }
    }
  }
  $('byScore').onclick = () => show('drift')
  $('byTime').onclick = () => show('time')
  $('refreshBoard').onclick = () => sync()
  $('postRun').onsubmit = (e) => {
    e.preventDefault()
    sync(true)
  }
  $('closeBoard').onclick = () => board.close()
  return {
    get open() {
      return board.open || profile.open
    },
    reset() {
      generation++
      loading = false
      data = null
      notice = ''
      submitted = false
      run = null
    },
    finish(commands, rewound = false) {
      generation++
      loading = false
      notice = ''
      name.value = driver || read('name') || ''
      run = !rewound && location.protocol !== 'file:' ? commands : null
      if (run && driver) {
        setAction('Verifying run…')
        sync(true)
        return
      }
      if (rewound) {
        $('viewBoard').firstChild.textContent = 'View rankings · Practice run '
        return
      }
      $('viewBoard').firstChild.textContent =
        location.protocol === 'file:'
          ? 'Leaderboard · Online only '
          : commands
            ? 'Post run & view rankings '
            : 'View rankings '
      if (!commands) $('viewBoard').firstChild.textContent = 'Unranked · 10 minute limit '
    },
    display(onClose) {
      if (board.open) return
      board.onclose = () => {
        if (submitted) $('viewBoard').firstChild.textContent = 'View rankings '
        onClose()
      }
      board.showModal()
      board.scrollTop = 0
      show(tab)
      if (!submitted && !(run && notice)) sync()
    },
  }
}
