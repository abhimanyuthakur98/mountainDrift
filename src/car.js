import { T, paint, basic, texture, mesh, box, cylinder, beam, batch, surface, glow } from './mesh.js'
import { nose, exhaust } from './front.js'
import { wheels } from './wheels.js'
import { lacquer, tail, line, sheet } from './coachwork.js'
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js'

export function skyline(probe) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const pearl = lacquer(probe)
  const carbon = paint(0x151820, 0.33, 0.35)
  const chrome = paint(0xe3e2dc, 0.215, 0.91)
  const alloy = paint(0x838483, 0.28, 0.83),
    black = paint(0x080a11, 0.55)
  const glass = lacquer(probe, true)
  const tint = lacquer(probe, true)
  tint.transparent = true
  tint.opacity = 0.67
  tint.depthWrite = false
  tint.forceSinglePass = true
  const seam = paint(0x33323a, 0.47)
  const red = paint(0x750309, 0.28, 0.32, { emissive: 0x900004, emissiveIntensity: 0.4 })
  const tailGlow = glow()
  function round(mat, x, y, z, w, h, d, r = 0.024) {
    return mesh(body, new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z)
  }
  function disk(mat, x, y, z, r, depth = 0.012) {
    let o = cylinder(body, mat, x, y, z, r, depth, 48)
    o.rotation.x = Math.PI / 2
    return o
  }
  function loop(mat, x, y, z, r, tube) {
    return mesh(body, new T.TorusGeometry(r, tube, 8, 44), mat, x, y, z)
  }
  function patch(mat, pts) {
    mat.side = T.DoubleSide
    return mesh(body, surface(pts.flat(), [0, 1, 2, 0, 2, 3]), mat)
  }
  function label(x, y, z, w, h, draw) {
    const map = texture(512, Math.round((512 * h) / w), draw)
    return mesh(
      body,
      new T.PlaneGeometry(w, h),
      basic(0xffffff, { map, transparent: true }),
      x,
      y,
      z,
      false,
    )
  }
  // Loft a softly creased shoulder, flared over the two axles.
  let pts = [],
    idx = []
  const axles = [-1.345, 1.317]
  const tireArch = (z) => Math.min(...axles.map((a) => Math.abs(z - a)))
  const width = (z) =>
    0.906 +
    0.055 * Math.exp(-(tireArch(z) ** 2) / 0.32) -
    0.019 * Math.max(0, (Math.abs(z) - 1.84) * 2) ** 2
  const belt = (z) => 1.002 + 0.048 * z - 0.072 * Math.max(0, Math.abs(z) - 1.76)
  for (let i = 0; i <= 144; i++) {
    const z = -2.244 + (i * 4.335) / 144,
      w = width(z),
      h = belt(z),
      dist = tireArch(z)
    const edge = dist < 0.376 ? 0.337 + Math.sqrt(0.376 ** 2 - dist ** 2) : 0.185
    let strip = [
      [w - 0.035, edge],
      [w - 0.006, Math.max(edge + 0.006, 0.246)],
      [w + 0.006, Math.max(edge + 0.009, 0.41)],
      [w + 0.002, Math.max(edge + 0.013, 0.65)],
      [w + 0.005, 0.74],
      [w + 0.007, 0.777],
      [w - 0.001, 0.805],
      [w - 0.012, h - 0.088],
      [w - 0.034, h - 0.027],
      [w - 0.071, h],
      [w - 0.21, h + 0.015],
    ]
    strip = [...strip.map(([x, y]) => [-x, y]), ...strip.slice().reverse()]
    for (let j = 0; j < strip.length; j++) {
      const n = pts.length / 3
      pts.push(...strip[j], z)
      const prev = n - strip.length
      if (i && j) idx.push(prev - 1, n - 1, n, prev - 1, n, prev)
    }
  }
  mesh(body, surface(pts, idx), pearl)
  pearl.side = T.DoubleSide
  box(body, black, 0, 0.435, 0, 1.6, 0.5, 4.27)
  box(body, carbon, 0, 0.205, 0.04, 1.43, 0.08, 4.14)
  // A dark liner closes each wheel opening even under full counter-lock.
  for (const a of axles)
    for (const side of [-1, 1]) {
      sheet(body, black, 28, 1, (t, f) => [
        side * (0.57 + 0.346 * f),
        0.345 + 0.397 * Math.sin(t * Math.PI),
        a + 0.397 * Math.cos(t * Math.PI),
      ])
    }
  // Front/rear aero, bonnet and boot shut lines
  const headlights = nose({ body, pearl, carbon, chrome, black, seam, alloy, round, disk, loop })
  black.side = T.DoubleSide
  // Cabin under the tinted side glass. The high belt hides the lower seats.
  const suede = paint(0x252731, 0.88)
  round(black, 0, 1.009, 0.061, 1.567, 0.067, 1.927)
  round(suede, 0, 1.014, -0.793, 1.463, 0.123, 0.334)
  round(black, 0, 1.303, -0.521, 0.237, 0.058, 0.057, 0.014)
  beam(body, black, [0, 1.32, -0.506], [0, 1.381, -0.452], 0.017)
  loop(carbon, 0.397, 1.029, -0.537, 0.147, 0.015).rotation.x = -0.32
  disk(black, 0.397, 1.032, -0.537, 0.057, 0.087)
  for (const d of [-1, 1]) {
    const x = 0.389 * d
    round(suede, x, 1.083, 0.318, 0.47, 0.284, 0.14, 0.053).rotation.x = 0.187
    round(black, x, 1.236, 0.366, 0.289, 0.158, 0.117, 0.052).rotation.x = 0.147
    for (const side of [-1, 1]) {
      round(black, x + 0.207 * side, 1.079, 0.228, 0.101, 0.197, 0.19, 0.046)
      beam(body, red, [x + side * 0.105, 1.184, 0.282], [x + side * 0.14, 1.043, 0.175], 0.034, 0.014)
    }
  }
  const lamps = tail({
    body,
    pearl,
    glass,
    black,
    carbon,
    alloy,
    chrome,
    seam,
    red,
    round,
    disk,
    loop,
    label,
  })
  for (const d of [-1, 1]) {
    round(pearl, d * 0.91, 0.195, 0, 0.123, 0.149, 1.962, 0.03)
    round(carbon, d * 0.931, 0.133, 0, 0.124, 0.047, 2.01)
    for (const a of axles) {
      for (let j = 0; j < 22; j++) {
        const edge = (i) => [
          d * (width(a + 0.379 * Math.cos(i)) + 0.003),
          0.336 + 0.378 * Math.sin(i),
          a + 0.379 * Math.cos(i),
        ]
        beam(body, carbon, edge((j * Math.PI) / 22), edge(((j + 1) * Math.PI) / 22), 0.017, 0.016)
      }
    }
    // Curved arch bead, air intake, and subtle coach line.
    for (const a of axles) {
      const arch = Array.from({ length: 25 }, (_, j) => {
        const th = (Math.PI * j) / 24,
          z = a + 0.386 * Math.cos(th)
        return [d * (width(z) + 0.003), 0.342 + 0.386 * Math.sin(th), z]
      })
      line(body, pearl, arch, 0.012)
    }
    line(
      body,
      seam,
      [
        [d * 0.936, 0.237, -0.89],
        [d * 0.921, 0.452, -0.871],
        [d * 0.914, 0.784, -0.843],
        [d * 0.885, 0.96, -0.822],
      ],
      0.0045,
    )
    line(
      body,
      seam,
      [
        [d * 0.923, 0.263, 0.453],
        [d * 0.918, 0.442, 0.452],
        [d * 0.918, 0.745, 0.436],
        [d * 0.889, 1.01, 0.41],
      ],
      0.0045,
    )
    round(carbon, d * 0.925, 0.474, 0.751, 0.022, 0.098, 0.179, 0.009).rotation.x = -0.24
    round(pearl, d * 0.932, 0.487, 0.742, 0.019, 0.013, 0.154, 0.003).rotation.x = -0.24
    line(
      body,
      carbon,
      [
        [d * 0.953, 0.143, -0.944],
        [d * 0.962, 0.139, -0.42],
        [d * 0.963, 0.144, 0.7],
        [d * 0.953, 0.16, 0.95],
      ],
      0.02,
    )
    // Sculpted C pillars and side windows
    const lowerFront = [d * 0.832, 0.969, -1.055],
      topFront = [d * 0.648, 1.356, -0.394]
    const topRear = [d * 0.672, 1.362, 0.64],
      lowerRear = [d * 0.839, 1.067, 1.53]
    sheet(body, tint, 16, 8, (u, t) => {
      const x =
        (1 - u) * (lowerFront[0] * (1 - t) + topFront[0] * t) +
        u * (lowerRear[0] * (1 - t) + topRear[0] * t)
      return [
        x + d * 0.032 * Math.sin(Math.PI * t),
        0.965 + 0.097 * u + t * (0.391 - 0.09 * u),
        (-1.06 + 2.595 * u) * (1 - t) + (-0.394 + 1.034 * u) * t,
      ]
    })
    patch(pearl, [[d * 0.687, 1.371, 0.521], topRear, [d * 0.858, 1.067, 1.634], [d * 0.847, 1.053, 1.19]])
    line(
      body,
      carbon,
      [
        [d * 0.844, 0.968, -1.064],
        [d * 0.726, 1.009, -1.022],
        [0, 1.012, -1.021],
      ],
      0.011,
    )
    line(
      body,
      pearl,
      [
        [d * 0.845, 0.964, -1.068],
        [d * 0.769, 1.174, -0.743],
        [d * 0.666, 1.356, -0.398],
        [d * 0.665, 1.37, -0.238],
        [d * 0.684, 1.369, 0.62],
      ],
      0.026,
    )
    beam(body, pearl, lowerFront, topFront, 0.058, 0.05)
    beam(body, pearl, topRear, lowerRear, 0.096, 0.085)
    beam(body, carbon, [d * 0.684, 1.362, 0.314], [d * 0.847, 1.026, 0.372], 0.068, 0.055)
    beam(body, carbon, lowerFront, lowerRear, 0.024, 0.026)
    line(
      body,
      seam,
      [
        [d * 0.94, 0.214, -0.882],
        [d * 0.95, 0.209, -0.435],
        [d * 0.95, 0.209, 0.137],
        [d * 0.94, 0.214, 0.431],
      ],
      0.003,
    )
    round(chrome, d * 0.951, 0.758, -1.109, 0.017, 0.028, 0.119, 0.007)
    round(red, d * 0.962, 0.759, -1.139, 0.01, 0.021, 0.046, 0.004)
    round(carbon, d * 0.928, 0.891, 0.277, 0.023, 0.045, 0.155, 0.01)
    beam(body, carbon, [d * 0.81, 1, -0.796], [d * 0.985, 1.059, -0.746], 0.051)
    round(pearl, d * 1.041, 1.083, -0.742, 0.213, 0.118, 0.151, 0.046)
    round(chrome, d * 0.946, 0.895, 0.266, 0.014, 0.017, 0.126, 0.007)
    round(carbon, d * 1.045, 1.08, -0.683, 0.185, 0.095, 0.048)
    line(body, carbon, [lowerFront, topFront, topRear, lowerRear], 0.015)
  }
  sheet(body, pearl, 28, 12, (u, t) => {
    const x = 2 * u - 1
    return [
      x * (0.662 + t * 0.025),
      1.359 + 0.05 * (1 - x * x) + 0.017 * Math.sin(Math.PI * t),
      -0.409 + 1.087 * t,
    ]
  })
  sheet(body, tint, 32, 16, (u, t) => {
    const x = u * 2 - 1
    return [
      x * (0.825 - 0.167 * t),
      0.973 + 0.388 * t + (0.026 + 0.022 * t) * (1 - x * x),
      -1.081 + 0.687 * t - 0.026 * Math.sin(t * Math.PI),
    ]
  })
  line(
    body,
    carbon,
    Array.from({ length: 25 }, (_, i) => {
      const x = i / 12 - 1
      return [0.66 * x, 1.366 + 0.048 * (1 - x * x), -0.402]
    }),
    0.009,
  )
  const windshield = (u, t) => {
    const x = u * 2 - 1
    return [
      x * (0.668 + 0.151 * t),
      1.366 - 0.306 * t + 0.039 * (1 - x * x) + 0.016 * Math.sin(Math.PI * t),
      0.671 + t * 0.919 + 0.05 * t * (1 - x * x),
    ]
  }
  sheet(body, glass, 32, 24, windshield)
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const points = Array.from({ length: 9 }, (_, k) => {
      const p = windshield(k / 8, t)
      p[1] += 0.002
      return p
    })
    line(body, carbon, points, i === 0 || i === 14 ? 0.012 : 0.00084)
  }
  line(
    body,
    carbon,
    [
      [-0.09, 1.139, 1.566],
      [0.05, 1.15, 1.524],
      [0.314, 1.145, 1.507],
      [0.507, 1.135, 1.493],
    ],
    0.012,
  )
  round(carbon, -0.09, 1.136, 1.555, 0.058, 0.041, 0.054)
  // Rear badging and embossed Japanese plate
  loop(chrome, 0, 0.976, 2.256, 0.052, 0.007)
  box(body, chrome, 0, 0.976, 2.255, 0.126, 0.021, 0.016)
  label(0, 0.976, 2.265, 0.113, 0.021, (c, w, h) => {
    c.fillStyle = '#171723'
    c.font = 'bold 92px Arial'
    c.textAlign = 'center'
    c.fillText('NISSAN', w / 2, 82)
  })
  label(0, 0.862, 2.254, 0.61, 0.057, (c, w, h) => {
    c.fillStyle = '#606169'
    c.font = 'bold 36px Arial'
    c.textAlign = 'center'
    c.fillText('S   K   Y   L   I   N   E', w / 2, 37)
  })
  label(0.31, 0.971, 2.257, 0.101, 0.105, (c, w, h) => {
    c.textAlign = 'center'
    c.font = '900 220px Arial'
    c.lineWidth = 25
    c.strokeStyle = '#454249'
    c.strokeText('GT', w / 2, 180)
    c.fillStyle = '#dedde3'
    c.fillText('GT', w / 2, 180)
    c.font = 'italic 1000 430px Arial'
    c.strokeText('R', 238, 495)
    c.fillStyle = '#d91626'
    c.fillText('R', 238, 495)
  })
  label(0, 0.529, 2.197, 0.451, 0.224, (c, w, h) => {
    c.fillStyle = '#f7f6e9'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#193825'
    c.textAlign = 'center'
    c.font = 'bold 58px "Yu Gothic",sans-serif'
    c.fillText('相模  330', 256, 73)
    c.font = 'bold 55px "Yu Gothic",sans-serif'
    c.fillText('す', 54, 185)
    c.font = 'bold 139px Arial'
    c.fillText('34-00', 287, 219)
    for (const x of [75, 437]) {
      c.beginPath()
      c.arc(x, 47, 11, 0, 7)
      c.fill()
    }
  })
  batch(body)
  const tires = wheels(root, axles, chrome, black, carbon)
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
  const backfire = exhaust(body)
  return {
    root,
    body,
    lamps: headlights.lamps,
    update(p, rig, lights = true) {
      headlights.update(lights)
      body.rotation.z = p.roll
      body.rotation.x = p.pitch
      for (const t of tires) {
        if (t.front) t.pivot.rotation.y = -p.rack
        t.tire.rotation.x = t.front ? rig.front : rig.rear
      }
      lamps(p)
      spill.opacity = 0.046 + 0.26 * p.brake
      backfire(p)
      // Keep real lights in the bumper view where the body is hidden.
      headlights.lamps.position.copy(root.position)
      headlights.lamps.quaternion.copy(root.quaternion).multiply(body.quaternion)
    },
  }
}
