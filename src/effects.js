import { weather } from './weather.js'
import { T, basic, texture, mesh, glow } from './mesh.js'
import { mixControls } from './radio.js'
import { at, clamp, random, mix } from './drive.js'

// Only the two short contact patches are attached to the car. Traces and smoke
// remain in world space so a change of direction leaves the old line behind.
export function effects(scene) {
  const rng = random(891)
  const noise = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#111'
    c.fillRect(0, 0, w, h)
    for (let n = 5; n < 450; n *= 2) {
      const seed = document.createElement('canvas')
      seed.width = seed.height = n
      const ctx = seed.getContext('2d')
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const v = Math.round(255 * rng())
          ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
          ctx.fillRect(i, j, 1, 1)
        }
      c.globalAlpha = n === 5 ? 1 : Math.pow(5 / n, 0.57) * 0.65
      c.drawImage(seed, 0, 0, w, h)
    }
  })
  noise.colorSpace = T.NoColorSpace
  const smokeMaterial = new T.ShaderMaterial({
    uniforms: { ...weather, noiseMap: { value: noise } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    attribute vec4 plume;
    varying vec4 params;
    varying vec2 tex;
    void main(){
      params=plume;
      tex=uv;
      vec4 pt=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
      pt.xy+=position.xy*vec2(1.,.78)*plume.x;
      params.y*=smoothstep(.65,3.5,-pt.z);
      gl_Position=projectionMatrix*pt;
    }`,
    fragmentShader: `
    uniform sampler2D noiseMap;
    uniform float night, rain;
    varying vec2 tex;
    varying vec4 params;
    void main(){
      vec2 p=tex-.5;
      float angle=params.z+params.w*1.47;
      p.y+=.047*sin(8.*p.x+angle*2.)*params.w;
      vec2 q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
      float turbulent=texture2D(noiseMap,q*.9+.5).r;
      float swirl=texture2D(noiseMap,q*.61+.5+vec2(params.w*.1,-.14*params.w)).r;
      vec2 curl=vec2(swirl-.5,turbulent-.5)*(.062+.12*params.w);
      float eddy=texture2D(noiseMap,fract(q*1.74+curl+.5+params.w*.6)).r;
      float cloud=1.-smoothstep(.075,.47,length(p)+(swirl-.47)*.29+(eddy-.5)*.12);
      float opacity=params.y*cloud*smoothstep(.045,.31,tex.y)*(.18+turbulent*1.44);
      vec3 color=mix(vec3(.35,.403,.475),vec3(.95,.86,.76),.28*tex.y+.61*turbulent);
      color*=.65+.58*eddy;
      color=mix(color,vec3(.34,.43,.56)*(.6+.73*eddy),rain);
      color=mix(color,vec3(.071,.102,.16)+vec3(.47,.017,.009)*pow(1.-params.w,6.),night);
      gl_FragColor=vec4(color,opacity*(1.-smoothstep(.39,.5,length(p))));
    }`,
  })
  const capacity = 172
  const vapor = new T.InstancedMesh(new T.PlaneGeometry(1, 1), smokeMaterial, capacity)
  const plumes = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  vapor.geometry.setAttribute('plume', plumes)
  vapor.layers.set(1)
  vapor.frustumCulled = false
  vapor.renderOrder = 2
  scene.add(vapor)
  // Keep particle births through a rewind plus the maximum smoke lifetime.
  // Only the latest billboards are sent to the GPU.
  const smoke = Array.from({ length: 640 }, () => ({
    position: new T.Vector3(),
    born: -Infinity,
    drift: new T.Vector3(),
  }))
  const maple = texture(128, 128, (c) => {
    c.translate(64, 80)
    c.fillStyle = '#fff'
    for (let i = -3; i <= 3; i++) {
      c.save()
      c.rotate(i * 0.62)
      const h = 72 - Math.abs(i) * 8
      c.beginPath()
      c.moveTo(0, 6)
      c.lineTo(-11, -h * 0.41)
      c.lineTo(-6, -h * 0.37)
      c.lineTo(-9, -h * 0.63)
      c.lineTo(0, -h)
      c.lineTo(9, -h * 0.63)
      c.lineTo(6, -h * 0.37)
      c.lineTo(11, -h * 0.41)
      c.closePath()
      c.fill()
      c.fillStyle = '#999'
      c.fillRect(-1, -h + 10, 2, h - 10)
      c.restore()
    }
    c.fillRect(-2, 0, 4, 37)
  })
  const mat = basic(0xffffff, { side: T.DoubleSide, map: maple, alphaTest: 0.33 })
  const count = 110,
    leaves = new T.InstancedMesh(new T.PlaneGeometry(0.132, 0.157), mat, count)
  leaves.frustumCulled = false
  scene.add(leaves)
  const tmp = new T.Object3D()
  const petal = texture(64, 64, (c) => {
    c.fillStyle = '#fff'
    c.beginPath()
    c.moveTo(32, 57)
    c.bezierCurveTo(-12, 19, 18, 1, 32, 13)
    c.bezierCurveTo(44, 1, 76, 19, 32, 57)
    c.fill()
  })
  let season = -1
  function foliage() {
    season = weather.spring.value + 2 * weather.summer.value
    mat.map = season ? petal : maple
    const colors =
      season === 2
        ? [0x759a49, 0x82ab59, 0xc7b955, 0xabc861, 0x63832b]
        : season
          ? [0xffbfd4, 0xffe0ed, 0xfcc5cc, 0xffeeee, 0xf8c2dc]
          : [0xff6940, 0xcf3114, 0xffae28, 0xfc4f22, 0xfbd556]
    for (let i = 0; i < count; i++) leaves.setColorAt(i, new T.Color(colors[i % 5]))
    leaves.instanceColor.needsUpdate = true
  }
  // Feathered tire edges, broken tread channels and granular asphalt wear.
  const rubber = texture(128, 256, (c, w, h) => {
    const tread = random(649)
    for (let i = 0; i < w; i++) {
      const x = i / w
      const groove = [0.18, 0.38, 0.62, 0.82].some((t) => Math.abs(x - t) < 0.017)
      const a = clamp(Math.min(x, 1 - x) * 12) * (groove ? 0.38 : 1)
      for (let j = 0; j < h; j += 4) {
        c.fillStyle = 'rgba(255,255,255,' + a * (0.58 + 0.41 * tread()) + ')'
        c.fillRect(i, j, 1, 4)
      }
    }
  })
  rubber.wrapT = T.RepeatWrapping
  const track = new T.BufferGeometry()
  const data = new T.BufferAttribute(new Float32Array(768 * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(768 * 6 * 2), 2).setUsage(T.DynamicDrawUsage)
  const shade = new T.BufferAttribute(new Float32Array(768 * 6 * 4), 4).setUsage(T.DynamicDrawUsage)
  track.setAttribute('uv', uv)
  track.setAttribute('color', shade)
  track.setAttribute('position', data)
  track.setDrawRange(0, 0)
  const skid = mesh(
    scene,
    track,
    basic(0x06060b, {
      map: rubber,
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
    0,
    0,
    0,
    false,
  )
  skid.layers.set(1)
  skid.frustumCulled = false
  skid.renderOrder = -3
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(0.016, 0.016, 1),
    basic(0xffffff, {
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
    88,
  )
  const flash = new T.Sprite(
    new T.SpriteMaterial({
      map: glow(),
      color: 0xff7920,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  const sparkColor = new T.Color(),
    velocity = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1)
  scene.add(sparks, flash)
  sparks.frustumCulled = false
  const markedAt = new Float64Array(768)
  const impacts = []
  let cloud = 0,
    spin = 0,
    segments = 0,
    prev = null,
    idle = 0,
    hit = 0
  return {
    clear() {
      track.setDrawRange(0, 0)
      prev = null
      segments = hit = 0
      impacts.length = 0
      flash.visible = sparks.visible = false
      vapor.count = cloud = spin = 0
    },
    update(p, dt, reversing = false) {
      if (!p.elapsed && !reversing) idle += dt
      const t = idle + p.elapsed
      const wet = weather.rain.value
      if (season !== weather.spring.value + 2 * weather.summer.value) foliage()
      mat.color.setScalar(weather.night.value ? 0.12 : wet ? 0.54 : 1)
      if (reversing) {
        prev = null
        spin = 0
        while (cloud && smoke[(cloud - 1) % smoke.length].born > p.elapsed) cloud--
        while (segments && markedAt[(segments - 1) % 768] > p.elapsed) {
          const slot = --segments % 768
          data.array.fill(0, slot * 18, (slot + 1) * 18)
          data.needsUpdate = true
        }
        track.setDrawRange(0, Math.min(768, segments) * 6)
        while (impacts.length && impacts[impacts.length - 1].born > p.elapsed) impacts.pop()
      }
      for (let i = 0; i < count; i++) {
        const s = Math.floor((p.s + 90 - i * 0.92) / 100) * 100 + i * 0.92
        const y = (8.7 + i * 2.525 - t * (0.91 + Math.sin(i) * 0.27)) % 8.3
        const m = at(s, Math.sin(i * 16.72) * 6.8 + 1.79 * Math.cos(t + i), ((y + 8.3) % 8.3) + 0.02)
        tmp.position.set(m.x, m.y, m.z)
        tmp.rotation.set(t + i, t * 4 - i, i + t * 1.34)
        tmp.scale.setScalar((season ? 0.4 : 0.75) + Math.sin(i * 0.34) * 0.32)
        tmp.updateMatrix()
        leaves.setMatrixAt(i, tmp.matrix)
      }
      leaves.instanceMatrix.needsUpdate = true
      if (!reversing && p.hit > hit + 0.03) {
        const side = Math.sign(p.offset)
        impacts.push({ ...at(p.s, 5.42 * side, 0.58), born: p.elapsed, side, power: p.hit, speed: p.speed })
        if (impacts.length > 14) impacts.shift()
      }
      hit = p.hit
      const impact = impacts[impacts.length - 1]
      sparks.visible = !!impact && p.elapsed - impact.born <= 0.64
      flash.visible = false
      if (sparks.visible) {
        const age = p.elapsed - impact.born
        flash.visible = age < 0.21
        flash.position.set(impact.x, impact.y, impact.z)
        flash.material.opacity = clamp(1 - age / 0.21)
        flash.scale.setScalar(1.45 + impact.power * 1.9)
        const sn = Math.sin(impact.a),
          cs = Math.cos(impact.a)
        let live = 0
        const count = Math.round(33 + 55 * impact.power)
        for (let i = 0; i < count; i++) {
          const f = age - 0.003 * (i % 12)
          const life = 0.22 + 0.39 * (0.5 + 0.5 * Math.sin(i * 81.39))
          if (f < 0 || f >= life) continue
          const lateral = -impact.side * (0.51 + 5.45 * Math.sin(i * 3.78) ** 2)
          const along = impact.speed * (0.18 + 0.42 * Math.sin(i * 27.29)) - 3.21
          const lift = 1.3 + 3.6 * Math.cos(i * 4.29)
          const y = lift * f - 7.91 * f * f
          const bounce = y < -0.51
          velocity.set(
            cs * lateral + sn * along,
            (lift - 15.82 * f) * (bounce ? -0.33 : 1),
            sn * lateral - cs * along,
          )
          tmp.position.set(
            impact.x + velocity.x * f,
            impact.y + (bounce ? -0.51 - (y + 0.51) * 0.33 : y) - along * f * 0.09,
            impact.z + velocity.z * f,
          )
          const heat = 1 - f / life
          const size = 0.37 + 0.7 * heat
          tmp.scale.set(size, size, 0.025 + velocity.length() * 0.038 * heat)
          tmp.quaternion.setFromUnitVectors(axis, velocity.normalize())
          tmp.updateMatrix()
          sparks.setMatrixAt(live, tmp.matrix)
          sparks.setColorAt(live++, sparkColor.setRGB(4.1 * heat, 1.56 * heat * heat, 0.47 * heat ** 5))
        }
        sparks.count = live
        if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
        sparks.instanceMatrix.needsUpdate = true
      }
      const sliding = p.skid > 0.21
      if (!reversing && (sliding || (wet && p.speed > 6)) && p.speed > 4) {
        const ang = p.slide + p.dir
        const sc = Math.sin(ang),
          cc = Math.cos(ang),
          pair = []
        for (let i = 0; i < 2; i++) {
          const d = i === 0 ? -1 : 1
          for (let edge of [-0.109, 0.109]) {
            const x = d * 0.837 + edge
            const a = at(p.s - 1.32 * cc - x * sc, p.offset - 1.32 * sc + x * cc, 0.025)
            pair.push(a)
          }
          pair.density = sliding ? clamp(0.23 + 0.74 * p.skid + 0.34 * p.heat) * (1 - 0.45 * wet) : 0
          if (prev && p.s - prev.s < 4 && (prev.density || pair.density)) {
            markedAt[segments % 768] = p.elapsed
            const n = (segments++ % 768) * 6,
              k = 2 * i
            let j = n
            for (const [patch, edge] of [
              [prev, 0],
              [prev, 1],
              [pair, 0],
              [pair, 0],
              [prev, 1],
              [pair, 1],
            ]) {
              const a = patch[k + edge]
              uv.setXY(j, edge, patch === pair ? p.s : prev.s)
              shade.setXYZW(j, 1, 1, 1, patch.density)
              data.setXYZ(j++, a.x, a.y, a.z)
            }
            data.needsUpdate = uv.needsUpdate = shade.needsUpdate = true
            track.setDrawRange(0, Math.min(768, segments) * 6)
          }
        }
        // Distance and heat determine the trail. Interpolate between tire
        // contacts so slow frames still leave a continuous ribbon of smoke.
        spin -= dt
        while (spin <= 0) {
          const alpha = clamp(1 + spin / Math.max(dt, 0.0001))
          for (const ix of [0, 2]) {
            const q = smoke[cloud++ % smoke.length]
            const pt = pair[ix],
              last = prev?.[ix] || pt
            const a = pt.a + ang
            const wake = p.speed * 0.07
            const slipSide = ix === 0 ? -1 : 1
            q.power = wet ? clamp(p.speed / 55 + 0.27 * p.skid) : clamp(0.24 * p.skid + 1.07 * p.heat)
            q.born = p.elapsed + spin
            q.rot = rng() * 6.28
            q.lifetime = wet ? 0.51 + rng() * 0.44 : 1.23 + rng() * 0.74
            q.position.set(
              mix(last.x, pt.x, alpha),
              mix(last.y, pt.y, alpha) + 0.218,
              mix(last.z, pt.z, alpha),
            )
            q.drift.set(
              (rng() - 0.5) * 1.55 + Math.sin(a) * wake + Math.cos(a) * slipSide * 0.46,
              (wet ? 0.38 : 0.78) + rng() * 0.96,
              (rng() - 0.5) * 1.55 - Math.cos(a) * wake + Math.sin(a) * slipSide * 0.46,
            )
          }
          spin += 0.024
        }
        pair.s = p.s
        prev = pair
      } else {
        prev = null
        spin = 0
      }
      let drawn = 0
      for (let i = Math.max(0, cloud - capacity); i < cloud; i++) {
        const q = smoke[i % smoke.length]
        const age = p.elapsed - q.born
        if (age < 0 || age >= q.lifetime) continue
        const f = clamp(age / q.lifetime)
        tmp.position.copy(q.position).addScaledVector(q.drift, age)
        tmp.updateMatrix()
        vapor.setMatrixAt(drawn, tmp.matrix)
        const size = (0.49 + Math.pow(f, 0.76) * (wet ? 3.51 : 5.65)) * (0.76 + 0.36 * q.power)
        const density = q.power * (1 - f) ** 1.24 * (0.22 + 0.5 * clamp(f * 8)) * (wet ? 0.61 : 1)
        plumes.setXYZW(drawn++, size, density, q.rot, f)
      }
      vapor.count = drawn
      vapor.instanceMatrix.needsUpdate = true
      plumes.needsUpdate = true
    },
  }
}

// A continuous engine model. A six-cylinder four-stroke fires three times per turn.
export function sound() {
  const controls = mixControls()
  let radio
  let ctx,
    master,
    crank,
    drive,
    turbo,
    air,
    hiss,
    slide,
    scrub,
    rumble,
    bang,
    cutter,
    noise,
    shift = 0
  function smooth(node, target, decay = 0.036) {
    node.setTargetAtTime(target, ctx.currentTime, decay)
  }
  function amp(dest) {
    const n = ctx.createGain()
    n.gain.value = 0
    n.connect(dest)
    return n
  }
  function filter(type, f, q, dest) {
    const n = ctx.createBiquadFilter()
    n.type = type
    n.frequency.value = f
    n.Q.value = q
    n.connect(dest)
    return n
  }
  function init() {
    ctx = new AudioContext()
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 5
    comp.connect(ctx.destination)
    radio = controls.connect(ctx, comp)
    master = amp(radio.game)
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = noise = buf
    source.loop = true
    source.start()
    drive = amp(master)
    cutter = filter('lowpass', 900, 0.62, drive)
    const real = new Float32Array(37),
      imag = new Float32Array(37)
    const levels = [
      0, 0.28, 0.12, 0.9, 0.22, 0.06, 0.51, 0.15, 0.07, 0.33, 0.02, 0.08, 0.26, 0.11, 0.04, 0.16, 0.02,
      0.02, 0.09, 0.03, 0.02, 0.1,
    ]
    levels.forEach((a, i) => {
      real[i] = a * Math.cos(i * 32)
      imag[i] = a * Math.sin(i * 32)
    })
    crank = ctx.createOscillator()
    crank.setPeriodicWave(ctx.createPeriodicWave(real, imag))
    crank.connect(cutter)
    crank.start()
    rumble = amp(master)
    source.connect(filter('lowpass', 229, 0.72, rumble))
    air = amp(master)
    source.connect(filter('bandpass', 590, 0.54, air))
    hiss = amp(master)
    turbo = filter('bandpass', 1800, 8, hiss)
    source.connect(turbo)
    slide = amp(master)
    scrub = filter('bandpass', 1320, 12, slide)
    source.connect(scrub)
    source.connect(filter('bandpass', 2640, 9, slide))
    bang = amp(master)
    source.connect(filter('lowpass', 375, 1.6, bang))
  }
  return {
    start() {
      if (!window.AudioContext) return
      if (!ctx) init()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    },
    stop() {
      if (ctx) ctx.suspend().catch(() => {})
    },
    intermission(value) {
      radio?.intermission(value)
      if (value && ctx) smooth(master.gain, 0, 0.09)
    },
    cue(type, duration = 0.11) {
      if (!ctx) return
      const start = ctx.currentTime,
        end = start + duration
      const rewind = type === 'rewind'
      const level = amp(radio.game)
      const pulse = ctx.createBufferSource()
      pulse.buffer = noise
      const band = filter('bandpass', rewind ? 210 : type === 'go' ? 2450 : 1400, rewind ? 1.6 : 16, level)
      pulse.connect(band)
      if (type === 'bonus') band.frequency.exponentialRampToValueAtTime(4600, end)
      if (rewind) {
        band.frequency.exponentialRampToValueAtTime(2450, start + duration * 0.67)
        band.frequency.exponentialRampToValueAtTime(300, end)
      }
      level.gain.linearRampToValueAtTime(rewind ? 0.34 : 0.8, start + (rewind ? duration * 0.5 : 0.008))
      level.gain.exponentialRampToValueAtTime(0.001, end)
      pulse.start(start, 0, duration)
      pulse.onended = () => level.disconnect()
      if (rewind)
        return () => {
          const now = ctx.currentTime
          level.gain.cancelAndHoldAtTime?.(now)
          level.gain.linearRampToValueAtTime(0, now + 0.06)
          pulse.stop(now + 0.06)
        }
    },
    stopPreview: controls.stopPreview,
    mute: controls.mute,
    reset(rewinding) {
      radio?.reset(rewinding)
    },
    finish(p) {
      if (ctx) {
        smooth(master.gain, 0, 0.02)
        radio.finish(p)
      }
    },
    hit(power) {
      if (!ctx) return
      bang.gain.cancelScheduledValues(ctx.currentTime)
      bang.gain.setValueAtTime(2.35 * power, ctx.currentTime)
      bang.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.46)
    },
    update(p, on) {
      if (!ctx) return
      radio.update(p, on)
      smooth(master.gain, on ? 0.59 : 0)
      if (!on) return
      let rev = p.rpm / 60,
        load = p.power
      smooth(crank.frequency, rev * (1 + Math.sin(ctx.currentTime * 38) * 0.003), 0.025)
      smooth(cutter.frequency, 230 + rev * (3 + load * 6))
      smooth(drive.gain, (0.155 + load * 0.235) * (p.shift > 0.07 ? 0.53 : 1))
      smooth(air.gain, (p.speed / 42) ** 2 * 0.34)
      smooth(rumble.gain, 0.08 + load * 0.36 + p.skid * 0.14)
      smooth(hiss.gain, (rev / 150) ** 2 * (0.1 + load * 0.15))
      smooth(turbo.frequency, 800 + rev * 9)
      smooth(slide.gain, p.skid * 0.49 + p.heat * 0.18)
      smooth(
        scrub.frequency,
        660 +
          Math.sin(ctx.currentTime * 19) * 57 +
          p.skid * 245 +
          Math.abs(p.wheelSlip) * 157 +
          p.speed * 4,
      )
      if (p.shift > shift && p.shift > 0.14) this.hit(0.16)
      shift = p.shift
    },
  }
}
