import * as T from '../vendor/three.module.min.js'
export { T }
export function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  draw(ctx, w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export function glow() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'white')
    g.addColorStop(0.2, 'rgba(255,255,255,.54)')
    g.addColorStop(0.46, 'rgba(255,255,255,.16)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export const paint = (color, roughness = 0.48, metalness = 0.04, opts = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...opts })
export const basic = (color, opts = {}) => new T.MeshBasicMaterial({ color, ...opts })
const cube = new T.BoxGeometry(1, 1, 1)
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0, shadows = true) {
  const m = new T.Mesh(geo, mat)
  m.castShadow = shadows
  m.receiveShadow = shadows
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
export function box(parent, mat, x, y, z, w, h, d) {
  const m = mesh(parent, cube, mat, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function cylinder(parent, mat, x, y, z, r, h, n = 16) {
  return mesh(parent, new T.CylinderGeometry(r, r, h, n), mat, x, y, z)
}
export function beam(parent, mat, a, b, w, d = w) {
  const p = new T.Vector3(...a),
    q = new T.Vector3(...b),
    dir = q.clone().sub(p)
  const result = box(parent, mat, ...p.lerp(q, 0.5).toArray(), w, dir.length(), d)
  result.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  return result
}
export function surface(points, indices, uv, colors) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  if (uv) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
// Batch rigid opaque geometry by material. Bake into local group space.
export function batch(parent) {
  // Small, permanent models can merge every material in one go.
  for (const _ of batchGroups(parent)) {
  }
}

export function disposeGeometry(group) {
  group.traverse((o) => {
    if (o.geometry && o.geometry !== cube) o.geometry.dispose()
  })
}

export function* batchGroups(parent) {
  const sets = new Map()
  for (const m of [...parent.children]) {
    if (!m.isMesh || m.material.transparent) continue
    const mat = m.material
    if (!sets.has(mat)) sets.set(mat, [])
    sets.get(mat).push(m)
  }
  const v = new T.Vector3(),
    norm = new T.Matrix3()
  for (const [mat, group] of sets) {
    if (group.length < 2) continue
    let count = 0,
      indexCount = 0
    for (const { geometry: g } of group) {
      count += g.attributes.position.count
      indexCount += g.index?.count ?? g.attributes.position.count
    }
    const pos = new Float32Array(count * 3)
    const nor = new Float32Array(count * 3)
    const uv = new Float32Array(count * 2)
    const col = mat.vertexColors ? new Float32Array(count * 3).fill(1) : null
    const indices = count < 65535 ? new Uint16Array(indexCount) : new Uint32Array(indexCount)
    let offset = 0,
      next = 0
    for (const m of group) {
      m.updateMatrix()
      norm.getNormalMatrix(m.matrix)
      const { attributes: a, index } = m.geometry
      for (let k = 0; k < a.position.count; k++) {
        const target = offset + k
        v.fromBufferAttribute(a.position, k)
          .applyMatrix4(m.matrix)
          .toArray(pos, target * 3)
        v.fromBufferAttribute(a.normal, k)
          .applyNormalMatrix(norm)
          .toArray(nor, target * 3)
        if (a.uv) {
          uv[target * 2] = a.uv.getX(k)
          uv[target * 2 + 1] = a.uv.getY(k)
        }
        if (col && a.color) v.fromBufferAttribute(a.color, k).toArray(col, target * 3)
      }
      for (let k = 0; k < (index ? index.count : a.position.count); k++)
        indices[next++] = offset + (index ? index.getX(k) : k)
      offset += a.position.count
      parent.remove(m)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.BufferAttribute(nor, 3))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    if (col) g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setIndex(new T.BufferAttribute(indices, 1))
    const out = mesh(parent, g, mat)
    out.castShadow = group[0].castShadow
    out.receiveShadow = group[0].receiveShadow
    yield
  }
}
