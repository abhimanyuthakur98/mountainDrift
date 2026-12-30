import { T, mesh, paint, texture, surface, box, cylinder, beam } from './mesh.js'
import { random } from './drive.js'

function noren(color, letter) {
  const map = texture(256, 256, (c, w, h) => {
    c.fillStyle = color
    c.fillRect(0, 0, w, h)
    c.fillStyle = c.strokeStyle = '#f8eac2'
    c.lineWidth = 4
    c.beginPath()
    c.arc(128, 132, 79, 0, Math.PI * 2)
    c.stroke()
    c.font = 'bold 108px "Yu Mincho",serif'
    c.textAlign = 'center'
    c.fillText(letter, 128, 171)
    for (const y of [12, 21, 234]) c.fillRect(0, y, w, 3)
    for (let i = 0; i < w; i++) {
      const wave = Math.sin(i * 0.104 + Math.sin(i * 0.04) * 2)
      c.fillStyle = wave < 0 ? '#0c0811' : '#eee6dc'
      c.globalAlpha = (wave < 0 ? 0.41 : 0.14) * wave * wave
      c.fillRect(i, 0, 1, h)
    }
  })
  return paint(0xffffff, 0.92, 0, { map })
}
export function facades() {
  const rand = random(32)
  const lamp = texture(128, 256, (c, w, h) => {
    c.fillStyle = '#ff6532'
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 8) {
      c.fillStyle = '#b12b00'
      c.fillRect(0, y, w, 1.75)
      c.fillStyle = '#ffbf7c'
      c.fillRect(0, y + 2, w, 1.35)
    }
    c.fillStyle = '#381a13'
    c.textAlign = 'center'
    c.font = 'bold 53px "Yu Mincho",serif'
    c.fillText('祭', 64, 146)
  })
  const timber = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#76452e'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 930; i++) {
      c.fillStyle = rand() < 0.6 ? '#220c08' : '#edaa64'
      c.globalAlpha = 0.03 + 0.18 * rand()
      c.fillRect(rand() * w, rand() * h - 60, 0.3 + rand() * 1.7, 6 + 161 * rand())
    }
  })
  const timetable = texture(192, 288, (c, w, h) => {
    c.fillStyle = '#eee7d4'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#284153'
    c.fillRect(0, 0, w, 44)
    c.font = 'bold 28px "Yu Gothic",sans-serif'
    c.fillStyle = '#fff'
    c.fillText('時刻表', 54, 32)
    for (let i = 0; i < 13; i++) {
      const y = 52 + i * 17
      c.fillStyle = i % 2 ? '#e9d0bf' : '#adc3ca'
      c.fillRect(10, y, 172, 15)
      c.fillStyle = '#25273a'
      c.font = 'bold 13px monospace'
      c.fillText(i + 7 + '   05   25   45', 20, y + 12)
    }
  })
  return {
    wood: paint(0xffffff, 0.8, 0, { map: timber }),
    timetable: paint(0xffffff, 0.74, 0, { map: timetable }),
    lantern: paint(0xffe1c3, 0.65, 0, {
      map: lamp,
      emissive: 0xff9c4d,
      emissiveMap: lamp,
      emissiveIntensity: 1.24,
    }),
    bath: noren('#842729', '湯'),
    tea: noren('#25354d', '茶'),
    soba: noren('#35483c', '蕎'),
  }
}

// A full-height timber gallery, with recessed shutters on the gable ends
// that are visible first when approaching from around a bend.
export function gallery(g, m) {
  box(g, m.plaster, 0, 4.28, 0, 7.8, 2.64, 4.42)
  box(g, m.eave, 0, 4.17, 2.26, 7.94, 2.22, 0.16)
  box(g, m.tile, 0, 2.96, 2.88, 8.68, 0.16, 1.54).rotation.x = 0.22
  box(g, m.wood, 0, 3.15, 2.81, 8.38, 0.134, 1.27)
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.07
    box(g, Math.abs(i) === 2 ? m.wood : m.paper, x, 4.26, 2.36, 0.97, 1.81, 0.1)
    for (let j = -1; j <= 1; j++) {
      box(g, m.eave, x + j * 0.238, 4.26, 2.43, 0.038, 1.85, 0.04)
      box(g, m.wood, x, 4.26 + j * 0.44, 2.447, 1, 0.047, 0.06)
    }
  }
  for (const side of [-1, 1]) {
    box(g, m.eave, side * 3.92, 3.23, 0, 0.16, 0.18, 4.64)
    box(g, m.eave, side * 3.94, 4.33, 0, 0.16, 1.45, 3.35)
    for (let k = -1; k <= 1; k++)
      box(g, k === 0 ? m.wood : m.paper, side * 4.02, 4.33, k * 1.06, 0.076, 1.28, 1)
    for (let k = -8; k <= 8; k++) box(g, m.wood, side * 4.09, 4.33, k * 0.197, 0.085, 1.49, 0.049)
    for (const y of [3.59, 4.34, 5.04]) box(g, m.eave, side * 4.09, y, 0, 0.12, 0.086, 3.43)
    for (const z of [-2.14, 2.14]) box(g, m.eave, 3.94 * side, 4.33, z, 0.15, 2.32, 0.16)
    box(g, m.eave, 3.9 * side, 3.91, 2.81, 0.089, 0.099, 1.27)
  }
  for (let i = -4; i <= 4; i++) box(g, m.eave, i * 0.968, 4.25, 3.32, 0.108, 2.3, 0.115)
  for (let j = -19; j <= 19; j++) box(g, m.wood, j * 0.202, 3.61, 3.33, 0.044, 0.67, 0.053)
  for (const y of [3.28, 3.96, 5.11]) box(g, m.eave, 0, y, 3.33, 8.13, 0.097, 0.15)
}

