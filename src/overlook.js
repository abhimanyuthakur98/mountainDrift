import { T, mesh, paint, basic, texture, box, cylinder, beam, batch, glow, surface } from './mesh.js'
import { facades, gallery, gable, toro, storehouse } from './architecture.js'
import { random, at, activeTrack } from './drive.js'

function placard(word, bg, fg, vertical = false) {
  const map = texture(vertical ? 192 : 768, vertical ? 768 : 192, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.textAlign = 'center'
    c.fillStyle = fg
    c.font = 'bold 135px "Yu Gothic",sans-serif'
    if (vertical) [...word].forEach((ch, i) => c.fillText(ch, 96, 153 + 184 * i))
    else c.fillText(word, 384, 144)
  })
  return basic(0xffffff, { map })
}
function drinks() {
  const rand = random(31)
  const map = texture(384, 640, (c, w, h) => {
    c.fillStyle = '#efedea'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#231e20'
    c.fillRect(12, 10, 360, 318)
    for (let i = 0; i < 3; i++) {
      const y = i * 102 + 13
      const gradient = c.createLinearGradient(0, y, 0, y + 97)
      gradient.addColorStop(0, '#a1cae9')
      gradient.addColorStop(0.17, '#f8ffff')
      gradient.addColorStop(1, '#a6c1d3')
      c.fillStyle = gradient
      c.fillRect(16, y, 352, 96)
      for (let j = 0; j < 10; j++) {
        const x = 21 + 35 * j
        c.fillStyle = ['#b61820', '#ffcc45', '#1b5d94', '#27522d', '#f9eeee', '#121725'][
          Math.floor(rand() * 6)
        ]
        c.fillRect(x, y + 23, 26, 42)
        c.fillRect(x + 5, y + 17, 16, 6)
        c.fillStyle = '#fff9'
        c.fillRect(x + 3, y + 23, 4, 41)
        c.fillRect(x + 6, y + 36, 18, 8)
        c.fillStyle = '#193b69'
        c.fillRect(x, y + 70, 28, 13)
        c.fillStyle = '#7fffff'
        c.fillRect(x + 7, y + 74, 14, 4)
      }
    }
    c.fillStyle = '#c32620'
    c.fillRect(8, 346, 372, 93)
    c.fillStyle = '#ffe5c0'
    c.font = 'italic 800 61px Race'
    c.fillText('SODA', 19, 412)
    c.fillStyle = '#272630'
    c.fillRect(250, 354, 117, 75)
    c.fillRect(45, 509, 294, 69)
    c.fillStyle = '#999'
    c.fillRect(50, 514, 284, 14)
    c.fillStyle = '#73ffb2'
    c.fillRect(264, 369, 71, 18)
  })
  return paint(0xffffff, 0.39, 0.04, { map, emissive: 0xc7dbfc, emissiveMap: map, emissiveIntensity: 0.8 })
}

