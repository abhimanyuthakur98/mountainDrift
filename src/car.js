import { T, paint, basic, texture, mesh, cylinder, box, batch, glow } from './mesh.js'
import { lighting, exhaust } from './front.js'
import { lacquer, rearLens } from './coachwork.js'
import r34 from '../assets/cars/r34.car'
import fdUrl from '../assets/cars/fd.car'

import ae86 from '../assets/cars/ae86.car'
import s13 from '../assets/cars/s13.car'
import nsx from '../assets/cars/nsx.car'
import { fleet, paints } from './career.js'

const files = { r34, fd: fdUrl, ae86, s13, nsx }
// Headlamp, stop lamp, number plate and exhaust mounts in chassis coordinates.
const mounts = {
  r34: {
    light: [0.488, 0.655, -2.109],
    stop: [0.54, 0.85, 2.24],
    plate: [0.534, 2.308, '34-00'],
    tip: [-0.425, 0.289, 2.297],
  },
  fd: {
    light: [0.612, 0.541, -2.031],
    stop: [0.54, 0.78, 2.03],
    plate: [0.52, 2.183, '07-77'],
    tip: [0.516, 0.302, 2.179],
  },
  ae86: {
    light: [0.498, 0.733, -2.019],
    stop: [0.52, 0.75, 2.055],
    plate: [0.69, 2.062, '86-86'],
    tip: [-0.41, 0.263, 2.095],
  },
  s13: {
    light: [0.565, 0.577, -2.108],
    stop: [0.55, 0.672, 2.103],
    plate: [0.46, 2.252, '13-00'],
    tip: [-0.391, 0.261, 2.207],
  },
  nsx: {
    light: [0.55, 0.656, -1.91],
    stop: [0.558, 0.721, 2.181],
    plate: [0.418, 2.216, '90-01'],
    tip: [-0.51, 0.237, 2.215],
  },
}
export const garage = fleet

// See tools/pack-car.mjs. Inflate once when selected and keep the other
// chassis out of all rendering passes, including the reflection cameras.
export async function loadPanels(id) {
  const url = files[id]
  const res = await fetch(url)
  if (!res.ok) throw Error('Car download failed')
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const bytes = new DataView(buf).getUint32(0, true)
  const parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, bytes)))
  let offset = 4 + bytes + (bytes % 2)
  return parts.map(([name, pivot, n, count]) => {
    const geo = new T.BufferGeometry()
    const packed = new Int16Array(buf, offset, n * 3)
    const pos = Float32Array.from(packed, (v) => v / 8192)
    offset += n * 6
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setIndex(new T.BufferAttribute(new Uint16Array(buf, offset, count), 1))
    offset += count * 2
    geo.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, offset, n * 3), 3, true))
    offset += 3 * n + (n % 2)
    if (name === 'tail' || name === 'mesh') {
      const uv = []
      for (let i = 0; i < pos.length; i += 3) {
        const x = Math.abs(pos[i]),
          y = pos[i + 1]
        if (name === 'tail') {
          const outer = x > 0.527
          const r = outer ? 0.193 : 0.157
          uv.push(0.5 + (x - (outer ? 0.621 : 0.446)) / r, 0.5 + (y - 0.849) / r)
        } else uv.push(x * 6, y * 6)
      }
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
    return { name, pivot, geo }
  })
}

