import { $, points, time } from './hud.js'
import { activeTrack } from './drive.js'
import { boardURL as endpoint } from './garage.js'
import { fleet } from './career.js'
import { division } from './progression.js'

export function leaderboard(garage) {
  const board = $('board'),
    status = $('rankStatus'),
    submit = $('submitRun'),
    name = $('driver')
  let tab = 'drift',
    data = null,
    submitted = false,
    run = null,
    loading = false,
    notice = '',
    generation = 0
  let group = garage.group(),
    saving = false
  const offline = location.protocol === 'file:'
  const setAction = (value) => ($('viewBoard').firstChild.textContent = value + ' ')
  function show(which) {
    $('rankClass').textContent = group
    $('rankClass').disabled = loading || !!run
    $('rankClass').title = run ? 'Current run class' : 'Switch stock and tuned rankings'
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
      const mine = r.tag === garage.tag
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
    $('postRun').hidden = !run || submitted || loading || saving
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
    let valueEarned = false
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const options = { signal: controller.signal, cache: 'no-store' }
      if (post) {
        Object.assign(options, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.value.trim(),
            ...run,
          }),
        })
      }
      const result = await fetch(
        post ? endpoint : endpoint + '?course=' + encodeURIComponent(course) + '&class=' + group,
        options,
      )
      const value = await result.json()
      if (post && result.ok) garage.applyResult(value)
      if (current !== generation) return
      if (!result.ok) {
        notice = value.error || 'Unable to connect. Please retry.'
        return
      }
      data = value
      notice = ''
      if (post) {
        if (value.earned) {
          valueEarned = true
          showPayout(value)
        }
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
        if (post) {
          if (!submitted) $('earnings').textContent = 'Sync incomplete. Retry in rankings.'
          else if (!valueEarned && !$('earnings').textContent.includes('Garage saved'))
            $('earnings').textContent = 'Garage synced'
          setAction(submitted ? 'Verified · View rankings' : 'Post failed · Retry')
        }
        show(tab)
      }
    }
  }
  function showPayout({ earned, career }) {
    $('earnings').textContent = earned
      ? '+' + points(earned) + ' CR · Garage saved'
      : 'Garage synced · Replay already saved'
    if (!career) return
    $('earnings').textContent += ' · +' + career.xp + ' XP'
    const details = []
    if (career.leveled) details.push('Level ' + career.level + ' reached')
    if (career.unlocks.length)
      details.push(
        career.unlocks.map((id) => fleet[id].name + ' ' + fleet[id].badge).join(' & ') + ' unlocked',
      )
    if (career.completed.length)
      details.push('Daily ×' + career.completed.length + ' · ' + career.bonus + ' bonus CR included')
    if (details.length) {
      const note = document.createElement('small')
      note.textContent = details.join('   /   ')
      $('earnings').append(note)
    }
  }
  $('rankClass').onclick = () => {
    group = group === 'stock' ? 'tuned' : 'stock'
    data = null
    sync()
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
      return board.open || garage.open
    },
    reset() {
      generation++
      group = garage.group()
      saving = false
      loading = false
      data = null
      notice = ''
      submitted = false
      run = null
    },
    finish(commands, p, setup, rewound = false) {
      const current = ++generation
      loading = false
      notice = ''
      data = null
      group = division(setup.levels)
      name.value = garage.name
      const payload = commands ? { commands, course: activeTrack.id, ...setup, ...garage.identity() } : null
      run = offline ? null : payload
      if (rewound || !payload) {
        if (rewound) garage.saveRun(p, null, true)
        setAction(rewound ? 'View rankings · Practice run' : 'Unranked · 10 minute limit')
        return
      }
      $('earnings').textContent = 'Saving run…'
      if (run && garage.name) {
        setAction('Verifying run…')
        sync(true)
        return
      }
      setAction(offline ? 'Leaderboard · Online only' : 'Post run & view rankings')
      async function savePrivate() {
        saving = true
        $('earnings').textContent = 'Saving run…'
        try {
          const earned = await garage.saveRun(p, payload, false)
          if (generation === current) showPayout(earned)
        } catch {
          if (generation === current) {
            const retry = document.createElement('button')
            retry.textContent = 'Save failed · Retry'
            retry.onclick = savePrivate
            $('earnings').replaceChildren(retry)
          }
        } finally {
          if (generation === current) {
            saving = false
            show(tab)
          }
        }
      }
      savePrivate()
    },
    display(onClose) {
      if (!run) group = garage.group()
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
