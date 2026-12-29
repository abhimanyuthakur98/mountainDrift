import { T } from './mesh.js'
import {
  spawn,
  step,
  settle,
  at,
  grade,
  clamp,
  chase,
  length,
  corners,
  activeTrack,
  selectTrack,
  trackFor,
  tracks,
} from './drive.js'
import harunaURL from '../assets/packed/haruna.webp'
import undergrowthURL from '../assets/packed/understory.webp'
import broadURL from '../assets/packed/broadleaf.webp'
import canopyURL from '../assets/packed/canopy.webp'
import { pipeline, skyURL } from './render.js'
import { maples, roadURL, stoneURL, cedarURL } from './materials.js'
import { buildWorld } from './world.js'
import { overlook, approach } from './camera.js'
import { makeCar, garage, loadPanels } from './car.js'
import { $, hud, message, time, points } from './hud.js'
import { sound, effects } from './effects.js'

import { record, quantize } from './replay.js'
import { historyBuffer, hz } from './rewind.js'
import { leaderboard } from './leaderboard.js'
import { openGarage } from './garage.js'
import { handling } from './progression.js'

const rewindLimit = 3

async function boot() {
  let selected = 'r34',
    preferred
  try {
    const choice = localStorage.getItem('hakone.course')
    if (trackFor(choice)) selectTrack(choice)
    preferred = localStorage.getItem('hakone.car')
    if (preferred === 'fd') selected = preferred
  } catch {}
  const loader = new T.TextureLoader()
  const [sky, leafMap, roadMap, stoneMap, cedarMap, panels, haruna, understory, canopy, broad] =
    await Promise.all([
      loader.loadAsync(skyURL),
      loader.loadAsync(maples),
      loader.loadAsync(roadURL),
      loader.loadAsync(stoneURL),
      loader.loadAsync(cedarURL),
      loadPanels(selected),
      loader.loadAsync(harunaURL),
      loader.loadAsync(undergrowthURL),
      loader.loadAsync(canopyURL),
      loader.loadAsync(broadURL),
      document.fonts.load('italic 800 18px Race'),
      document.fonts.load('700 18px Race'),
    ])
  broad.colorSpace =
    haruna.colorSpace =
    understory.colorSpace =
    canopy.colorSpace =
    sky.colorSpace =
    leafMap.colorSpace =
    cedarMap.colorSpace =
      T.SRGBColorSpace
  leafMap.anisotropy =
    cedarMap.anisotropy =
    understory.anisotropy =
    canopy.anisotropy =
    broad.anisotropy =
      4
  canopy.wrapS = T.MirroredRepeatWrapping
  const {
    scene,
    camera,
    draw: renderFrame,
    resize,
    reflection,
    local,
    attach,
    atmosphere,
  } = pipeline($('game'), sky)
  const { populate, lot, course, changeCourse } = buildWorld(
    scene,
    { leafMap, roadMap, stoneMap, cedarMap, haruna, understory, canopy, broad },
    reflection,
    sky,
  )
  const particles = new T.Group()

  const cars = new Map()
  let car = makeCar(local, selected, panels)
  cars.set(selected, car)
  const fx = effects(particles),
    audio = sound()
  scene.add(car.root, car.lamps, particles)
  attach(car.root)
  let ranks, setup, build
  const driver = await openGarage(
    () => selected,
    swapCar,
    (index) => car.repaint(index),
    restoreCar,
  )
  ranks = leaderboard(driver)
  let commands = []
  const keys = new Set(),
    views = ['Chase', 'Wide', 'Bumper']
  let p = spawn(),
    mode = 'home',
    skyMode = 'golden',
    lights = true,
    idle = 0,
    introTime = 0,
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
    $('home').inert = false
  }
  function pause() {
    if (['finish', 'choice', 'impact', 'intro'].includes(mode)) return
    if (mode === 'pause') {
      mode = pausedMode
      if (mode === 'countdown' || mode === 'rewind') $('transport').hidden = false
      hideMenu()
      prev = performance.now()
      if (enabled && mode !== 'home') audio.start()
    } else {
      clear()
      pausedMode = mode
      mode = 'pause'
      $('transport').hidden = true
      $('menu').hidden = false
      $('resume').hidden = false
      $('resume').querySelector('span').textContent = pausedMode === 'home' ? 'Back' : 'Resume'
      $('restart').hidden = $('toHome').hidden = pausedMode === 'home'
      $('home').inert = true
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
    const best = driver.best(assisted)
    ranks.finish(!assisted && p.elapsed <= 600 ? commands : null, p, build, assisted)
    $('menu').hidden = false
    $('hud').inert = true
    $('resume').hidden = true
    $('restart').hidden = $('toHome').hidden = false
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
  function stage(parked) {
    lot.visible = parked
    course.visible = particles.visible = !parked
    $('home').hidden = !parked
    $('hud').hidden = parked
    $('intro').hidden = true
    atmosphere(skyMode, parked)
  }
  function weatherChoice(choice) {
    const buttons = [...$('weather').children]
    if (!buttons.some((b) => b.dataset.sky === choice)) return
    skyMode = choice
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.sky === skyMode))
    atmosphere(skyMode, true)
    try {
      localStorage.setItem('hakone.sky', skyMode)
    } catch {}
  }
  for (const b of $('weather').children)
    b.onclick = () => {
      weatherChoice(b.dataset.sky)
      b.blur()
    }
  try {
    weatherChoice(localStorage.getItem('hakone.sky'))
  } catch {}
  function carLabel() {
    const spec = garage[selected]
    $('model').textContent = spec.name
    $('badge').textContent = spec.badge
    $('changeCar').setAttribute('aria-label', spec.name + ' ' + spec.badge + ' · Change car')
  }
  carLabel()
  let swapping = false
  $('changeCar').onclick = () => swapCar()
  function mount(next) {
    if (car === cars.get(next)) return
    scene.remove(car.root, car.lamps)
    car = cars.get(next)
    scene.add(car.root, car.lamps)
    attach(car.root)
    atmosphere(skyMode, true)
  }
  function restoreCar() {
    mount(selected)
  }
  async function swapCar(requested, preview = false) {
    if (swapping || mode !== 'home') return false
    const list = driver.available()
    const next = requested || list[(list.indexOf(selected) + 1) % list.length]
    if (!preview && !list.includes(next)) return false
    swapping = $('changeCar').disabled = $('startRun').disabled = true
    $('model').textContent = 'Loading…'
    try {
      if (!cars.has(next)) cars.set(next, makeCar(local, next, await loadPanels(next)))
      if (preview && (!$('tuning').open || $('carsPage').hidden)) return false
      mount(next)
      if (preview) return true
      selected = next
      driver.draw()
      ranks.reset()
      try {
        localStorage.setItem('hakone.car', selected)
      } catch {}
      return true
    } catch {
      return false
    } finally {
      carLabel()
      swapping = $('changeCar').disabled = $('startRun').disabled = false
    }
  }
  if (preferred && preferred !== selected && driver.available().includes(preferred))
    await swapCar(preferred)
  const routes = Object.keys(tracks)
  const nextRoute = () => routes[(routes.indexOf(activeTrack.id) + 1) % routes.length]
  function routeLabel() {
    $('routeIndex').textContent = '0' + (routes.indexOf(activeTrack.id) + 1) + ' / 0' + routes.length
    $('brand').title = 'Next map · ' + tracks[nextRoute()].name
    for (const el of document.querySelectorAll('[data-course]')) el.textContent = activeTrack.name
    for (const el of document.querySelectorAll('[data-jp]')) el.textContent = activeTrack.jp
    $('brand').setAttribute('aria-label', activeTrack.name + ' · Change map')
    $('routeLength').textContent = (length / 1000).toFixed(2) + ' km'
    $('bendCount').textContent = corners.length + ' bends'
    $('descent').textContent = Math.round(-at(length).y) + ' m descent'
    driver.best()
  }
  routeLabel()
  $('brand').onclick = () => {
    selectTrack(nextRoute())
    changeCourse()
    routeLabel()
    restart(true)
    try {
      localStorage.setItem('hakone.course', activeTrack.id)
    } catch {}
  }
  stage(true)
  function ready() {
    mode = 'ready'
    $('hud').hidden = false
    $('intro').hidden = true
    clear()
  }
  function restart(parked = false) {
    if ((swapping || driver.busy) && !parked) return
    build = driver.setup()
    setup = handling(build.car, build.levels)
    $('earnings').textContent = ''
    $('results').textContent = ''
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
    hideMenu()
    if (camera.view?.enabled) camera.clearViewOffset()
    stage(parked)
    if (parked) {
      mode = 'home'
      audio.stop()
      return
    }
    introTime = 0
    if (reducedMotion.matches) ready()
    else {
      mode = 'intro'
      $('intro').style.opacity = 1
      $('intro').hidden = false
      $('hud').hidden = true
    }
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
    if (mode === 'pause' || mode === 'finish') redraw()
  }
  function toggleLights() {
    lights = !lights
    $('lights').setAttribute('aria-pressed', String(lights))
    $('lights').lastChild.textContent = lights ? 'On' : 'Off'
    if (mode === 'pause') redraw()
  }
  function openBoard() {
    if (['impact', 'choice', 'rewind', 'countdown', 'intro'].includes(mode)) return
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
  $('startRun').onclick = $('restart').onclick = () => restart()
  $('skip').onclick = ready
  $('toHome').onclick = () => restart(true)
  $('homeSettings').onclick = pause
  $('homeRanks').onclick = openBoard
  $('lights').onclick = toggleLights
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
    redraw()
  }
  $('camera').onclick = cycle
  window.addEventListener('resize', () => {
    resize()
    if (['pause', 'finish', 'choice', 'countdown'].includes(mode)) {
      redraw()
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
    if (mode === 'intro') {
      if (e.repeat) return
      const drive = e.code === 'KeyW' || e.code === 'ArrowUp'
      if (!drive && !['Enter', 'Space', 'Escape'].includes(e.code)) return
      e.preventDefault()
      ready()
      if (!drive) return
    }
    if (mode === 'home') {
      if (swapping || e.repeat || (['Enter', 'Space'].includes(e.code) && e.target.tagName === 'BUTTON'))
        return
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault()
        restart()
        if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          keys.add(e.code)
          if (enabled) audio.start()
        }
        return
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const buttons = [...$('weather').children]
        const i = buttons.findIndex((b) => b.dataset.sky === skyMode)
        weatherChoice(buttons[(i + (e.code === 'ArrowRight' ? 1 : 2)) % 3].dataset.sky)
      }
    }
    if (e.code === 'KeyH' && !e.repeat && mode !== 'finish') {
      toggleLights()
      return
    }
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
    if (mode === 'pause' || mode === 'finish' || mode === 'home') return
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
  function pose(dt, perspective = view) {
    const az = at(p.s, p.offset),
      yaw = az.a + p.dir + p.slide
    car.root.position.set(az.x, az.y + 0.013, az.z)
    car.root.rotation.order = 'YXZ'
    car.root.rotation.set(
      -Math.atan(grade(p.s)) * Math.cos(yaw - az.a),
      -yaw,
      Math.atan(grade(p.s)) * Math.sin(yaw - az.a),
    )
    car.root.visible = perspective !== 2
    car.update(p, rig, lights)
    const speed = p.speed / 42
    const a = rig.dir,
      wide = perspective === 1,
      hood = perspective === 2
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
  // Only advance the idle offset outside the timed run. Rain follows the
  // same clock as the car when driving, paused or winding backwards.
  function draw(driver) {
    renderFrame(driver, idle + driver.elapsed)
  }
  function redraw() {
    if (lot.visible) {
      overlook(camera, car, reducedMotion.matches ? 0 : idle, $('tuning').open)
      car.update(p, rig, lights)
      draw(p)
    } else {
      pose(0)
      draw(p)
      hud(p)
    }
  }
  function advance(input) {
    if (rewindsLeft === rewindLimit && p.elapsed <= 600) record(commands, input, assist)
    step(p, input, 1 / hz, assist, activeTrack, setup)
    const turn = at(p.s).a + p.dir * 0.82 + p.slide * 0.175
    rig.dir = chase(rig.dir, turn, 7.1, 1 / hz)
    rig.front -= (p.speed * 2.92) / hz
    rig.rear -= (p.speed * 2.92 * (1 + p.wheelSlip)) / hz
    if (rewindsLeft > 0) return history.record(p, rig)
  }
  function loop(now) {
    if ((mode === 'ready' || mode === 'home') && prev && now - prev < 33) {
      requestAnimationFrame(loop)
      return
    }
    const dt = prev ? Math.min(0.1, Math.max((now - prev) / 1000, 0)) : 0
    prev = now
    requestAnimationFrame(loop)
    if (mode === 'pause' || mode === 'finish') return
    if (mode === 'home') {
      if (document.hidden) return
      idle += dt
      redraw()
      $('loader').hidden = true
      if (!ranks.open && navigator.getGamepads?.()?.[0]?.buttons[9]?.pressed) restart()
      return
    }
    if (mode === 'intro') {
      if (document.hidden) return
      introTime += dt
      const duration = 3.7
      if (introTime < duration && !(introTime > 0.22 && controls().gas > 0.1)) {
        populate(0)
        // End the exterior sweep behind the car, then cut to the bumper
        // if selected, avoiding a camera path through the passenger cabin.
        pose(0, view === 2 ? 0 : view)
        approach(camera, car, introTime / duration)
        $('intro').style.opacity = clamp((duration - introTime) / 0.47)
        fx.update(p, dt)
        idle += dt
        draw(p)
        return
      }
      const throttle = ['KeyW', 'ArrowUp'].filter((key) => keys.has(key))
      ready()
      for (const key of throttle) keys.add(key)
    }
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
    if (mode === 'ready') idle += dt
    draw(p)
    hud(p)
    $('loader').hidden = true
  }
  // Warm the road, foliage, shadow and reflection passes behind the loading
  // screen. First-use shader compilation must not stall the timed descent.
  $('loader').querySelector('span').textContent = 'Preparing the pass'
  stage(false)
  populate(0)
  pose(0, 0)
  draw(p)
  stage(true)
  redraw()
  requestAnimationFrame(loop)
}
boot().catch((e) => {
  console.error(e)
  $('loader').querySelector('span').textContent = 'Unable to load · ' + e.message
})