function finishes(probe, fd) {
  const enamel = lacquer(probe)
  enamel.color.setHex(fd ? 0xffb00c : 0x0848ae)
  enamel.roughness = 0.235
  enamel.metalness = fd ? 0.37 : 0.45
  const grille = texture(128, 128, (c) => {
    c.fillStyle = '#101018'
    c.fillRect(0, 0, 128, 128)
    c.strokeStyle = '#47434a'
    c.lineWidth = 1.8
    for (let i = -128; i < 256; i += 16) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + 128, 128)
      c.moveTo(i + 128, 0)
      c.lineTo(i, 128)
      c.stroke()
    }
  })
  grille.wrapS = grille.wrapT = T.RepeatWrapping
  return {
    paint: enamel,
    glass: lacquer(probe, true),
    trim: paint(0x141519, 0.52, 0.15),
    chrome: paint(0xe5e1dc, 0.2, 0.86),
    silver: paint(0x373b42, 0.34, 0.68),
    marker: paint(0xff8a23, 0.21, 0.22, { emissive: 0x471200 }),
    cover: paint(0x9fbed4, 0.08, 0.43, { transparent: true, opacity: 0.22, depthWrite: false }),
    smoke: paint(0x330207, 0.16, 0.25, { transparent: true, opacity: 0.38, depthWrite: false }),
    red: paint(0xa50409, 0.2, 0.23, { emissive: 0xff130d }),
    tail: rearLens(),
    optic: paint(0xc6d6df, 0.13, 0.6, { emissive: 0xb4deff }),
    mesh: paint(0xffffff, 0.57, 0.36, { map: grille }),
    rubber: paint(0x19181b, 0.77, 0.03),
    alloy: paint(fd ? 0xd4cfc1 : 0xb2b5bb, 0.245, 0.76),
    rotor: paint(0x474749, 0.49, 0.47),
  }
}

