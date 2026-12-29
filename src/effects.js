import { T, basic, texture, mesh } from './mesh.js'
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
    uniforms: { noiseMap: { value: noise } },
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
    varying vec2 tex;
    varying vec4 params;
    void main(){
      vec2 p=tex-.5;
      float angle=params.z+params.w*.65;
      vec2 q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
      float turbulent=texture2D(noiseMap,q*.9+.5).r;
      float swirl=texture2D(noiseMap,q*.61+.5+vec2(params.w*.1,-.14*params.w)).r;
      float cloud=1.-smoothstep(.095,.48,length(p)+(swirl-.47)*.28);
      float opacity=params.y*cloud*smoothstep(.045,.31,tex.y)*(.18+turbulent*1.44);
      vec3 color=mix(vec3(.35,.403,.475),vec3(.95,.86,.76),.28*tex.y+.61*turbulent);
      gl_FragColor=vec4(color,opacity);
    }`,
  })
  const capacity = 144
  const vapor = new T.InstancedMesh(new T.PlaneGeometry(1, 1), smokeMaterial, capacity)
  const plumes = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  vapor.geometry.setAttribute('plume', plumes)
  vapor.layers.set(1)
  vapor.frustumCulled = false
  vapor.renderOrder = 2
  scene.add(vapor)
  // Keep particle births through a rewind plus the maximum smoke lifetime.
  // Only the latest 144 billboards are sent to the GPU.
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
  for (let i = 0; i < count; i++)
    leaves.setColorAt(i, new T.Color([0xff6940, 0xcf3114, 0xffae28, 0xfc4f22, 0xfbd556][i % 5]))
  const track = new T.BufferGeometry()
  const data = new T.BufferAttribute(new Float32Array(768 * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
  track.setAttribute('position', data)
  track.setDrawRange(0, 0)
  const skid = mesh(
    scene,
    track,
    basic(0x0e1017, { side: T.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false }),
    0,
    0,
    0,
    false,
  )
  skid.layers.set(1)
  skid.frustumCulled = false
  skid.renderOrder = -3
  const sparks = new T.InstancedMesh(new T.BoxGeometry(0.018, 0.018, 0.16), basic(0xffc837), 32)
  scene.add(sparks)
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
      sparks.visible = false
      vapor.count = cloud = spin = 0
    },
    update(p, dt, reversing = false) {
      if (!p.elapsed && !reversing) idle += dt
      const t = idle + p.elapsed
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
        tmp.scale.setScalar(0.75 + Math.sin(i * 0.34) * 0.32)
        tmp.updateMatrix()
        leaves.setMatrixAt(i, tmp.matrix)
      }
      leaves.instanceMatrix.needsUpdate = true
      if (!reversing && p.hit > hit + 0.03) {
        impacts.push({ ...at(p.s, 5.32 * Math.sign(p.offset), 0.58), born: p.elapsed })
        if (impacts.length > 14) impacts.shift()
      }
      hit = p.hit
      const impact = impacts[impacts.length - 1]
      sparks.visible = !!impact && p.elapsed - impact.born <= 0.45
      if (sparks.visible) {
        const f = p.elapsed - impact.born
        for (let i = 0; i < 32; i++) {
          const r = i * 1.79
          tmp.position.set(
            impact.x + f * (Math.sin(r) * 6 - 3 * Math.sin(impact.a)),
            impact.y + (i % 5) * f - 9.8 * f * f,
            impact.z + f * (Math.cos(r) * 6 + 3 * Math.cos(impact.a)),
          )
          tmp.rotation.set(f * 3, r, 1)
          tmp.scale.setScalar(1.1 - f * 2)
          tmp.updateMatrix()
          sparks.setMatrixAt(i, tmp.matrix)
        }
        sparks.instanceMatrix.needsUpdate = true
      }
      if (!reversing && p.skid > 0.21 && p.speed > 4) {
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
          if (prev && p.s - prev.s < 4) {
            markedAt[segments % 768] = p.elapsed
            const n = (segments++ % 768) * 6,
              k = 2 * i
            let j = n
            for (const a of [prev[k], prev[k + 1], pair[k], pair[k], prev[k + 1], pair[k + 1]])
              data.setXYZ(j++, a.x, a.y, a.z)
            data.needsUpdate = true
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
            q.power = clamp(0.16 * p.skid + 0.98 * p.heat)
            q.born = p.elapsed + spin
            q.rot = rng() * 6.28
            q.lifetime = 1.05 + rng() * 0.62
            q.position.set(
              mix(last.x, pt.x, alpha),
              mix(last.y, pt.y, alpha) + 0.218,
              mix(last.z, pt.z, alpha),
            )
            q.drift.set(
              (rng() - 0.5) * 1.55 + Math.sin(a) * wake + Math.cos(a) * slipSide * 0.46,
              0.93 + rng() * 0.93,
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
        const size = (0.49 + Math.pow(f, 0.76) * 5.65) * (0.76 + 0.36 * q.power)
        const density = q.power * (1 - f) ** 1.3 * (0.18 + 0.45 * clamp(f * 8))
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
    },
    stopPreview: controls.stopPreview,
    mute: controls.mute,
    reset(recovered) {
      radio?.reset(recovered)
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