export function details() {
  return {
    ...facades(),
    eave: paint(0x281919, 0.78),
    tile: paint(0x30303a, 0.36, 0.31),
    plaster: paint(0xe0c5a1, 0.87),
    sill: paint(0x746e65, 0.9),
    cloth: paint(0x18284a, 0.92),
    machine: paint(0xb20c0d, 0.29, 0.31),
    sales: drinks(),
    paper: paint(0xffdab2, 0.7, 0, { emissive: 0xff953c, emissiveIntensity: 0.76 }),
    inn: placard('山の宿', '#452e23', '#ffe3b3'),
    parking: basic(0xffffff, {
      map: texture(256, 256, (c) => {
        c.fillStyle = '#1852a0'
        c.fillRect(0, 0, 256, 256)
        c.fillStyle = '#fff'
        c.font = 'bold 232px Arial'
        c.fillText('P', 50, 211)
      }),
    }),
    harunaSign: placard('榛 名 茶 屋', '#112c2e', '#ffedb1'),
    harunaStop: placard('榛名山', '#f4f2d8', '#2b4638'),
    fujiSign: placard('富 士 茶 屋', '#321824', '#ffe3b6'),
    fujiStop: placard('富士の稜線', '#fff4da', '#343955'),
    sign: placard('箱 根 茶 屋', '#391d18', '#ffdd97'),
    stop: placard('箱根峠', '#fdf3ce', '#273347'),
    bus: basic(0xffffff, {
      alphaTest: 0.5,
      map: texture(256, 256, (c) => {
        c.fillStyle = '#ff4822'
        c.beginPath()
        c.arc(128, 128, 125, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#fffbe6'
        c.fillRect(12, 92, 232, 76)
        c.font = 'bold 55px Arial'
        c.fillText('BUS', 68, 150)
      }),
    }),
    shop: placard('峠のそば', '#f5dfbc', '#40211a'),
    flag: placard('営業中', '#9e1d14', '#ffead6', true),
    light: basic(0xffd99a),
    grass: paint(0xffffff, 0.88, 0, { side: T.DoubleSide, vertexColors: true }),
    aura: basic(0xff9d32, {
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      map: glow(),
      opacity: 0.56,
    }),
  }
}

// Bake the alignment into the same per-material batches as the road furniture.
function place(group, maker, x, y, z, angle = 0, scale = 1) {
  const temp = new T.Group()
  maker(temp)
  const rot = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle)
  for (const obj of [...temp.children]) {
    obj.position
      .multiplyScalar(scale)
      .applyQuaternion(rot)
      .add(new T.Vector3(x, y, z))
    obj.quaternion.premultiply(rot)
    obj.scale.multiplyScalar(scale)
    group.add(obj)
  }
}
function panel(g, mat, x, y, z, w, h) {
  return mesh(g, new T.PlaneGeometry(w, h), mat, x, y, z, false)
}

function teaHouse(g, m, shop = false, inn = false) {
  const rise = inn ? 2.5 : 0
  if (inn) gallery(g, m)
  for (let i = 0; i < 2; i++)
    box(g, m.sill, 0, 0.04 + 0.093 * i, 3.55 - i * 0.31, 3.67 - i * 0.41, 0.182, 0.398)
  for (const side of [-1, 1]) toro(g, m, side * 2.62, 3.36)
  box(g, m.sill, 0, -0.85, 0, 8, 2, 4.74)
  box(g, m.plaster, 0, 1.61, 0, 7.8, 3.12, 4.42)
  box(g, m.wood, 0, 0.19, 2.51, 8.35, 0.17, 1.21)
  box(g, m.eave, 0, 1.4, 2.25, 7.79, 2.48, 0.12)
  for (let i = -3; i <= 3; i++) {
    const x = 1.064 * i
    box(g, m.paper, x, 1.48, 2.336, 0.963, 1.7, 0.064)
    for (let j = -2; j <= 2; j++) box(g, m.wood, x + j * 0.169, 1.5, 2.382, 0.028, 1.84, 0.052)
    for (let j = -2; j <= 2; j++) box(g, m.eave, x, 1.5 + j * 0.311, 2.394, 1, 0.03, 0.039)
    box(g, m.wood, x, 0.49, 2.387, 0.952, 0.36, 0.09)
    if (Math.abs(i) < 2)
      box(g, inn ? m.bath : shop ? m.soba : m.tea, x, 1.91, 2.687, 1.01, 0.83, 0.046).rotation.x =
        -0.08 + i * 0.057
  }
  for (let i = -4; i <= 4; i++) box(g, m.eave, i * 0.969, 1.63, 2.45, 0.115, 3.06, 0.13)
  for (const d of [-1, 1]) {
    box(g, m.eave, 0, 2.63, d * 2.435, 8.57, 0.205, 0.23)
    box(g, m.wood, d * 3.79, 1.48, 2.886, 0.178, 2.79, 0.18)
    // Timber end wall and a pair of shoji panels on the gable.
    for (const z of [-1.93, 0, 1.93]) box(g, m.eave, 3.93 * d, 1.58, z, 0.097, 3.02, 0.096)
    for (const z of [-0.969, 0.969]) {
      box(g, m.eave, 3.918 * d, 1.63, z, 0.065, 1.434, 1.325)
      box(g, m.paper, 3.952 * d, 1.63, z, 0.038, 1.306, 1.205)
      for (let i = -2; i <= 2; i++) box(g, m.wood, 3.98 * d, 1.63, z + 0.219 * i, 0.049, 1.332, 0.036)
      for (let i = -1; i <= 1; i++) box(g, m.eave, 3.98 * d, 1.63 + i * 0.34, z, 0.052, 0.043, 1.24)
    }
    for (let y = 0.22; y < 0.94; y += 0.172) box(g, m.wood, 3.928 * d, y, 0, 0.065, 0.158, 4.43)
    // Tiled pitched roof with exposed rafters, verge trim and capped ridge.
    gable(g, m, d * 3.9, rise)
    const slope = d * 0.374
    box(g, m.eave, 0, rise + 3.301, d * 1.55, 8.76, 0.21, 3.52).rotation.x = slope
    box(g, m.tile, 0, rise + 3.45, d * 1.55, 8.9, 0.152, 3.56).rotation.x = slope
    for (let x = -4.32; x <= 4.33; x += 0.27) {
      box(g, m.tile, x, rise + 3.542, d * 1.55, 0.103, 0.093, 3.57).rotation.x = slope
      box(g, m.wood, x, rise + 2.66, d * 2.85, 0.092, 0.124, 0.687).rotation.x = slope
    }
    box(g, m.tile, 0, rise + 2.85, d * 3.25, 9, 0.18, 0.17)
    for (let i = 0; i < 3; i++) {
      const x = d * (1.84 + i * 0.795)
      const lamp = mesh(g, new T.SphereGeometry(0.221, 16, 12), m.lantern, x, 2.013, 2.926)
      lamp.scale.y = 1.38
      for (const h of [1.72, 2.31]) cylinder(g, m.eave, x, h, 2.926, 0.117, 0.058, 12)
      box(g, m.eave, x, 2.472, 2.926, 0.023, 0.33, 0.023)
      panel(g, m.aura, x, 2.01, 3.18, 1.12, 1.36)
    }
  }
  box(g, m.tile, 0, rise + 4.147, 0, 9.15, 0.28, 0.345)
  box(g, m.eave, 0, 2.433, 3.337, 2.987, 0.718, 0.21)
  panel(g, inn ? m.inn : shop ? m.shop : m.sign, 0, 2.433, 3.455, 2.867, 0.644)
  cylinder(g, m.sill, 4.56, 1.32, 2.97, 0.037, 3.18)
  panel(g, m.flag, 4.89, 1.63, 2.97, 0.62, 2.34)
}