// Ridge cap, deep eaves and exposed bargeboards. Close the triangular
// openings below the tiles so the sky cannot show through the gables.
export function gable(g, m, x, h) {
  const d = Math.sign(x)
  const wall = surface(
    [x, h + 3.05, -2.21, x, h + 3.05, 2.21, x, h + 3.96, 0],
    d < 0 ? [0, 1, 2] : [1, 0, 2],
  )
  mesh(g, wall, m.plaster)
  box(g, m.eave, x, h + 3.14, 0, 0.19, 0.15, 4.93)
  for (let i = -3; i <= 3; i++) {
    const height = 0.79 - 0.171 * Math.abs(i)
    box(g, m.wood, x, h + 3.14 + height * 0.5, i * 0.46, 0.121, height, 0.101)
  }
  for (const end of [-1, 1]) {
    beam(g, m.eave, [x, h + 3.94, 0], [x, h + 2.76, end * 3.07], 0.16)
    beam(g, m.wood, [x + d * 0.45, h + 3.92, 0], [x + d * 0.45, h + 2.76, end * 3.07], 0.107)
  }
  box(g, m.tile, x + d * 0.55, h + 4.24, 0, 0.243, 0.34, 0.397)
  cylinder(g, m.tile, x + d * 0.54, h + 4.45, 0, 0.139, 0.17, 8)
}

// Stone toro with a hipped cap, a light chamber and a carved finial.
export function toro(g, m, x, z) {
  box(g, m.sill, x, -0.14, z, 0.58, 0.52, 0.58)
  cylinder(g, m.sill, x, 0.31, z, 0.139, 0.61, 8)
  for (const y of [0.18, 0.62, 1.04]) box(g, m.sill, x, y, z, 0.456, 0.105, 0.456)
  box(g, m.paper, x, 0.834, z, 0.293, 0.346, 0.293)
  for (const d of [-1, 1])
    for (const e of [-1, 1]) box(g, m.eave, x + d * 0.159, 0.83, z + e * 0.159, 0.045, 0.38, 0.045)
  mesh(g, new T.CylinderGeometry(0.094, 0.536, 0.21, 4), m.sill, x, 1.19, z).rotation.y = Math.PI * 0.25
  cylinder(g, m.sill, x, 1.343, z, 0.084, 0.147, 8)
}

// White plaster storehouse with a raised stone base, heavy doors and
// diagonal joints on the lower wall.
export function storehouse(g, m) {
  box(g, m.sill, 0, -0.55, 0, 6.74, 1.66, 4.75)
  box(g, m.plaster, 0, 2.43, 0, 6.64, 4.33, 4.58)
  box(g, m.eave, 0, 0.899, 0, 6.72, 1.27, 4.65)
  for (const d of [-1, 1]) {
    const x = 3.32 * d
    mesh(g, surface([x, 4.55, -2.29, x, 4.55, 2.29, x, 5.61, 0], d < 0 ? [0, 1, 2] : [1, 0, 2]), m.plaster)
    box(g, m.tile, 0, 5.07, d * 1.36, 7.39, 0.227, 3.22).rotation.x = d * 0.409
    box(g, m.eave, 0, 4.419, d * 2.79, 7.52, 0.18, 0.211)
    for (let j = -12; j <= 12; j++)
      box(g, m.tile, j * 0.3, 5.198, d * 1.36, 0.104, 0.078, 3.24).rotation.x = d * 0.409
    box(g, m.wood, d * 0.618, 1.617, 2.423, 1.193, 2.638, 0.17)
    for (let i = 0; i < 6; i++) box(g, m.eave, d * (0.11 + i * 0.206), 1.617, 2.519, 0.026, 2.644, 0.038)
    for (const y of [0.51, 1.49, 2.65]) box(g, m.iron, d * 0.61, y, 2.552, 1.18, 0.082, 0.055)
    for (const wall of [-1, 1]) {
      const z = 1.178 * wall
      box(g, m.eave, d * 3.354, 3.533, z, 0.141, 1.175, 1.21)
      box(g, m.paper, d * 3.431, 3.533, z, 0.062, 0.856, 0.939)
      for (let j = -2; j <= 2; j++) box(g, m.wood, d * 3.488, 3.533, z + j * 0.181, 0.077, 0.915, 0.069)
      box(g, m.tile, d * 3.543, 4.191, z, 0.626, 0.113, 1.53).rotation.z = -d * 0.32
      for (let i = -3; i <= 3; i++) {
        const b = i * 0.468
        beam(g, m.sill, [d * 3.38, 0.27, b - 0.594 * wall], [d * 3.38, 1.52, b + 0.594 * wall], 0.044)
      }
    }
    box(g, m.eave, d * 1.27, 1.654, 2.47, 0.176, 2.855, 0.269)
    toro(g, m, d * 2.42, 2.95)
  }
  box(g, m.tile, 0, 5.819, 0, 7.71, 0.296, 0.361)
  box(g, m.tile, 0, 3.24, 2.79, 3.77, 0.167, 1.41).rotation.x = 0.24
  box(g, m.sill, 0, 0.115, 2.898, 3.527, 0.31, 1.117)
  box(g, m.wood, 0, 3.926, 2.322, 0.85, 0.849, 0.145).rotation.z = 0.785
  box(g, m.plaster, 0, 3.926, 2.413, 0.584, 0.584, 0.048).rotation.z = 0.785
}
