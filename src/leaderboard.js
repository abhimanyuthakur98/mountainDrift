import { outbox } from './run-sync.js'
import { $, points, time } from './hud.js'
import { activeTrack } from './drive.js'
import { boardURL as endpoint } from './garage.js'
import { fleet } from './career.js'
import { division } from './progression.js'

export function leaderboard(garage) {
  const board = $('board'),
    status = $('rankStatus'),
    submit = $('submitRun')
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
  const queue = offline ? null : outbox(garage)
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
      for (const val of [i + 1, r.name + (mine ? ' · You' : ''), ...values, r.rewinds ?? 0])
        tr.insertCell().textContent = val
    })
    $('myRank').textContent =
      user >= 0 ? 'Your rank   #' + (user + 1) : 'One best per driver · ' + list.length + ' ranked'
    $('postRun').hidden = !run || submitted || loading || saving
    submit.textContent = run?.job ? 'Retry save' : 'Publish as ' + garage.name
    $('refreshBoard').disabled = submit.disabled = loading || saving
  }
  async function sync() {
    if (loading) return
    if (offline) {
      notice = 'Offline edition. Open the online game to compete for global rankings.'
      show(tab)
      return
    }
    loading = true
    const current = generation,
      course = activeTrack.id
    notice = 'Fetching rankings…'
    show(tab)
    try {
      await queue.retry(run?.job)
      const result = await fetch(endpoint + '?course=' + encodeURIComponent(course) + '&class=' + group, {
        signal: AbortSignal.timeout(15000),
        cache: 'no-store',
      })
      const value = await result.json()
      if (current !== generation) return
      if (!result.ok) throw Error()
      data = value
      notice = ''
    } catch {
      if (current === generation)
        notice = 'Could not reach the leaderboard. Check your connection and try again.'
    } finally {
      if (current === generation) {
        loading = false
        show(tab)
      }
    }
  }

  async function save() {
    if (saving || !run?.job) return
    const current = generation,
      job = run.job
    saving = true
    $('earnings').textContent = notice = 'Verifying your drive…'
    setAction('Saving run…')
    show(tab)
    try {
      const value = await queue.send(job)
      if (current !== generation) return
      run.job = null
      submitted = value.published
      showPayout(value)
      if (submitted) {
        data = value
        notice =
          'Verified · ' +
          points(value.score) +
          ' pts / ' +
          time((value.ms + 0.01) / 1000) +
          ' · ' +
          value.rewinds +
          (value.rewinds === 1 ? ' rewind' : ' rewinds')
        setAction('Verified · View rankings')
      } else {
        notice = 'Saved privately. Publish this finish to compete as ' + garage.name + '.'
        setAction('Post run & view rankings')
        if (board.open) sync()
      }
    } catch (e) {
      if (current !== generation) return
      if (e.permanent) {
        run = null
        notice = e.message
        setAction('View rankings')
      } else {
        notice = job.stored ? 'Saved on device · Sync pending' : 'Sync failed · Retry before leaving'
        setAction('Retry save · Rankings')
      }
      $('earnings').textContent = notice
    } finally {
      if (current === generation) {
        saving = false
        show(tab)
      }
    }
  }
  function retry() {
    if (run?.job) save()
    else if (board.open) sync()
    else queue?.retry()
  }
  if (!offline) {
    queue.retry()
    window.addEventListener('online', retry)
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
  $('refreshBoard').onclick = retry
  $('postRun').onsubmit = (e) => {
    e.preventDefault()
    if (!run || submitted || saving || loading) return
    if (!run.job) run.job = queue.enqueue(run.payload, true, true)
    save()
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
    finish(commands, p, setup) {
      const current = ++generation
      loading = false
      notice = ''
      data = null
      group = division(setup.levels)
      submitted = false
      saving = false
      run = null
      if (!commands) {
        setAction('Unranked · 10 minute limit')
        return
      }
      const payload = { commands, course: activeTrack.id, ...setup }
      if (offline) {
        setAction('Leaderboard · Online only')
        garage
          .saveRun(p, payload)
          .then((value) => {
            if (current === generation) showPayout(value)
          })
          .catch(() => {
            if (current === generation) $('earnings').textContent = 'Could not save. Allow browser storage.'
          })
        return
      }
      run = { payload, job: queue.enqueue(payload, !garage.private) }
      save()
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
      if (run?.job) save()
      else if (!submitted) sync()
    },
  }
}