function machine(g, m) {
  box(g, m.machine, 0, 0.99, 0, 1.189, 1.947, 0.71)
  panel(g, m.sales, 0, 1, 0.36, 1.093, 1.82)
  for (const d of [-1, 1]) box(g, m.eave, d * 0.462, 0.036, 0, 0.15, 0.113, 0.667)
}

function lamp(g, m) {
  cylinder(g, m.tile, 0, 3.87, 0, 0.088, 8.44)
  cylinder(g, m.sill, 0, 0.29, 0, 0.172, 1)
  beam(g, m.tile, [0, 7.35, 0], [-1.65, 8.3, 0], 0.104)
  beam(g, m.tile, [-1.65, 8.3, 0], [-2.97, 8.3, 0], 0.11)
  box(g, m.tile, -2.74, 8.23, 0, 0.98, 0.18, 0.414)
  box(g, m.light, -2.74, 8.12, 0, 0.891, 0.055, 0.386)
  panel(g, m.aura, -2.74, 8.103, 0.258, 3.14, 2)
}

// Each spray of susuki has a curved blade and a pale, seeded plume.
function meadow(g, m, r, sites) {
  const pos = [],
    idx = [],
    colors = []
  for (const { x, y, z } of sites) {
    for (let i = 0; i < 23; i++) {
      const a = r() * 6.28,
        h = 0.27 + r() * 0.73,
        w = 0.017 + r() * 0.023
      const l = Math.cos(a),
        b = Math.sin(a),
        plume = i % 6 === 0
      for (let j = 0; j < 4; j++) {
        const k = pos.length / 3
        const t = [0, 0.5, 0.78, 1][j],
          bend = t * t * (plume ? 0.22 : 0.51)
        const side = w * (plume ? [0.16, 0.13, 0.77, 0][j] : 1 - t)
        const tint =
          plume && j >= 2 ? [0.77, 0.65, 0.36] : [0.059 + t * 0.215, 0.059 + t * 0.22, 0.009 + t * 0.045]
        for (const d of [-1, 1]) {
          pos.push(x + b * bend + l * side * d, y + t * h * (plume ? 1.52 : 1), z + l * bend - b * side * d)
          colors.push(...tint)
        }
        if (j) idx.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
  }
  mesh(g, surface(pos, idx, null, colors), m.grass, 0, 0, 0, false)
}

// Lay out the buildings and the cuttings together so trees never grow
// through a roof. Lower the retaining wall along each shop frontage.
export const houses = [
  28, 142, 303, 486, 705, 912, 1095, 1474, 1666, 1848, 2079, 2309, 2461, 2737, 2944, 3186, 3440, 3542,
]

function shelter(g, m) {
  box(g, m.sill, 0, -0.55, 0, 5.1, 1.22, 2.635)
  box(g, m.wood, 0, 1.26, -0.872, 4.38, 2.49, 0.093)
  for (const d of [-1, 1]) {
    for (const x of [-1.95, 1.95]) box(g, m.eave, x, 1.209, d * 0.89, 0.14, 2.52, 0.14)
    box(g, m.tile, 0, 2.695, d * 0.762, 5.07, 0.187, 1.66).rotation.x = d * 0.316
    for (let x = -2.45; x <= 2.45; x += 0.305)
      box(g, m.tile, x, 2.806, d * 0.754, 0.066, 0.061, 1.66).rotation.x = d * 0.316
    box(g, m.eave, d * 1.43, 0.303, -0.05, 0.17, 0.48, 0.56)
  }
  for (let i = -1; i < 2; i++) box(g, m.wood, 0, 0.553, i * 0.184, 3.5, 0.09, 0.151)
  box(g, m.light, 0, 2.43, 0.202, 2.121, 0.056, 0.138)
  box(g, m.eave, 0, 3.005, 0, 5.2, 0.19, 0.28)
  for (let i = -9; i <= 9; i++) box(g, m.eave, i * 0.216, 1.238, -0.802, 0.038, 2.477, 0.064)
  for (const side of [-1, 1]) {
    beam(g, m.wood, [side * 1.94, 1.71, 0.86], [side * 1.31, 2.39, 0.86], 0.103)
    for (let i = 0; i < 5; i++) box(g, m.wood, side * 1.97, 0.82, (i - 2) * 0.34, 0.071, 1.53, 0.061)
    box(g, m.wood, side * 1.97, 1.573, 0, 0.096, 0.087, 1.875)
    box(g, m.eave, side * 1.512, 1.52, -0.754, 0.509, 0.811, 0.119)
    panel(g, m.timetable, side * 1.512, 1.52, -0.684, 0.471, 0.76)
  }
  box(g, m.eave, 0, 1.72, -0.753, 2.37, 0.747, 0.105)
  panel(g, m.stop, 0, 1.72, -0.691, 2.24, 0.624)
  cylinder(g, m.zinc, 2.784, 1.143, 1, 0.044, 2.526)
  panel(g, m.bus, 2.784, 2.23, 1.055, 0.842, 0.842)
}

export function roadside(g, m, from, wallHeight, buildingSide, sitesAlongRoad = houses) {
  const r = random(681 + from)
  for (const s of sitesAlongRoad) {
    if (s < from || s >= from + 88) continue
    const side = buildingSide(s)
    const index = sitesAlongRoad.indexOf(s)
    const isStop = index % 3 === 1
    const inn = index % 6 === 0
    const kura = index % 6 === 3
    const soba = (index % 6 === 2) !== (activeTrack.id === 'haruna-1')
    const p = at(s, side * (isStop ? 8.62 : 10.96), wallHeight(s, side) + 0.12)
    place(
      g,
      (c) => {
        if (isStop) shelter(c, m)
        else if (kura) storehouse(c, m)
        else teaHouse(c, m, soba, inn)
      },
      p.x,
      p.y,
      p.z,
      -p.a - side * 1.221,
      isStop ? 1 : 0.955,
    )
    const v = at(s - 5.92, side * 7.91, wallHeight(s - 5.92, side))
    if (s % 3 !== 0) place(g, (c) => machine(c, m), v.x, v.y, v.z, -v.a - side * 0.91)
  }
  for (let s = from + 13; s < from + 88; s += 44) {
    const p = at(s, 6.04)
    place(g, (c) => lamp(c, m), p.x, p.y, p.z, -p.a)
  }
  const sites = []
  for (let j = 0; j < 69; j++) {
    const s = from + 88 * r(),
      side = j % 2 ? -1 : 1
    const h = wallHeight(s, side)
    if (sitesAlongRoad.some((shop) => Math.abs(shop - s) < 7 && side === buildingSide(shop))) continue
    sites.push(at(s, side * (6.53 + h * 0.19 + r() * 0.56), h - 0.085))
  }
  meadow(g, m, r, sites)
}

export function parkingLot(scene, m, tree, cedar) {
  const lot = new T.Group()
  scene.add(lot)
  const r = random(827)
  const floor = new T.PlaneGeometry(52, 42)
  floor.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3))
  const uv = floor.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, ((uv.getX(i) - 0.5) * 52) / 7, ((0.5 - uv.getY(i)) * 42) / 7)
  const slab = mesh(lot, floor, m.asphalt, 0, 0, 0, false)
  slab.rotation.x = -Math.PI / 2
  slab.receiveShadow = true
  slab.layers.set(1)
  for (let x = -22; x <= 22; x += 1.875) {
    box(lot, m.sill, x, 0.077, -6.72, 1.86, 0.154, 0.39)
    box(lot, m.wood, x, 0.54, -6.813, 0.152, 1.076, 0.152)
    box(lot, m.eave, x, 1.064, -6.813, 0.17, 0.06, 0.17)
  }
  for (const h of [0.461, 0.945]) box(lot, m.wood, 0, h, -6.81, 46, 0.116, 0.13)
  place(lot, (c) => teaHouse(c, m), 7.395, 0, -8.396, -0.483)
  place(lot, (c) => machine(c, m), 2.895, 0, -5.76, -0.32)
  place(lot, (c) => lamp(c, m), -4.59, 0, -3.53, Math.PI)
  for (const x of [-7.5, -1.049]) {
    cylinder(lot, m.zinc, x, 0.91, -6.21, 0.04, 1.82)
    box(lot, m.post, x, 1.84, -6.146, 0.658, 0.675, 0.041)
    // Square sign painted separately from the long shop fascias.
    panel(lot, m.parking, x, 1.84, -6.117, 0.586, 0.608)
  }
  for (const [s, d, h, H, gold] of [
    [3, -6.54, -0.3, 9.9, false],
    [6, -8.31, -0.9, 10.18, true],
    [12, 8.7, -2.2, 12.6, false],
    [11, 11, -0.22, 14.3, true],
    [4, -4.8, -0.19, 1.65, true],
  ]) {
    tree(lot, r, s, d, h, H, gold)
  }
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 ? 1 : -1) * (4.8 + 12 * r())
    cedar(lot, r, 11 + 17 * r(), x, -10, 9 + 10 * r())
  }
  const tufts = Array.from({ length: 120 }, () => ({ x: 16 * r() - 9, y: 0.05, z: -6.68 + r() * 0.41 }))
  meadow(lot, m, r, tufts)
  // Windblown leaves collect along the curb and across bays.
  for (let i = 0; i < 306; i++) {
    const x = r() * 14 - 7,
      z = r() * 13 - 6.4
    const leaf = box(lot, i % 3 ? m.gate : m.yellow, x, 0.009, z, 0.038, 0.005, 0.088)
    leaf.rotation.set(r() * 0.22, r() * 6.28, r() * 0.15)
  }
  const bounce = new T.PointLight(0xff9c56, 21, 8.75, 2)
  bounce.position.set(4.58, 2.23, -2.95)
  const key = new T.PointLight(0xe1eeff, 11.4, 9.75, 2)
  key.position.set(1.18, 4.07, 3.535)
  lot.add(bounce, key)
  batch(lot)
  return lot
}
