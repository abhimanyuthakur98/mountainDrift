import { $, points, time } from './hud.js'
import { version } from './replay.js'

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
      (!loading && data && !list.length ? 'No finishes yet. Set the first record on Hakone Pass.' : '')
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
    $('postRun').hidden = !run || submitted
    $('refreshBoard').disabled = submit.disabled = loading
  }
  async function sync(post = false) {
    if (loading || (post && (!run || submitted))) return
    if (location.protocol === 'file:') {
      notice = 'Offline edition. Open the online game to compete for global rankings.'
      show(tab)
      return
    }
    loading = true
    notice = post ? 'Verifying your drive…' : 'Fetching rankings…'
    const current = generation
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
            course: version,
            commands: run,
          }),
        })
      }
      const result = await fetch(endpoint, options)
      const value = await result.json()
      if (!result.ok) {
        notice = value.error || 'Unable to connect. Please retry.'
        return
      }
      data = value
      notice = ''
      if (post) {
        tag = value.tag
        save('tag', tag)
        save('name', name.value.trim())
        if (current === generation) {
          submitted = true
          notice = 'Verified   ·   ' + points(value.score) + ' pts   /   ' + time((value.ms + 0.01) / 1000)
        }
      }
    } catch {
      notice = 'Could not reach the leaderboard. Check your connection and try again.'
    } finally {
      clearTimeout(timeout)
      loading = false
      show(tab)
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
      return board.open
    },
    reset() {
      generation++
      submitted = false
      run = null
    },
    finish(commands, rewound = false) {
      run = !rewound && location.protocol !== 'file:' ? commands : null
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
      sync()
    },
  }
}
