import { T } from './mesh.js'
import { spawn, step, settle, at, grade, clamp, chase, length, corners } from './drive.js'
import { pipeline, skyURL } from './render.js'
import { maples, roadURL, stoneURL, cedarURL } from './materials.js'
import { buildWorld } from './world.js'
import { skyline } from './car.js'
import { $, hud, message, time, points } from './hud.js'
import { sound, effects } from './effects.js'

import { record, quantize } from './replay.js'
import { historyBuffer, hz } from './rewind.js'
import { leaderboard } from './leaderboard.js'

const rewindLimit = 3

async function boot() {
  const loader = new T.TextureLoader()
  const [sky, leafMap, roadMap, stoneMap, cedarMap] = await Promise.all([
    loader.loadAsync(skyURL),
    loader.loadAsync(maples),
    loader.loadAsync(roadURL),
    loader.loadAsync(stoneURL),
    loader.loadAsync(cedarURL),
    document.fonts.load('italic 800 18px Race'),
    document.fonts.load('700 18px Race'),
  ])
  sky.colorSpace = leafMap.colorSpace = cedarMap.colorSpace = T.SRGBColorSpace
  leafMap.anisotropy = cedarMap.anisotropy = 4
  const { scene, camera, draw, resize, reflection, local, attach } = pipeline($('game'), sky)
  const populate = buildWorld(scene, { leafMap, roadMap, stoneMap, cedarMap }, reflection, sky)
  const car = skyline(local),
    fx = effects(scene),
    audio = sound()
  scene.add(car.root)
  attach(car.root)
  const ranks = leaderboard()
  let commands = []
  const keys = new Set(),
    views = ['Chase', 'Wide', 'Bumper']
  let p = spawn(),
    mode = 'ready',
    acc = 0,
    prev = 0,
    prompts = true,
    rewindsLeft = rewindLimit,
    pausedMode,
    loss,
    phase = 0,
    rewindTime = 0,
    view = 0,
    assist = true,
    quality = 'High',
    enabled = true
  let lastHit = 0,
    shake = 0,
    banked = 0
  const rig = { dir: at(0).a, front: 0, rear: 0 }
  const history = historyBuffer()
  history.clear(p, rig)
  const hold = (...k) => (k.some((key) => keys.has(key)) ? 1 : 0)
  function controls() {
    const pad = navigator.getGamepads?.()?.[0]
    let steer = hold('ArrowRight', 'KeyD') - hold('ArrowLeft', 'KeyA')
    if (pad && Math.abs(pad.axes[0]) > 0.11) steer = pad.axes[0]
    return {
      steer,
      gas: Math.max(hold('ArrowUp', 'KeyW'), pad?.buttons[7]?.value || 0),
      brake: Math.max(hold('ArrowDown', 'KeyS'), pad?.buttons[6]?.value || 0),
      hand: !!(hold('Space') || pad?.buttons[0]?.pressed),
    }
  }
  function clear() {
    keys.clear()
    document.querySelectorAll('[data-code]').forEach((b) => b.classList.remove('active'))
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  // The allowance belongs to the attempt, even if a rewind reaches the starting line.
  function showRewinds() {
    const label = rewindsLeft === 1 ? '1 rewind left' : rewindsLeft + ' rewinds left'
    $('practice').hidden = rewindsLeft === rewindLimit
    $('practiceLeft').textContent = label
    $('rewindsLeft').textContent = label
    $('rewindBars').replaceChildren(
      ...Array.from({ length: rewindLimit }, (_, i) => {
        const bar = document.createElement('i')
        if (i < rewindsLeft) bar.className = 'full'
        return bar
      }),
    )
  }
  showRewinds()
  function promptSetting(value) {
    prompts = value
    $('rewindPref').setAttribute('aria-pressed', String(value))
    $('rewindPref').lastChild.textContent = value ? 'On' : 'Off'
  }
  try {
    promptSetting(localStorage.getItem('hakone.rewind') !== 'off')
  } catch {}
  $('rewindPref').onclick = () => {
    promptSetting(!prompts)
    try {
      localStorage.setItem('hakone.rewind', prompts ? 'on' : 'off')
    } catch {}
  }
  function showBreak() {
    mode = 'choice'
    acc = 0
    // A held throttle can carry through the decision. Drop the steering
    // and handbrake input that caused the crash.
    const heldGas = ['KeyW', 'ArrowUp'].filter((key) => keys.has(key))
    clear()
    for (const key of heldGas) keys.add(key)
    audio.intermission(true)
    $('lostPoints').textContent = points(loss.lost)
    $('lostTime').textContent = loss.duration < 0.05 ? '<0.1 s' : loss.duration.toFixed(1) + ' s'
    $('lostCombo').textContent = '×' + loss.combo
    const corner = corners.filter((c) => c.start <= p.s).length
    $('sectionName').textContent = corner
      ? 'Bend ' + String(corner).padStart(2, '0') + ' / ' + corners.length
      : 'Start'
    $('rewindLabel').textContent =
      loss.seconds >= 5
        ? 'Rewind 5 s'
        : loss.atStart
          ? 'Rewind to start'
          : 'Rewind ' + loss.seconds.toFixed(1) + ' s'
    $('cost').textContent =
      rewindsLeft < rewindLimit
        ? 'This run stays unranked.'
        : 'Rewinding switches this run to unranked practice.'
    if (loss.restored) $('cost').textContent += ' Restores ' + points(loss.restored) + ' active points.'
    $('broken').showModal()
  }
  function chooseRewind(accept) {
    if (mode !== 'choice') return
    $('broken').close()
    message('', 0)
    if (enabled) audio.start()
    if (!accept || !rewindsLeft) {
      audio.intermission(false)
      mode = 'run'
      return
    }
    rewindsLeft--
    showRewinds()
    // Discard the ranked replay when the player takes a rewind.
    commands = []
    mode = 'rewind'
    acc = phase = shake = 0
    const duration = history.begin()
    rewindTime = reducedMotion.matches ? 0.12 : clamp(duration * 0.38, 0.65, 2.1)
    audio.reset(true)
    audio.intermission(true)
    if (enabled) audio.cue('rewind', rewindTime)
    $('transport').hidden = false
    $('scrub').hidden = false
    $('countdown').hidden = true
  }
  $('rewind').onclick = () => chooseRewind(true)
  $('continueRun').onclick = () => chooseRewind(false)
  $('broken').oncancel = (e) => {
    e.preventDefault()
    chooseRewind(false)
  }
  function backtrack(dt) {
    phase += dt
    const f = clamp(phase / rewindTime)
    const travelled = history.seek(f * f * (3 - 2 * f), p, rig)
    $('backTime').textContent = '−' + Math.min(travelled, loss.seconds).toFixed(2) + ' s'
    $('scrub').querySelector('i').style.width = f * 100 + '%'
    populate(p.s)
    pose(0)
    fx.update(p, 0, true)
    draw(p)
    hud(p)
    if (f === 1) {
      banked = p.points
      lastHit = p.hit
      mode = 'countdown'
      phase = 0
      $('scrub').hidden = true
      $('countdown').hidden = false
      $('count').textContent = ''
      countdown(0)
    }
  }
  function countdown(dt) {
    phase += dt
    const count = 3 - Math.floor(phase / 0.7)
    if (count <= 0) {
      $('transport').hidden = true
      mode = p.elapsed ? 'run' : 'ready'
      audio.intermission(false)
      if (enabled) audio.cue('go')
      message(p.bank ? '+' + points(p.bank) + ' restored   ×' + p.combo : 'Go!', 0.85)
    } else if ($('count').textContent !== String(count)) {
      $('count').textContent = count
      if (enabled) audio.cue('tick')
    }
  }
  // On a short screen keep the mixer reachable without scrolling past the driving controls.
  const compact = matchMedia('(max-height: 660px)')
  function showPage(page) {
    audio.stopPreview()
    $('audioPage').hidden = !compact.matches
    $('setup').hidden = page === 'keys'
    $('keys').hidden = page !== 'keys'
    $('settings').hidden = $('picture').hidden = page === 'audio'
    $('mixer').hidden = compact.matches && page !== 'audio'
    for (const button of $('pages').children) {
      button.setAttribute('aria-pressed', String(button.id === page + 'Page'))
    }
    $('options').scrollTop = 0
  }
  for (const page of ['setup', 'audio', 'keys']) $(page + 'Page').onclick = () => showPage(page)
  compact.addEventListener('change', () => showPage($('keys').hidden ? 'setup' : 'keys'))
  function hideMenu() {
    audio.stopPreview()
    $('menu').hidden = true
    $('hud').inert = false
  }
  function pause() {
    if (['finish', 'choice', 'impact'].includes(mode)) return
    if (mode === 'pause') {
      mode = pausedMode
      if (mode === 'countdown' || mode === 'rewind') $('transport').hidden = false
      hideMenu()
      prev = performance.now()
      if (enabled) audio.start()
    } else {
      clear()
      pausedMode = mode
      mode = 'pause'
      $('transport').hidden = true
      $('menu').hidden = false
      $('resume').hidden = false
      $('menuTitle').textContent = 'Settings'
      document.querySelector('.preferences').classList.remove('done')
      $('viewBoard').firstChild.textContent = 'Global leaderboard '
      $('hud').inert = true
      showPage('setup')
      $('menuTitle').focus({ preventScroll: true })
      $('results').textContent = ''
      audio.stop()
    }
  }
  function finish() {
    p.s = length
    settle(p)
    mode = 'finish'
    clear()
    audio.finish(p)
    document.querySelector('.preferences').classList.add('done')
    const assisted = rewindsLeft < rewindLimit
    ranks.finish(!assisted && p.elapsed <= 600 ? commands : null, assisted)
    const bestKey = assisted ? 'hakonePracticeBest' : 'hakoneBest'
    let best = 0
    try {
      best = Number(localStorage.getItem(bestKey)) || 0
      localStorage.setItem(bestKey, Math.max(best, p.points))
    } catch {}
    $('menu').hidden = false
    $('hud').inert = true
    $('resume').hidden = true
    $('menuTitle').textContent = assisted ? 'Practice complete' : 'Run complete'
    $('menuTitle').focus({ preventScroll: true })
    $('results').textContent =
      points(p.points) +
      ' PTS   /   ' +
      (p.points > best ? 'NEW BEST' : 'BEST ' + points(best)) +
      '   /   ' +
      time(p.elapsed) +
      '\n' +
      p.driftTime.toFixed(1) +
      ' s sliding    ×' +
      p.bestCombo +
      ' top multiplier    ' +
      p.contacts +
      ' rail contacts' +
      '\n' +
      p.bestStreak.toFixed(1) +
      ' s best streak  ·  ' +
      p.perfects +
      ' perfect switches  ·  ' +
      p.nearMisses +
      ' near misses' +
      (assisted ? '\nUnranked · Rewind used' : '')
  }
  function restart() {
    audio.reset(false)
    p = spawn()
    clear()
    commands = []
    rewindsLeft = rewindLimit
    showRewinds()
    $('transport').hidden = true
    ranks.reset()
    message('', 0)
    banked = p.points
    rig.dir = at(p.s).a
    rig.front = rig.rear = 0
    history.clear(p, rig)
    shake = 0
    acc = 0
    lastHit = 0
    fx.clear()
    mode = 'ready'
    hideMenu()
  }
  function mute() {
    enabled = !enabled
    $('audio').classList.toggle('muted', !enabled)
    $('audio').setAttribute('aria-label', enabled ? 'Mute sound' : 'Unmute sound')
    audio.mute(!enabled)
    if (enabled && mode === 'run') audio.start()
  }
  function cycle() {
    view = (view + 1) % views.length
    $('camera').lastChild.textContent = views[view]
    if (mode === 'pause' || mode === 'finish') {
      pose(0)
      draw(p)
    }
  }
  function openBoard() {
    if (['impact', 'choice', 'rewind', 'countdown'].includes(mode)) return
    const returnToDrive = mode === 'ready' || mode === 'run'
    audio.stopPreview()
    if (returnToDrive) pause()
    ranks.display(() => {
      if (returnToDrive && !document.hidden) pause()
    })
  }
  $('viewBoard').onclick = $('ranks').onclick = openBoard
  $('menu').onclick = (e) => {
    if (e.target === $('menu')) pause()
  }
  $('dismiss').onclick = pause
  $('pause').onclick = pause
  $('audio').onclick = mute
  $('resume').onclick = pause
  $('restart').onclick = restart
  $('assist').onclick = () => {
    assist = !assist
    $('assist').setAttribute('aria-pressed', String(assist))
    $('assist').lastChild.textContent = assist ? 'On' : 'Off'
  }
  $('quality').onclick = (e) => {
    quality = e.target.tagName === 'SPAN' ? e.target.textContent : quality === 'High' ? 'Lite' : 'High'
    $('quality').dataset.level = quality
    $('qualityNote').textContent =
      quality === 'High' ? 'Fine detail, shadows and reflections' : 'Simpler lighting for smoother driving'
    resize(quality)
    draw(p)
  }
  $('camera').onclick = cycle
  window.addEventListener('resize', () => {
    resize()
    if (['pause', 'finish', 'choice', 'countdown'].includes(mode)) {
      pose(0)
      draw(p)
      hud(p)
    }
  })
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || ranks.open) return
    if (mode === 'choice') {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.add(e.code)
      if (e.code === 'Space') e.preventDefault()
      if (e.code === 'KeyR' && !e.repeat) chooseRewind(true)
      return
    }
    if (mode === 'impact') return
    if (e.code === 'KeyL' && !e.repeat) {
      openBoard()
      return
    }
    if (
      (mode === 'pause' || mode === 'finish') &&
      ['INPUT', 'BUTTON'].includes(e.target.tagName) &&
      !['Escape', 'KeyP', 'KeyM', 'KeyC'].includes(e.code)
    )
      return
    if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape' || e.code === 'KeyP') pause()
    if (e.code === 'KeyM') mute()
    if (e.code === 'KeyC') cycle()
    if (mode === 'pause' || mode === 'finish') return
    keys.add(e.code)
    if (enabled) audio.start()
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    clear()
    if (['run', 'rewind', 'countdown'].includes(mode)) pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.stopPreview()
    if (document.hidden && ['run', 'rewind', 'countdown'].includes(mode)) pause()
  })
  document.querySelectorAll('[data-code]').forEach((b) => {
    b.onpointerdown = (e) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      keys.add(b.dataset.code)
      b.classList.add('active')
      if (enabled) audio.start()
    }
    b.onlostpointercapture =
      b.onpointercancel =
      b.onpointerup =
        () => {
          keys.delete(b.dataset.code)
          b.classList.remove('active')
        }
  })
  const vec = new T.Vector3()
  function pose(dt) {
    const az = at(p.s, p.offset),
      yaw = az.a + p.dir + p.slide
    car.root.position.set(az.x, az.y + 0.013, az.z)
    car.root.rotation.order = 'YXZ'
    car.root.rotation.set(
      -Math.atan(grade(p.s)) * Math.cos(yaw - az.a),
      -yaw,
      Math.atan(grade(p.s)) * Math.sin(yaw - az.a),
    )
    car.root.visible = view !== 2
    car.update(p, rig)
    const speed = p.speed / 42
    const a = rig.dir,
      wide = view === 1,
      hood = view === 2
    const back = hood ? -0.83 : wide ? 8.38 : 6.34 + speed * 0.72
    const up = hood ? 1.34 : wide ? 4.26 : 2.2 + speed * 0.68
    const side = hood ? 0 : 1.17 * (1 - clamp(p.speed / 16))
    shake = chase(shake, 0, 9, dt)
    camera.position.set(
      az.x - Math.sin(a) * back + Math.cos(a) * side,
      az.y + up + shake * (Math.random() - 0.5) * 0.36 + p.skid * Math.sin(p.elapsed * 61) * 0.013,
      az.z + Math.cos(a) * back + Math.sin(a) * side,
    )
    // Keep the camera inside the rails when the tail approaches a barrier.
    const trailing = at(p.s - back),
      lateral =
        (camera.position.x - trailing.x) * Math.cos(trailing.a) +
        (camera.position.z - trailing.z) * Math.sin(trailing.a)
    const move = clamp(lateral, -4.26, 4.26) - lateral
    if (!hood) {
      camera.position.x += Math.cos(trailing.a) * move
      camera.position.z += Math.sin(trailing.a) * move
    }
    const look = at(p.s + 9)
    const tilt = hood ? 0.132 : wide ? 0.273 : 0.126 + speed * 0.07 + (grade(p.s) - 0.095) * 0.72
    const aim = a - side / back + (look.a - az.a) * 0.19 - (hood ? 0 : Math.atan(move / back) * 0.83)
    camera.lookAt(
      vec.set(
        camera.position.x + Math.sin(aim),
        camera.position.y - tilt,
        camera.position.z - Math.cos(aim),
      ),
    )
    camera.rotateZ(-p.roll * 0.32 + shake * (Math.random() - 0.5) * 0.053)
    const surge = reducedMotion.matches ? 0 : clamp((p.speed - 16) / 22) * clamp(p.accel / 7) * 1.7
    camera.fov = (wide ? 58 : 53) + speed * 10 + surge + Math.max(0, 1 - camera.aspect) * 27
    camera.updateProjectionMatrix()
  }
  function advance(input) {
    if (rewindsLeft === rewindLimit && p.elapsed <= 600) record(commands, input, assist)
    step(p, input, 1 / hz, assist)
    const turn = at(p.s).a + p.dir * 0.82 + p.slide * 0.175
    rig.dir = chase(rig.dir, turn, 7.1, 1 / hz)
    rig.front -= (p.speed * 2.92) / hz
    rig.rear -= (p.speed * 2.92 * (1 + p.wheelSlip)) / hz
    if (rewindsLeft > 0) return history.record(p, rig)
  }
  function loop(now) {
    if (mode === 'ready' && prev && now - prev < 33) {
      requestAnimationFrame(loop)
      return
    }
    const dt = prev ? Math.min(0.1, Math.max((now - prev) / 1000, 0)) : 0
    prev = now
    requestAnimationFrame(loop)
    if (mode === 'pause' || mode === 'finish') return
    if (mode === 'choice') {
      const pad = navigator.getGamepads?.()?.[0]
      if (pad?.buttons[2]?.pressed) chooseRewind(true)
      else if (pad?.buttons[1]?.pressed) chooseRewind(false)
      return
    }
    if (mode === 'rewind') return backtrack(dt)
    if (mode === 'countdown') return countdown(dt)
    const input = quantize(controls())
    if (mode === 'ready' && input.gas > 0.02) {
      mode = 'run'
      if (enabled) audio.start()
    }
    const oldBonus = p.bonusUntil
    const slow = mode === 'impact'
    const delta = slow ? dt * 0.22 : dt
    if (mode === 'run' || slow) {
      if (slow) phase += dt
      acc += delta
      while (acc >= 1 / hz) {
        const broken = advance(input)
        acc -= 1 / hz
        if (p.s >= length) {
          finish()
          break
        }
        if (prompts && broken && !slow) {
          mode = 'impact'
          phase = acc = 0
          loss = broken
          break
        }
      }
      if (p.hit > lastHit + 0.03) {
        shake = p.hit
        message('Guardrail contact', 0.88)
        audio.hit(p.hit)
      }
      lastHit = p.hit
      if (p.points > banked) {
        message('+' + points(p.points - banked) + '   banked')
        banked = p.points
      }
    }
    populate(p.s)
    pose(delta)
    if (enabled && p.bonusUntil > oldBonus) audio.cue('bonus', 0.15)
    fx.update(p, delta)
    audio.update(p, enabled && (mode === 'run' || mode === 'impact'))
    if (mode === 'impact') {
      audio.intermission(true)
      if (phase >= 0.5 || reducedMotion.matches) showBreak()
    }
    draw(p)
    hud(p)
    $('loader').hidden = true
  }
  requestAnimationFrame(loop)
}
boot().catch((e) => {
  console.error(e)
  $('loader').querySelector('span').textContent = 'Requires WebGL 2 · ' + e.message
})
