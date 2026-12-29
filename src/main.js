import { T } from './mesh.js'
import { spawn, step, settle, at, grade, clamp, chase, length } from './drive.js'
import { pipeline, skyURL } from './render.js'
import { maples, roadURL, stoneURL, cedarURL } from './materials.js'
import { buildWorld } from './world.js'
import { skyline } from './car.js'
import { $, hud, message, time, points } from './hud.js'
import { sound, effects } from './effects.js'

import { record, quantize, recover as recoverDriver } from './replay.js'
import { leaderboard } from './leaderboard.js'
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
    camDir = 0,
    view = 0,
    assist = true,
    quality = 'High',
    enabled = true
  let lastHit = 0,
    shake = 0,
    banked = 0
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
    if (mode === 'finish') return
    if (mode === 'pause') {
      mode = p.elapsed ? 'run' : 'ready'
      hideMenu()
      prev = performance.now()
      if (enabled) audio.start()
    } else {
      clear()
      mode = 'pause'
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
    ranks.finish(p.elapsed <= 600 ? commands : null)
    let best = 0
    try {
      best = Number(localStorage.getItem('hakoneBest')) || 0
      localStorage.setItem('hakoneBest', Math.max(best, p.points))
    } catch {}
    $('menu').hidden = false
    $('hud').inert = true
    $('resume').hidden = true
    $('menuTitle').textContent = 'Run complete'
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
      ' rail contacts'
  }
  function reset(recover) {
    if (recover && mode !== 'run') return
    const old = p
    audio.reset(recover)
    p = recover ? recoverDriver(old) : spawn()
    if (recover) {
      if (p.elapsed <= 600) commands.push([0])
      message('Recovered  +2 s')
    } else {
      clear()
      commands = []
      ranks.reset()
      message('', 0)
    }
    banked = p.points
    camDir = at(p.s).a
    shake = 0
    acc = 0
    lastHit = 0
    fx.clear()
    mode = recover ? 'run' : 'ready'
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
  $('restart').onclick = () => reset(false)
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
    if (mode === 'pause' || mode === 'finish') {
      pose(0)
      draw(p)
    }
  })
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || ranks.open) return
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
    if (e.code === 'KeyR') reset(true)
    if (mode === 'pause' || mode === 'finish') return
    keys.add(e.code)
    if (enabled) audio.start()
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    clear()
    if (mode === 'run') pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.stopPreview()
    if (document.hidden && mode === 'run') pause()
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
    car.update(p, dt)
    const speed = p.speed / 42
    camDir = chase(camDir, az.a + p.dir * 0.82 + p.slide * 0.175, 7.1, dt)
    const a = camDir,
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
    camera.fov = (wide ? 58 : 53) + speed * 8 + Math.max(0, 1 - camera.aspect) * 27
    camera.updateProjectionMatrix()
  }
  function loop(now) {
    if (mode === 'ready' && prev && now - prev < 33) {
      requestAnimationFrame(loop)
      return
    }
    const dt = prev ? Math.min(0.1, Math.max((now - prev) / 1000, 0)) : 0
    prev = now
    if (mode === 'pause' || mode === 'finish') {
      requestAnimationFrame(loop)
      return
    }
    const input = quantize(controls())
    if (mode === 'ready' && input.gas > 0.02) {
      mode = 'run'
      if (enabled) audio.start()
    }
    if (mode === 'run') {
      acc += dt
      while (acc >= 1 / 120) {
        if (p.elapsed <= 600) record(commands, input, assist)
        step(p, input, 1 / 120, assist)
        acc -= 1 / 120
        if (p.s >= length) {
          finish()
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
    pose(dt)
    fx.update(p, dt)
    audio.update(p, enabled && mode === 'run')
    draw(p)
    hud(p)
    $('loader').hidden = true
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
boot().catch((e) => {
  console.error(e)
  $('loader').querySelector('span').textContent = 'Requires WebGL 2 · ' + e.message
})
