import assert from 'node:assert/strict'
import { T, batch } from '../src/mesh.js'
import { treeGeometry } from '../src/forest.js'
import { mistField } from '../src/mist.js'
import { roadside } from '../src/overlook.js'
import { tracks, selectTrack } from '../src/drive.js'

for (const kind of [0, 1, 2]) {
  const near = treeGeometry(kind, true)
  const far = treeGeometry(kind, false)
  assert.ok(
    far.index.count < near.index.count / 3,
    'Far trees should shed at least two thirds of their triangles',
  )
  for (const model of [near, far]) {
    const { position, uv, color } = model.attributes
    assert.equal(position.count, uv.count)
    assert.equal(position.count, color.count)
    for (const attribute of Object.values(model.attributes))
      assert.ok(attribute.array.every(Number.isFinite))
    assert.ok(uv.array.every((n) => n >= 0 && n <= 1))
    assert.ok(model.index.array.every((i) => i < position.count))
    for (const foliage of [true, false]) {
      const bounds = new T.Box3()
      for (let i = 0; i < position.count; i++) {
        if (uv.getX(i) > 0.24 === foliage)
          bounds.expandByPoint(new T.Vector3().fromBufferAttribute(position, i))
      }
      const size = bounds.getSize(new T.Vector3())
      assert.ok(
        Math.min(size.x, size.z) > (foliage ? 4 : 0.5) && size.y > 5,
        'Branches and leaves need depth in both directions',
      )
    }
    model.computeBoundingBox()
  }
  assert.ok(Math.abs(near.boundingBox.max.y - far.boundingBox.max.y) < 1)
}

const field = mistField()
assert.equal(field.wrapT, T.RepeatWrapping)
assert.equal(field.wrapS, T.RepeatWrapping)
assert.equal(field.image.data.byteLength, 65536)
assert.deepEqual(field.image.data, mistField().image.data)
assert.ok(field.image.data.some((v) => v < 68) && field.image.data.some((v) => v > 166))

// Check all building types on real road curves without needing a WebGL device.
const materials = new Proxy({}, { get: (m, key) => (m[key] ??= new T.MeshBasicMaterial({ name: key })) })
for (const id of Object.keys(tracks)) {
  selectTrack(id)
  const sites = [28, 142, 303, 486, 705, 912]
  const used = new Set()
  for (let i = 0; i < sites.length; i++) {
    const tile = new T.Group()
    roadside(
      tile,
      materials,
      Math.floor(sites[i] / 88) * 88,
      () => 0.66,
      () => (i % 2 ? 1 : -1),
      sites,
    )
    const parts = tile.children.length
    batch(tile)
    assert.ok(tile.children.length < parts / 3, 'Small details should share draw calls')
    for (const obj of tile.children) {
      used.add(obj.material.name)
      assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
    }
  }
  for (const label of ['bath', 'tea', 'soba', 'timetable', 'lantern', 'inn', 'iron'])
    assert.ok(used.has(label), id + ' ' + label)
}
console.log('3D tree geometry and detail levels, repeatable mist and batched roadside buildings passed.')
