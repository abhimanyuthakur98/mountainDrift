import { T, mesh, batch, batchGroups, disposeGeometry, box, beam, texture, basic, surface } from './mesh.js'
import { weather } from './weather.js'
import { activeTrack, at, clamp, length, halfWidth as W, random, corners, mix } from './drive.js'
import { details, houses, roadside, parkingLot } from './overlook.js'
import { materialSet } from './materials.js'
import { valleyFog, setPanorama } from './render.js'
import { hills, shrub, ropeway } from './landscape.js'
const tau = Math.PI * 2
// Every ribbon follows the same sampled grade and curvature as the simulation.
function ribbon(group, mat, lo, hi, profile, scale = 1, ground = false, step = 2) {
  const pos = [],
    uv = [],
    idx = [],
    colors = []
  for (let j = 0, jMax = Math.ceil((hi - lo) / step); j <= jMax; j++) {
    const s = mix(lo, hi, j / jMax),
      row = profile(s),
      n = row.length
    row.forEach(([lateral, height, u = 0, col = 1], i) => {
      const p = at(s, lateral, height)
      let k = pos.length / 3
      pos.push(p.x, p.y, p.z)
      uv.push(u, s / scale)
      if (typeof col === 'number') colors.push(col, col, col)
      else colors.push(...col)
      if (i > 0 && j > 0) idx.push(k - n - 1, k - n, k, k - n - 1, k, k - 1)
    })
  }
  const m = mesh(group, surface(pos, idx, uv, colors), mat, 0, 0, 0, !ground)
  m.receiveShadow = true
  if (ground) m.layers.set(1)
  return m
}
function boards(track) {
  function sign(draw, w = 512, h = 512) {
    const map = texture(w, h, draw)
    return basic(0xffffff, { map, side: T.DoubleSide, alphaTest: 0.4 })
  }
  const arrow = (dir) =>
    sign((c) => {
      c.fillStyle = '#fff8db'
      c.fillRect(0, 0, 512, 512)
      c.translate(256, 256)
      c.scale(dir, 1)
      c.fillStyle = '#eb3218'
      c.beginPath()
      c.moveTo(-211, -256)
      for (const p of [
        [14, -256],
        [225, 0],
        [14, 256],
        [-211, 256],
        [1, 0],
      ])
        c.lineTo(...p)
      c.fill()
    })
  const speed = sign((c) => {
    for (const [r, color] of [
      [255, '#fbf6db'],
      [246, '#ce1727'],
      [193, '#fff8e6'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(256, 256, r, 0, tau)
      c.fill()
    }
    c.textAlign = 'center'
    c.font = 'bold 251px Arial'
    c.fillStyle = '#204676'
    c.fillText('40', 256, 344)
  })
  const route = sign((c) => {
    c.beginPath()
    c.moveTo(40, 61)
    c.quadraticCurveTo(256, 4, 472, 61)
    c.quadraticCurveTo(530, 143, 315, 456)
    c.quadraticCurveTo(256, 518, 197, 456)
    c.quadraticCurveTo(-18, 143, 40, 61)
    c.closePath()
    c.fillStyle = '#17429b'
    c.fill()
    c.lineWidth = 18
    c.strokeStyle = '#fff'
    c.stroke()
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = 'bold 67px "Yu Gothic",sans-serif'
    c.fillText(track.id === 'haruna-1' ? '県 道' : '国 道', 256, 141)
    c.font = 'bold 184px Arial'
    c.fillText(track.id === 'haruna-1' ? '33' : track.id === 'fuji-1' ? '2' : '1', 256, 319)
    c.font = 'bold 40px Arial'
    c.fillText('ROUTE', 256, 385)
  })
  const town = sign(
    (c) => {
      c.fillStyle = '#114387'
      c.fillRect(0, 0, 1024, 448)
      c.strokeStyle = '#faf9ef'
      c.lineWidth = 11
      c.strokeRect(11, 11, 1002, 426)
      c.fillStyle = 'white'
      c.textAlign = 'center'
      c.font = 'bold 134px "Yu Gothic",sans-serif'
      c.fillText(track.jp, 593, 196)
      c.font = 'bold 88px Arial'
      c.fillText(track.name, 594, 322)
      c.beginPath()
      c.moveTo(135, 354)
      c.lineTo(135, 92)
      c.lineTo(64, 179)
      c.moveTo(135, 92)
      c.lineTo(206, 179)
      c.lineWidth = 28
      c.stroke()
    },
    1024,
    448,
  )
  const finish = sign(
    (c) => {
      c.fillStyle = '#17191d'
      c.fillRect(0, 0, 1024, 128)
      c.fillStyle = '#fff'
      c.font = 'italic bold 94px Arial'
      c.textAlign = 'center'
      c.fillText('FINISH', 512, 98)
      for (let i = 0; i < 32; i++)
        if (i < 9 || i > 22) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(i * 32, j * 32, 32, 32)
    },
    1024,
    128,
  )
  const warning = sign((c) => {
    c.fillStyle = '#ffc52e'
    c.strokeStyle = '#271b22'
    c.translate(256, 256)
    c.rotate(Math.PI / 4)
    c.lineWidth = 20
    c.beginPath()
    c.roundRect(-175, -175, 350, 350, 25)
    c.fill()
    c.stroke()
    c.rotate(-Math.PI / 4)
    c.lineWidth = 45
    c.beginPath()
    c.moveTo(-87, 127)
    c.lineTo(-87, 10)
    c.quadraticCurveTo(-87, -68, 21, -68)
    c.lineTo(68, -68)
    c.stroke()
    c.fillStyle = '#271b22'
    c.beginPath()
    c.moveTo(41, -155)
    c.lineTo(154, -68)
    c.lineTo(41, 18)
    c.fill()
  })
  return { left: arrow(-1), right: arrow(1), speed, route, town, warning, finish }
}
function panel(g, mat, s, d, h, w, size, angle = 0) {
  const p = at(s, d, h)
  const sign = mesh(g, new T.PlaneGeometry(w, size), mat, p.x, p.y, p.z, false)
  sign.rotation.y = -p.a + angle
}
function pole(g, mat, s, d, h, w = 0.08, base = -0.2) {
  const p = at(s, d, (h + base) * 0.5)
  box(g, mat, p.x, p.y, p.z, w, h - base, w).rotation.y = -p.a
}
function line(g, mat, p, q, w, d = w) {
  return beam(g, mat, [p.x, p.y, p.z], [q.x, q.y, q.z], w, d)
}
function torii(g, m, s, d, scale) {
  const base = at(s, d)
  const pt = (t, h, o = 0) => ({
    x: base.x + (Math.sin(base.a) * t + Math.cos(base.a) * o) * scale,
    y: base.y + h * scale,
    z: base.z + (-Math.cos(base.a) * t + Math.sin(base.a) * o) * scale,
  })
  function rail(mat, t1, h1, t2, h2, w, b = w) {
    line(g, mat, pt(t1, h1), pt(t2, h2), w * scale, b * scale)
  }
  for (const sign of [-1, 1]) {
    rail(m.black, sign * 1.81, -0.65, sign * 1.81, 0.74, 0.44)
    rail(m.gate, sign * 1.81, 0.67, sign * 1.63, 4.18, 0.332)
    rail(m.gate, sign * 2.29, 4.16, sign * 3.04, 4.3, 0.28, 0.3)
    rail(m.black, sign * 2.31, 4.35, sign * 3.15, 4.52, 0.39, 0.145)
  }
  rail(m.gate, -2.53, 3.32, 2.53, 3.32, 0.194, 0.23)
  rail(m.gate, -2.35, 4.16, 2.35, 4.16, 0.28, 0.3)
  rail(m.black, -2.35, 4.35, 2.35, 4.35, 0.39, 0.145)
  rail(m.black, 0, 3.34, 0, 4.16, 0.44, 0.25)
}
function utility(g, m, s, d) {
  const p = at(s, d, 9.4)
  pole(g, m.dark, s, d, 9.4, 0.207, -2)
  for (const h of [7.5, 8.81]) {
    line(g, m.dark, at(s, d - 1.055, h), at(s, d + 1.055, h), 0.095)
    for (const off of [-0.92, 0.92, 0]) pole(g, m.post, s, d + off, h + 0.196, 0.095, h)
  }
  for (let k = 0; k < 4; k++) {
    const lat = d + [-0.92, 0, 0.92, 0.56][k],
      h = k === 3 ? 7.7 : 9.02
    const end = at(s + 33, lat, h),
      start = at(s, lat, h)
    let old = start
    for (let j = 1; j <= 8; j++) {
      const f = j / 8
      const pos = {
        x: mix(start.x, end.x, f),
        y: mix(start.y, end.y, f) - 4 * f * (1 - f) * (0.69 + 0.17 * k),
        z: mix(start.z, end.z, f),
      }
      line(g, m.cable, old, pos, k === 3 ? 0.034 : 0.021)
      old = pos
    }
  }
}
// Follow the negative space between the two overlapping maple silhouettes.
// A rectangular UV crop leaves isolated fragments of red canopy on gold trees.
const mapleSplit = [0.608, 0.608, 0.608, 0.612, 0.595, 0.581, 0.592, 0.559, 0.545, 0.54, 0.532, 0.53, 0.53]
function tree(g, mat, r, s, d, h, height, gold = false, tint = 1) {
  const p = at(s, d, h)
  const width = height * (gold ? 0.93 : 1.22) * (0.88 + 0.34 * r()),
    rot = r() * Math.PI
  const pos = [],
    uv = [],
    col = [],
    ix = []
  const broad = mat.userData.broad
  const center = broad ? (gold ? 0.728 : 0.247) : gold ? 0.765 : 0.246
  const color = new T.Color().setHSL(0.067, 0.26, r() * 0.21 + 0.76).multiplyScalar(tint)
  const n = height > 4 ? 3 : 2
  for (let j = 0; j < n; j++) {
    let a = rot + (j * Math.PI) / n,
      flip = r() > 0.5 ? -1 : 1
    for (let k = 0; k < mapleSplit.length; k++) {
      const t = k / (mapleSplit.length - 1),
        split = (broad ? 0.589 : mapleSplit[k]) + (gold ? 0.004 : -0.004)
      for (const u of gold ? [split, 0.998] : [0.002, split]) {
        const l = ((u - center) * width * flip) / (gold ? 0.441 : 0.591)
        let i = pos.length / 3
        const side = Math.sign(d)
        const safe =
          side * (Math.abs(s - length) < 60 ? 6.45 : 4.65 - 2.7 * clamp((h + t * height - 4) / 3))
        const along = side * (d + l * Math.cos(a - p.a))
        const push = side * Math.max(0, Math.abs(safe) - along)
        pos.push(
          p.x + l * Math.cos(a) + push * Math.cos(p.a),
          p.y + t * height,
          p.z + l * Math.sin(a) + push * Math.sin(p.a),
        )
        uv.push(u, t)
        const b = 0.53 + t * 0.56
        col.push(color.r * b, color.g * b, color.b * b)
        if (k > 0 && i % 2 === 1) ix.push(i - 3, i - 2, i, i - 3, i, i - 1)
      }
    }
  }
  const card = mesh(g, surface(pos, ix, uv, col), mat)
  card.receiveShadow = false
}
// Three cropped cedar silhouettes, staggered through the maple canopy.
function cedar(g, mat, r, s, d, h, H) {
  const p = at(s, d, h)
  const type = Math.floor(r() * 3)
  const axis = [0.165, 0.47, 0.817][type]
  const a0 = r() * Math.PI
  const pt = [],
    uv = [],
    col = [],
    ix = []
  const shade = 0.43 + 0.46 * r()
  for (let j = 0; j < 3; j++) {
    const a = a0 + (j * Math.PI) / 3
    const flip = j === 1 ? -1 : 1
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const border = 0.226 + 0.077 * clamp((t - 0.4) * 2.35)
      const left = [0.025, border, 0.66][type],
        right = [border, 0.66, 0.992][type]
      for (const u of [left, right]) {
        const l = (u - axis) * H * 0.92 * flip
        const k = pt.length / 3
        pt.push(p.x + l * Math.cos(a), p.y + t * H, p.z + l * Math.sin(a))
        uv.push(u, t)
        const f = shade * (0.51 + 0.61 * t)
        col.push(f * 0.82, f * 0.93, f)
        if (i && k % 2) ix.push(k - 3, k - 2, k, k - 3, k, k - 1)
      }
    }
  }
  mesh(g, surface(pt, ix, uv, col), mat).receiveShadow = false
}
function groundType(s) {
  // Inside cut, outside overlook, plus short forest tunnels between overlooks.
  if (weather.summer.value && s < 74) return -1
  if (weather.spring.value && s < 100) return 0
  if (s < 132) return 1
  const near = corners.find((c) => s >= c.start - 27 && s < c.start + c.length + 15)
  return near ? Math.sign(near.degrees) : 0
}
function cutHeight(s, side) {
  if (weather.summer.value && s < 74) return side === 1 ? 0.045 : 0.32 + 1.47 * clamp((s - 29) / 35)
  if (weather.spring.value && s > 16 && s < 78) return 0.025
  const t = groundType(s)
  if (s < 36 && side === 1) return 1.6 + 1.31 * clamp((s - 7) / 20)
  return t === side ? 3.27 + 1.16 * Math.sin(s * 0.064) : t === 0 ? 1.25 : 0.05
}

const buildingSide = (s) => groundType(s) || 1
let frontages = []
// Each bay of the steel truss follows the road grade.
function bridge(g, m, start) {
  const bays = 7,
    w = 6.13,
    h = 6.32
  for (let i = 0; i <= bays; i++) {
    const s = start + i * 8
    line(g, m.gate, at(s, -w, h), at(s, w, h), 0.34, 0.48)
    for (const d of [-1, 1]) {
      const x = d * w
      pole(g, m.gate, s, x, h + 0.24, 0.46)
      pole(g, m.dark, s, x, 0.99, 0.62)
      line(g, m.gate, at(s, x, 4.84), at(s, x * 0.71, h), 0.26)
      line(g, m.light, at(s, x * 0.38, h - 0.27), at(s, x * 0.63, h - 0.27), 0.075)
      for (const y of [1.28, 4.78, h]) pole(g, m.gate, s, x, y + 0.19, 0.54, y - 0.19)
      if (i === bays) continue
      for (const y of [1.25, h]) line(g, m.gate, at(s, x, y), at(s + 8, x, y), 0.29, 0.31)
      line(g, m.gate, at(s, x, i % 2 ? h : 1.25), at(s + 8, x, i % 2 ? 1.25 : h), 0.31)
      line(g, m.gate, at(s, x, h), at(s + 8, -x, h), 0.125)
    }
  }
}
function nearShop(s, side) {
  return frontages.find((shop) => shop.side === side && Math.abs(shop.s - s) < 17)
}

function wallHeight(s, side) {
  let h = 0
  for (let j = -8; j <= 8; j += 4) h += cutHeight(s + j, side)
  const shop = nearShop(s, side)
  return shop ? mix(0.66, h / 5, clamp((Math.abs(s - shop.s) - 8) / 9)) : h / 5
}

export function buildWorld(scene, leafTex, reflection, sky) {
  const m = { ...materialSet(leafTex, reflection), ...details() }
  m.broad.userData.broad = true
  const originalSign = m.sign.map,
    originalStop = m.stop.map
  for (const mat of Object.values(m)) if (!mat.transparent) valleyFog(mat, sky)
  const lot = parkingLot(scene, m, tree, cedar)
  const hedges = new T.Group()
  const small = random(564)
  for (let i = 0; i < 29; i++) {
    const x = -13 + i * 0.93
    if (Math.abs(x) < 3.2) continue
    shrub(hedges, m.brush, small, { x, y: 0, z: -6.32 + small() * 0.31 }, 0.64 + small() * 0.88, i % 3)
  }
  batch(hedges)
  lot.add(hedges)
  const course = new T.Group()
  scene.add(course)
  const tiles = new Map(),
    signSets = new Map()
  let b, sites, background
  function changeCourse() {
    for (const tile of tiles.values())
      if (tile.group) {
        course.remove(tile.group)
        disposeGeometry(tile.group)
      }
    tiles.clear()
    const spring = activeTrack.id === 'fuji-1'
    const summer = activeTrack.id === 'haruna-1'
    weather.spring.value = +spring
    weather.summer.value = +summer
    setPanorama(scene, summer ? leafTex.haruna : sky)
    if (background) {
      scene.remove(background)
      background.geometry.dispose()
      background.material.dispose()
    }
    background = hills(activeTrack, leafTex.canopy)
    scene.add(background)
    m.sign.map = summer ? m.harunaSign.map : spring ? m.fujiSign.map : originalSign
    m.stop.map = summer ? m.harunaStop.map : spring ? m.fujiStop.map : originalStop
    sites = summer
      ? [101, 322, 584, 812, 1203, 1388, 1930, 2171, 2385, 2667, 2946, 3263, 3506, 3891, 4145, 4402]
      : spring
        ? [124, 238, 543, 769, 876, 1237, 1481, 1820, 2114, 2466, 2713, 2968]
        : houses
    frontages = sites.map((s) => ({ s, side: buildingSide(s) }))
    if (!signSets.has(activeTrack.id)) {
      const set = boards(activeTrack)
      for (const mat of Object.values(set)) if (!mat.transparent) valleyFog(mat, sky)
      signSets.set(activeTrack.id, set)
    }
    b = signSets.get(activeTrack.id)
  }
  changeCourse()
  function* build(from) {
    const to = from + 88,
      g = new T.Group(),
      r = random(12374 + from + weather.spring.value * 137 + weather.summer.value * 263)
    const summer = !!weather.summer.value
    const canopy = summer ? m.broad : m.leaves
    const road = new T.Group()
    g.add(road)
    ribbon(
      road,
      m.asphalt,
      from,
      to,
      () =>
        [-W - 0.42, -W + 0.31, -4, -2.5, -0.2, 0.2, 2.5, 4, W - 0.31, W + 0.42].map((l) => [
          l,
          0,
          l / 7,
          Math.abs(l) > 5.5 ? 0.39 : Math.abs(l) > 5 ? 0.78 : 1,
        ]),
      7,
      true,
      1.25,
    )
    for (const d of [-1, 1]) {
      // Narrow concrete drain, bevel and dark seam at the shoulder.
      ribbon(
        g,
        m.zinc,
        from,
        to,
        () => [
          [d * 5.41, 0.012],
          [d * 5.45, 0.066],
          [d * 5.96, 0.066],
          [d * 6.12, 0.009],
        ],
        4,
        true,
      )
      ribbon(
        g,
        m.ground,
        from,
        to,
        (s) => {
          const h = wallHeight(s, d)
          return [
            [d * (W + 0.68 + h * 0.178), h, 0, [0.054, 0.072, 0.013]],
            [d * (W + 1.6 + h * 0.22), h + 0.04, 0, [0.165, 0.11, 0.047]],
            [d * (W + 3.5), h + mix(-2, 0.25, clamp(h * 1.6)), 0, [0.083, 0.099, 0.032]],
            [d * (W + 10), h * 1.73 + mix(-11, -1.2, clamp(h * 1.5)), 0, [0.072, 0.091, 0.027]],
            [d * (W + 18), mix(-25, -12, clamp(h)), 0, [0.044, 0.062, 0.035]],
            [d * (W + 22), -46, 0, [0.044, 0.052, 0.055]],
          ]
        },
        1,
        true,
      )
      ribbon(
        g,
        m.wall,
        from,
        to,
        (s) => {
          const h = wallHeight(s, d)
          return [
            [d * (W + 0.36), -0.28, -0.05, 0.27],
            [d * (W + 0.55), Math.min(0.36, h * 0.7), Math.min(0.36, h * 0.7) / 5, 0.71],
            [d * (W + 0.68 + h * 0.178), h, h / 5, 1],
          ]
        },
        5,
        true,
      )
      // Galvanized roadside W-beam with curled flanges, reflectors and uprights.
      ribbon(
        g,
        m.metal,
        from,
        to,
        () =>
          [
            [0.45, 0.06],
            [0.48, -0.02],
            [0.57, -0.064],
            [0.62, 0.013],
            [0.698, -0.065],
            [0.78, -0.07],
            [0.817, 0.026],
          ].map(([h, off]) => [d * (W + off), h, (h - 0.445) / 0.38]),
        4,
      )
      for (let s = from; s < to; s += 4) {
        // Inset slotted drains break up the concrete gutter.
        if (s % 16 === 0) {
          const drain = at(s, d * 5.48, 0.075)
          const slot = box(g, m.iron, drain.x, drain.y, drain.z, 0.24, 0.019, 0.78)
          slot.rotation.order = 'YXZ'
          slot.rotation.set(-Math.atan(activeTrack.grade(Math.max(0, s))), -drain.a, 0)
          for (let i = -4; i <= 4; i++) {
            const bar = at(s + i * 0.08, d * 5.48, 0.089)
            box(g, m.zinc, bar.x, bar.y, bar.z, 0.221, 0.014, 0.025).rotation.y = -bar.a
          }
        }
        pole(g, m.zinc, s, d * (W + 0.12), 0.838, 0.134)
        pole(g, m.dark, s, d * (W + 0.12), 0.144, 0.245, 0.068)
        for (const h of [0.51, 0.728]) {
          const q = at(s, d * (W - 0.073), h)
          const bolt = mesh(g, new T.CylinderGeometry(0.026, 0.026, 0.032, 7), m.zinc, q.x, q.y, q.z, false)
          bolt.rotation.order = 'YXZ'
          bolt.rotation.set(0, -q.a, Math.PI / 2)
        }
        if (s % 8 === 0) {
          pole(g, m.post, s, d * (W + 0.09), 1.056, 0.058, 0.799)
          const q = at(s, d * (W + 0.09), 1.092)
          for (const [radius, material, offset] of [
            [0.093, m.dark, 0],
            [0.076, m.reflector, 0.026],
          ]) {
            const cap = mesh(
              g,
              new T.CylinderGeometry(radius, radius, 0.025, 16),
              material,
              q.x - Math.sin(q.a) * offset,
              q.y,
              q.z + Math.cos(q.a) * offset,
              false,
            )
            cap.rotation.order = 'YXZ'
            cap.rotation.set(Math.PI / 2, -q.a - d * 0.3, 0)
          }
        }
      }
      yield
      // Varied heights and density leave long views on the open side.
      for (let s = from; s < to; s += 3 + r() * 4.2) {
        if (
          s < (summer ? 65 : weather.spring.value ? 76 : 42) ||
          Math.abs(s - length) < 17 ||
          nearShop(s, d)
        )
          continue
        const high = wallHeight(s, d)
        const forest = high > 0.73
        if (forest || r() < 0.51)
          tree(
            g,
            !summer && Math.sin(s * 0.049 + d) > 0.78 ? m.broad : canopy,
            r,
            s,
            d * (7.9 + r() * 2.6),
            high - (forest ? 1.14 : 5.4),
            forest ? 6 + r() * 6.2 : 3 + r() * 4,
            r() < 0.38,
            0.68 + r() * 0.43,
          )
        if (forest)
          tree(
            g,
            !summer && Math.sin(s * 0.049 + d) > 0.78 ? m.broad : canopy,
            r,
            s + 1,
            d * (11.5 + r() * 3.25),
            high - 2.25,
            7 + r() * 11,
            r() > 0.47,
            0.54 + r() * 0.45,
          )
      }
      const ridge = random(902 + from + d)
      for (let s = Math.max(9, from); s < to; s += 2.7 + ridge() * 6.4) {
        const h = wallHeight(s, d)
        if (summer && s < 60) continue
        if (nearShop(s, d)) {
          cedar(g, m.fir, ridge, s, d * (17 + ridge() * 5), -4, 12 + ridge() * 8)
          continue
        }
        if (h < 0.73) {
          if (s > 67 && ridge() > 0.57)
            cedar(g, m.fir, ridge, s, d * (11 + ridge() * 7), -12 - ridge() * 4, 11 + ridge() * 7)
        } else if (Math.abs(s - length) > 12) {
          const dense = Math.sin(0.014 * s) > 0.36
          cedar(g, m.fir, ridge, s, d * (11.3 + ridge() * 3.7), h - 2.78, 11 + ridge() * 11)
          if (dense) cedar(g, m.fir, ridge, s, d * (8.1 + ridge() * 2), h - 1.22, 9 + ridge() * 6)
        }
      }
      // Plant the shoulder in clumps. Break the smooth cut bank with
      // fractured stone faces and keep the crest open toward the valley.
      const verge = random(725 + from + d * 61)
      for (let s = from; s < to; s += 0.78 + verge() * 1.43) {
        if (nearShop(s, d) || Math.abs(s - length) < 11) continue
        const h = wallHeight(s, d),
          high = h > 0.6
        if ((high || verge() > 0.26) && !(weather.spring.value && s > 16 && s < 78)) {
          const size = (0.53 + verge() * 0.92) * (high ? 1.36 : 0.82)
          const kind = verge() < (summer ? 0.65 : 0.37) ? 0 : verge() > 0.51 ? 1 : 2
          shrub(g, m.brush, verge, at(s, d * (6.66 + h * 0.23 + verge() * 0.73), h - 0.07), size, kind)
          if (high && verge() > 0.68)
            shrub(g, m.brush, verge, at(s, d * 6.08, 0.055), 0.37 + verge() * 0.55, 0)
        }
      }
      for (let s = from; s < to; s += 4.6 + verge() * 3.8) {
        if (nearShop(s, d)) continue
        const h = wallHeight(s, d)
        if (h < 1.25) continue
        const p = at(s, d * (9.4 + 0.23 * h), h + 0.06)
        const rock = new T.IcosahedronGeometry(1, 1)
        const v = rock.attributes.position,
          col = []
        for (let i = 0; i < v.count; i++) {
          const x = v.getX(i),
            y = v.getY(i),
            z = v.getZ(i)
          const rough = 0.94 + 0.15 * Math.sin(x * 9 + y * 7.1 + z * 3.1)
          v.setXYZ(i, x * rough, y * rough, z * rough)
          const t = 0.57 + 0.31 * y
          col.push(t, t * 1.1, t * 0.97)
        }
        rock.computeVertexNormals()
        rock.setAttribute('color', new T.Float32BufferAttribute(col, 3))
        const face = mesh(g, rock, m.basalt, p.x, p.y, p.z)
        face.rotation.set(0.24, -p.a, 0.18 * d)
        face.scale.set(1.7, (summer ? 1.9 : 1.02) + verge() * 1.79, 3.5 + verge() * 2)
      }
      yield
      const flora = random(236 + from + d)
      for (let s = Math.max(6, from); s < to; s += 1 + flora() * 1.9) {
        const high = wallHeight(s, d)
        if (nearShop(s, d)) continue
        if (high > 0.5)
          tree(
            g,
            !summer && Math.sin(s * 0.049 + d) > 0.78 ? m.broad : canopy,
            flora,
            s,
            d * (W + 1.65 + flora()),
            high - 0.51,
            1.15 + flora() * 1.93,
            flora() > 0.47,
            0.28 + flora() * 0.31,
          )
        else if (s > 29)
          tree(
            g,
            !summer && Math.sin(s * 0.049 + d) > 0.78 ? m.broad : canopy,
            flora,
            s,
            d * (W + 3.1 + flora() * 4),
            -6,
            4.8 + flora() * 2.48,
            flora() > 0.51,
            0.32 + flora() * 0.46,
          )
      }
      yield
      // Bushes, grasses and maple litter
      const pos = [],
        ix = [],
        col = []
      for (let i = 0; i < 2280; i++) {
        if (i === 1140) yield
        const s = from + r() * 88,
          k = i % 3 === 0,
          off = d * (k ? W - 0.25 - r() ** 5 * 3.38 : W + 0.1 + r() * 0.49)
        const p = at(s, off, k ? 0.018 : 0),
          w = k ? 0.015 + r() * 0.035 : 0.009 + r() * 0.021,
          h = k ? 0.007 : 0.08 + r() * 0.61
        const color = new T.Color().setHSL(
          k ? 0.01 + r() * 0.104 : 0.066 + r() * 0.166,
          k ? 0.86 : 0.49,
          k ? 0.205 + r() * 0.36 : 0.11 + r() * 0.21,
        )
        const n = pos.length / 3
        if (k) {
          if (summer) color.setHSL(0.17 + 0.14 * r(), 0.42, 0.19 + r() * 0.22)
          if (weather.spring.value) color.setHSL(0.96, 0.67, 0.63 + 0.26 * r())
          // Lobed maple litter with a folded ridge and varying orientations.
          const a = r() * tau
          pos.push(p.x, p.y + h, p.z)
          col.push(color.r * 0.43, color.g * 0.43, color.b * 0.43)
          for (let j = 0; j < 10; j++) {
            const theta = a + (j * tau) / 10,
              L = j % 2 ? w * 0.49 : w * (1 + r() * 0.38)
            pos.push(p.x + L * Math.cos(theta), p.y, p.z + L * Math.sin(theta))
            col.push(color.r, color.g, color.b)
            ix.push(n, n + j + 1, n + ((j + 1) % 10) + 1)
          }
        } else {
          pos.push(p.x - w, p.y, p.z - w, p.x + w, p.y, p.z - w, p.x + (r() - 0.5) * 0.29, p.y + h, p.z + w)
          ix.push(n, n + 1, n + 2)
          for (let shade of [0.18, 0.22, 1]) col.push(color.r * shade, color.g * shade, color.b * shade)
        }
      }
      const grass = mesh(g, surface(pos, ix, null, col), m.ground, 0, 0, 0, false)
      grass.receiveShadow = true
      grass.layers.set(1)
      yield
    }
    for (let s = from; s < to; s += 8) {
      if (Math.abs(at(s).k) > 0.016)
        for (const d of [-1, 1])
          ribbon(
            road,
            m.white,
            s,
            s + 3,
            () => [
              [d * 4.36 - 0.087, 0.011],
              [d * 4.36 + 0.087, 0.011],
            ],
            1,
            true,
          )
    }
    for (let s = Math.ceil((from - 6) / 33) * 33 + 6; s < to; s += 33)
      if (s > 80 || (!weather.spring.value && !summer)) utility(g, m, s, 6.22)
    for (const c of corners) {
      let side = Math.sign(c.degrees)
      for (let s = c.start + 20; s < c.start + c.length; s += c.radius < 45 ? 9 : 14) {
        if (s < from || s >= to) continue
        pole(g, m.dark, s + 0.12, -side * (W + 0.08), 1.79)
        panel(g, side > 0 ? b.right : b.left, s, -side * W, 1.54, 0.77, 0.83, 0.29 * side)
      }
      const pre = c.start - 18
      if (pre >= from && pre < to && pre > 0) {
        if (c.radius < 47) {
          const mirror = at(pre + 7, side * 6.12, 2.6)
          pole(g, m.rim, pre + 7, side * 6.12, 2.68, 0.086)
          const bezel = mesh(
            g,
            new T.CylinderGeometry(0.484, 0.484, 0.096, 22),
            m.rim,
            mirror.x,
            mirror.y,
            mirror.z,
          )
          bezel.rotation.order = 'YXZ'
          bezel.rotation.set(Math.PI / 2, -mirror.a - side * 0.31, 0)
          const glass = mesh(g, new T.SphereGeometry(0.439, 20, 10), m.mirror, mirror.x, mirror.y, mirror.z)
          glass.scale.z = 0.142
          glass.position.z += 0.065
          glass.rotation.y = -mirror.a - side * 0.31
        }
        pole(g, m.metal, pre, -5.85, 2.66)
        panel(g, b.warning, pre - 0.1, -5.85, 2.43, 1.21 * side, 1.21)
        panel(g, b.speed, pre - 0.1, -5.85, 1.49, 0.72, 0.72)
      }
      // Prior runs leave paired rubber traces from the outside to the apex.
      const lo = Math.max(from, c.start - 8),
        hi = Math.min(to, c.start + c.length + 10)
      if (hi > lo)
        for (let t = 0; t < 3; t++)
          for (let d of [-1, 1]) {
            ribbon(
              road,
              m.skid,
              lo,
              hi,
              (s) => {
                const f = (s - c.start) / c.length
                const off =
                  side * (-2.9 + t * 0.97 + Math.sin(f * 3.22) * 3.25) +
                  d * 0.798 +
                  0.25 * Math.sin(s * 0.108 + t)
                return [
                  [off - 0.119, 0.013],
                  [off + 0.119, 0.013],
                ]
              },
              1,
              true,
            )
          }
    }
    if (weather.spring.value) {
      for (const s of [20, corners[6].start - 96, corners[13].start - 83])
        if (s >= from && s < to) bridge(g, m, s)
    }
    if (from === 0) {
      tree(g, canopy, r, 1, -10.55, -0.4, 9.35, false, 1.07)
      const hillside = random(54)
      cedar(g, m.fir, hillside, 6, -11, -9, 11.8)
      cedar(g, m.fir, hillside, 14, -13, -11, 12)
      if (!summer) {
        cedar(g, m.fir, hillside, 19, 12, 1.04, 15)
        cedar(g, m.fir, hillside, 23, 15, 1.04, 12)
      } else ropeway(g, m)
      tree(g, canopy, hillside, 11, -11.76, -6.82, 7.6, true, 0.86)
      tree(g, canopy, hillside, 18, -10.12, -5.94, 6.32, false, 0.94)
      if (!summer) {
        tree(g, canopy, r, 9, 10, 1.62, 10.2, false, 1.15)
        tree(g, canopy, r, 40, 10.33, 1.4, 10.3, true, 1.12)
      } else {
        tree(g, canopy, r, 16, -9, 0.2, 11, true, 0.97)
        cedar(g, m.fir, hillside, 21, -14, -1, 14)
      }
      pole(g, m.metal, 9, -5.97, 3.52)
      panel(g, b.speed, 8.92, -5.97, 3.22, 1.018, 1.018, 0.15)
      panel(g, b.route, 8.92, -5.97, 2.127, 1.04, 0.999, 0.15)
      pole(g, m.metal, 17, 6.01, 4.33, 0.119)
      panel(g, b.town, 16.91, 5.16, 4.02, 3.25, 1.42, -0.167)
    }
    for (let s of summer
      ? [182, 612, 1024, 1263, 2132, 2733, 2978, 3550, 4055, 4358]
      : [114, 380, 843, 1285, 1579, 1995, 2550, 3073, 3462]) {
      if (s >= from && s < to) {
        const d = groundType(s) || 1
        torii(g, m, s, d * 8.4, 1.98)
      }
    }
    if (length >= from && length < to) {
      for (let d of [-1, 1]) pole(g, m.gate, length, 5.78 * d, 6.5, 0.38)
      panel(g, b.finish, length, 0, 5.72, 12.24, 1.53)
    }
    roadside(g, m, from, wallHeight, buildingSide, sites)
    yield
    yield* batchGroups(g)
    yield* batchGroups(road)
    for (const o of g.children) if (o.material === m.ground || o.material === m.wall) o.layers.set(1)
    for (const o of road.children) o.layers.set(1)
    return g
  }
  // Build a section beyond the visible route in small slices. Finish any
  // outstanding work synchronously before a section enters the camera range.
  function prepare(from, visible) {
    let tile = tiles.get(from)
    if (!tile) {
      tile = { job: build(from), group: null }
      tiles.set(from, tile)
    }
    if (tile.job) {
      const deadline = performance.now() + 1
      do {
        const part = tile.job.next()
        if (part.done) {
          tile.job = null
          tile.group = part.value
          course.add(tile.group)
        }
      } while (tile.job && (visible || performance.now() < deadline))
    }
    if (tile.group) tile.group.visible = visible
  }
  return { lot, course, populate, changeCourse }
  function populate(s) {
    const base = Math.floor(s / 88) * 88
    for (const [start, tile] of tiles) {
      if (start >= base - 88 && start <= base + 352) continue
      // Keep the opening in memory for immediate restarts.
      if (start <= 264) {
        if (tile.group) tile.group.visible = false
        continue
      }
      if (tile.group) {
        course.remove(tile.group)
        disposeGeometry(tile.group)
      }
      tiles.delete(start)
    }
    for (let i = base - 88; i <= Math.min(base + 264, length + 88); i += 88) prepare(i, true)
    if (base + 352 <= length + 88) prepare(base + 352, false)
  }
}