export function makeCar(probe, id, parts) {
  const fd = id === 'fd',
    mount = mounts[id]
  const root = new T.Group(),
    body = new T.Group(),
    tires = new Map()
  root.add(body)
  const mats = finishes(probe, fd)
  function repaint(index) {
    const shade = paints[index] || paints[fleet[id].paint]
    mats.paint.color.set(shade[1])
  }
  repaint(fleet[id].paint)
  for (const { geo, name, pivot: coords } of parts) {
    let parent = body
    if (coords) {
      const key = coords.join()
      if (!tires.has(key)) {
        const pivot = new T.Group(),
          tire = new T.Group()
        pivot.position.set(...coords)
        pivot.add(tire)
        root.add(pivot)
        tires.set(key, { pivot, tire, front: coords[2] < 0 })
      }
      parent = tires.get(key).tire
    }
    const m = mesh(parent, geo, mats[name])
    m.castShadow = !m.material.transparent
  }
  // Projector lenses sit inside the glass. The RX-7 uses the lower lamps.
  for (const d of [-1, 1]) {
    const lens = mesh(
      body,
      new T.SphereGeometry(fd ? 0.042 : 0.049, 24, 12),
      mats.optic,
      d * mount.light[0],
      mount.light[1],
      mount.light[2],
    )
    lens.scale.z = 0.42
    lens.rotation.y = -d * 0.38
    if (id === 'ae86') {
      box(body, mats.optic, d * 0.497, 0.734, -2.014, 0.178, 0.081, 0.012)
    }
    if (id === 'nsx') {
      // Wrap the brake lamps around the corner of the full-width rear fascia.
      const panel = box(body, mats.trim, d * 0.396, 0.686, 2.127, 0.78, 0.134, 0.046)
      panel.rotation.y = d * 0.065
      for (let i = 0; i < 2; i++) {
        const strip = box(body, mats.red, d * 0.528, 0.662 + i * 0.049, 2.15, 0.479, 0.029, 0.02)
        strip.rotation.y = d * 0.065
      }
      box(body, mats.marker, d * 0.727, 0.685, 2.145, 0.07, 0.073, 0.012)
    }
    if (fd) {
      for (const [x, z] of [
        [0.49, 2.013],
        [0.604, 1.974],
      ]) {
        const light = mesh(body, new T.CircleGeometry(0.047, 32), mats.tail, x * d, 0.784, z)
        light.rotation.y = 0.32 * d
      }
    } else if (id === 'r34') {
      const hub = new T.CylinderGeometry(0.021, 0.012, 0.025, 12)
      hub.rotateZ(Math.PI / 2)
      for (const { tire, pivot } of tires.values()) {
        if (Math.sign(pivot.position.x) !== d) continue
        mesh(tire, hub, mats.trim, d * 0.175)
      }
    }
  }
  if (id === 's13') {
    // The source wheels use a flat photo. Build a recessed five-spoke rim instead.
    for (const { tire, pivot } of tires.values()) {
      const side = Math.sign(pivot.position.x)
      cylinder(tire, mats.silver, side * 0.105, 0, 0, 0.225, 0.022, 32).rotation.z = Math.PI / 2
      cylinder(tire, mats.chrome, side * 0.129, 0, 0, 0.052, 0.05, 20).rotation.z = Math.PI / 2
      mesh(tire, new T.TorusGeometry(0.218, 0.014, 8, 40), mats.alloy, side * 0.13, 0, 0).rotation.y =
        Math.PI / 2
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5
        box(
          tire,
          mats.alloy,
          side * 0.13,
          Math.cos(a) * 0.122,
          Math.sin(a) * 0.122,
          0.024,
          0.185,
          0.045,
        ).rotation.x = a
      }
      batch(tire)
    }
  }
  const tailGlow = glow()
  const plate = texture(512, 256, (c, w, h) => {
    c.fillStyle = '#f7f6e9'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#193825'
    c.textAlign = 'center'
    c.font = 'bold 58px "Yu Gothic",sans-serif'
    c.fillText('相模  330', 256, 73)
    c.font = 'bold 55px "Yu Gothic",sans-serif'
    c.fillText('す', 54, 185)
    c.font = 'bold 139px Arial'
    c.fillText(mount.plate[2], 287, 219)
    for (const x of [75, 437]) {
      c.beginPath()
      c.arc(x, 47, 11, 0, 7)
      c.fill()
    }
  })
  const [plateY, plateZ] = mount.plate
  box(body, mats.trim, 0, plateY, plateZ - 0.034, 0.405, 0.208, 0.066)
  mesh(
    body,
    new T.PlaneGeometry(0.39, 0.195),
    paint(0xffffff, 0.41, 0.17, { map: plate, emissiveMap: plate, emissive: 0x484844 }),
    0,
    plateY,
    plateZ,
  )
  const tip = mount.tip
  const [x, y, z] = tip
  cylinder(body, mats.chrome, x, y, z - 0.147, 0.082, 0.29, 40).rotation.x = Math.PI / 2
  cylinder(body, mats.trim, x, y, z - 0.002, 0.075, 0.01, 40).rotation.x = Math.PI / 2
  mesh(body, new T.TorusGeometry(0.079, 0.006, 6, 40), mats.chrome, x, y, z)
  batch(body)
  const headlights = lighting(body, mats, id, mount)
  const spill = basic(0xff1208, {
    map: tailGlow,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  for (const side of [-1, 1]) {
    const pool = mesh(root, new T.PlaneGeometry(0.92, 2.46), spill, side * 0.663, 0.038, 2.64, false)
    pool.layers.set(1)
    pool.renderOrder = -1
    pool.rotation.x = -Math.PI / 2
  }
  const ao = texture(128, 256, (c, w, h) => {
    for (let i = 0; i < 28; i++) {
      c.fillStyle = 'rgba(0,0,0,.113)'
      c.beginPath()
      c.roundRect(7 + i, 10 + i, 114 - i * 2, 236 - i * 2, 28 - i * 0.53)
      c.fill()
    }
  })
  const shade = mesh(
    root,
    new T.PlaneGeometry(3.16, 5.96),
    basic(0x0b0415, { map: ao, transparent: true, opacity: 0.88, depthWrite: false }),
    0,
    0.035,
    0.04,
    false,
  )
  shade.rotation.x = -Math.PI / 2
  shade.renderOrder = -2
  const backfire = exhaust(body, tip)
  return {
    root,
    body,
    repaint,
    lamps: headlights.lamps,
    update(p, rig, lights = true) {
      headlights.update(lights, p)
      body.rotation.z = p.roll
      body.rotation.x = p.pitch
      for (const t of tires.values()) {
        if (t.front) t.pivot.rotation.y = -p.rack
        t.tire.rotation.x = t.front ? rig.front : rig.rear
      }
      spill.opacity = 0.046 + 0.26 * p.brake
      backfire(p)
      // Keep real lights in the bumper view where the body is hidden.
      headlights.lamps.position.copy(root.position)
      headlights.lamps.quaternion.copy(root.quaternion).multiply(body.quaternion)
    },
  }
}
