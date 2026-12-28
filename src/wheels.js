import { T, mesh, beam, box, cylinder, paint, texture, batch } from './mesh.js'

// The tread follows the wheel circumference. Channels run longitudinally
// around the casing, with angled water grooves across the outer blocks.
export function wheels(root, axles, chrome, black, carbon) {
  const pattern = texture(512, 512, (c, w, h) => {
    // The crown picks up pale road dust while the recessed grooves stay dark.
    const rubber = c.createLinearGradient(0, 0, w, 0)
    for (const [at, tone] of [
      [0, '#383838'],
      [0.11, '#929292'],
      [0.48, '#aaa'],
      [0.89, '#929292'],
      [1, '#383838'],
    ])
      rubber.addColorStop(at, tone)
    c.fillStyle = rubber
    c.fillRect(0, 0, w, h)
    for (const x of [93, 186, 326, 419]) {
      c.fillStyle = '#151515'
      c.fillRect(x - 10, 0, 20, h)
      c.fillStyle = '#bcbcbc'
      c.fillRect(x + 10, 0, 5, h)
    }
    for (let y = -96; y < h + 96; y += 64) {
      c.strokeStyle = '#555'
      c.lineWidth = 7
      c.beginPath()
      for (const side of [1, -1]) {
        c.moveTo(256 + side * 22, y)
        c.lineTo(256 + side * 104, y + 12)
        c.lineTo(256 + side * 167, y + 35)
        c.lineTo(256 + side * 256, y + 44)
      }
      c.stroke()
    }
  })
  pattern.wrapT = T.RepeatWrapping
  pattern.repeat.set(1, 7)
  pattern.colorSpace = T.NoColorSpace
  const tread = paint(0x4e4b4f, 0.74, 0.04, { map: pattern, bumpMap: pattern, bumpScale: 0.006 })
  const rotor = paint(0x858488, 0.37, 0.8)
  const rim = paint(0xcec6b3, 0.195, 0.81)
  const rubber = paint(0x141317, 0.82)
  const caliper = paint(0xc93215, 0.36, 0.31)
  const wheels = []
  const profile = [
    [-0.144, 0.244],
    [-0.149, 0.279],
    [-0.146, 0.312],
    [-0.136, 0.33],
    [-0.117, 0.342],
    [-0.082, 0.345],
    [0, 0.346],
    [0.082, 0.345],
    [0.117, 0.342],
    [0.136, 0.33],
    [0.146, 0.312],
    [0.149, 0.28],
    [0.144, 0.244],
  ]
  const casing = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(y, x)),
    52,
  )
  const uv = casing.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const j = i % profile.length
    uv.setXY(i, (profile[j][0] + 0.149) / 0.298, Math.floor(i / profile.length) / 52)
  }
  for (const d of [-1, 1])
    for (const a of axles) {
      const pivot = new T.Group(),
        tire = new T.Group()
      pivot.position.set(d * 0.835, 0.346, a)
      root.add(pivot)
      pivot.add(tire)
      const disk = (mat, x, r, w, n = 44) => {
        const obj = cylinder(tire, mat, d * x, 0, 0, r, w, n)
        obj.rotation.z = Math.PI / 2
        return obj
      }
      const ring = (mat, x, r, w) => {
        mesh(tire, new T.TorusGeometry(r, w, 6, 48), mat, d * x).rotation.y = Math.PI / 2
      }
      mesh(tire, casing, tread).rotation.z = Math.PI / 2
      disk(black, 0, 0.256, 0.2)
      disk(rotor, 0.109, 0.204, 0.012)
      ring(black, 0.117, 0.177, 0.003)
      disk(carbon, 0.122, 0.085, 0.015)
      ring(rubber, 0.14, 0.287, 0.009)
      ring(black, 0.142, 0.266, 0.005)
      ring(chrome, 0.147, 0.258, 0.008)
      ring(rim, 0.142, 0.246, 0.009)
      ring(carbon, 0.126, 0.225, 0.012)
      box(pivot, caliper, d * 0.129, 0.02, 0.157, 0.035, 0.168, 0.065)
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3
        const pt = (x, r, delta = 0) => [x * d, r * Math.cos(angle + delta), r * Math.sin(angle + delta)]
        beam(tire, rim, pt(0.166, 0.038), pt(0.154, 0.232, 0.052), 0.039, 0.034)
        beam(tire, rim, pt(0.16, 0.149, 0.022), pt(0.154, 0.246, -0.112), 0.023, 0.024)
        for (let j = 0; j < 4; j++) {
          const [x, y, z] = pt(0.116, 0.184, j * 0.21)
          const hole = cylinder(tire, carbon, x, y, z, 0.005, 0.004, 6)
          hole.rotation.z = Math.PI / 2
        }
      }
      disk(rim, 0.169, 0.062, 0.02, 22)
      disk(black, 0.181, 0.025, 0.006, 16)
      for (let i = 0; i < 5; i++) {
        const t = (i * 2 * Math.PI) / 5
        const lug = cylinder(
          tire,
          chrome,
          0.18 * d,
          0.042 * Math.cos(t),
          0.042 * Math.sin(t),
          0.009,
          0.011,
          6,
        )
        lug.rotation.z = Math.PI / 2
      }
      batch(tire)
      wheels.push({ tire, pivot, front: a < 0 })
    }
  return wheels
}
