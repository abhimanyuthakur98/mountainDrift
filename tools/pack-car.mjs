// Convert the two credited source GLBs into compact, indexed body panels.
import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { T } from '../src/mesh.js'
const [id, file] = process.argv.slice(2)
if (!['fd', 'r34'].includes(id)) throw Error('Expected fd or r34 and a source GLB')
const fd = id === 'fd'
const bytes = fs.readFileSync(file)
const end = 20 + bytes.readUInt32LE(12)
const g = JSON.parse(bytes.toString('utf8', 20, end))
if (
  !g.asset.extras.source.endsWith(
    fd ? 'd35ff630df614771b82e7b2f59035b1e' : 'ff8fb2251dfa4bb9979e7022c5a6666c',
  )
)
  throw Error('Wrong GLB')
function read(i) {
  const a = g.accessors[i],
    v = g.bufferViews[a.bufferView]
  const count = a.count * { SCALAR: 1, VEC3: 3, VEC2: 2 }[a.type]
  if (v.byteStride && v.byteStride !== (4 * count) / a.count) throw Error('Unexpected stride')
  return new { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType](
    bytes.buffer,
    bytes.byteOffset + end + 8 + (v.byteOffset || 0) + (a.byteOffset || 0),
    count,
  )
}
const parts = []
function visit(i, parent) {
  const n = g.nodes[i],
    m = new T.Matrix4()
  if (n.matrix) m.fromArray(n.matrix)
  else
    m.compose(
      new T.Vector3(...(n.translation || [])),
      new T.Quaternion(...(n.rotation || [])),
      new T.Vector3(...(n.scale || [1, 1, 1])),
    )
  m.premultiply(parent)
  for (const child of n.children || []) visit(child, m)
  for (const p of g.meshes[n.mesh]?.primitives || []) {
    const positions = read(p.attributes.POSITION),
      normals = read(p.attributes.NORMAL),
      indices = read(p.indices)
    const norm = new T.Matrix3().getNormalMatrix(m)
    const vertices = []
    for (let j = 0; j < positions.length; j += 3) {
      const pos = new T.Vector3().fromArray(positions, j).applyMatrix4(m)
      if (fd) pos.set((1.623 - pos.x) * 1.495, (pos.y + 1.16) * 1.52, (0.838 - pos.z) * 1.5)
      else pos.set((1.771 - pos.x) * 1.395, (pos.y - 0.265) * 1.4, (0.751 - pos.z) * 1.38)
      const normal = new T.Vector3().fromArray(normals, j).applyNormalMatrix(norm)
      normal.x *= -1
      normal.z *= -1
      vertices.push({ pos, normal })
    }
    if (m.determinant() < 0)
      for (let j = 0; j < indices.length; j += 3)
        [indices[j], indices[j + 1]] = [indices[j + 1], indices[j]]
    parts.push({ vertices, indices, mat: p.material })
  }
}
for (const i of g.scenes[g.scene || 0].nodes) visit(i, new T.Matrix4())
// Recover the axles of the merged OBJ and batch all static parts by finish.
// Both exports use +Z forward. Convert to metres with -Z forward for the game.
const surfaces = fd
  ? [
      'paint',
      'trim',
      'chrome',
      'optic',
      'glass',
      'cover',
      'smoke',
      'red',
      'red',
      'marker',
      'trim',
      'trim',
      'trim',
      'rubber',
      'alloy',
      'rotor',
    ]
  : [
      'cover',
      'paint',
      'trim',
      'trim',
      'chrome',
      'silver',
      'glass',
      'mesh',
      'tail',
      'rubber',
      'marker',
      'alloy',
      'trim',
      'red',
      'chrome',
    ]
const groups = new Map()
for (const { mat, vertices, indices } of parts) {
  const finish = surfaces[mat]
  const wheel = ['rubber', 'alloy', 'rotor'].includes(finish)
  for (let i = 0; i < indices.length; i += 3) {
    const { x, z } = vertices[indices[i]].pos
    const pivot = wheel
      ? [
          Math.sign(x) * (fd ? 0.733 : 0.726),
          fd ? 0.334 : 0.329,
          z < 0 ? (fd ? -1.313 : -1.371) : fd ? 1.149 : 1.278,
        ]
      : null
    let name = finish
    if (!fd && mat === 5 && z < 0) name = 'optic'
    if (fd && mat === 8 && z < 0) name = 'optic'
    const key = name + String(pivot)
    if (!groups.has(key)) groups.set(key, { name, pivot, xyz: [], norm: [], ix: [], ids: new Map() })
    const { xyz, norm, ix, ids } = groups.get(key)
    for (const j of indices.subarray(i, i + 3)) {
      const { pos, normal } = vertices[j]
      const local = pos.toArray().map((v, k) => Math.round((v - (pivot?.[k] || 0)) * 8192))
      const n = normal.toArray().map((v) => Math.round(v * 127))
      const code = local + ' ' + n
      if (!ids.has(code)) {
        if (ids.size >= 65535) throw Error('Split material')
        ids.set(code, ids.size)
        xyz.push(...local)
        norm.push(...n)
      }
      ix.push(ids.get(code))
    }
  }
}
const meta = [],
  chunks = []
for (const { name, pivot, xyz, norm, ix } of groups.values()) {
  meta.push([name, pivot, xyz.length / 3, ix.length])
  if (norm.length % 2) norm.push(0)
  chunks.push(
    Buffer.from(new Int16Array(xyz).buffer),
    Buffer.from(new Uint16Array(ix).buffer),
    Buffer.from(new Int8Array(norm).buffer),
  )
}
const header = Buffer.from(JSON.stringify(meta))
const size = Buffer.alloc(4)
size.writeUInt32LE(header.length)
const data = gzipSync(Buffer.concat([size, header, Buffer.alloc(header.length % 2), ...chunks]), {
  level: 9,
})
fs.mkdirSync('assets/cars', { recursive: true })
fs.writeFileSync('assets/cars/' + id + '.car', data)
console.log(
  id,
  meta.reduce((n, m) => n + m[3] / 3, 0),
  'triangles',
  meta.length,
  'materials / pivots',
  data.length,
  'bytes',
)
