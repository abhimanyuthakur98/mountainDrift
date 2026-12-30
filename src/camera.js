import { T } from './mesh.js'
import { clamp, grade, mix } from './drive.js'

const endPosition = new T.Vector3()
const endRotation = new T.Quaternion()

// Keep the coupe and menu side by side in landscape. On tall screens
// reserve the centre strip for the car, with title above and controls below.
export function overlook(camera, car, seconds, tuning = false) {
  const portrait = camera.aspect <= 1
  const width = portrait ? (tuning && window.innerWidth <= 820 ? Math.max(5.88,camera.aspect*8) : 5.88) : Math.max(8.32, camera.aspect * 4.37)
  const z = 6.97 + 0.095 * Math.sin(seconds * 0.29)
  const sheet = tuning && portrait && window.innerWidth <= 820
  const show = tuning && !sheet
  const drawer = window.innerWidth <= 820 ? window.innerWidth * 0.49 : 450
  const spacing = show
    ? Math.max(0.85, (6.9 * 9.4) / (width * (1 - drawer / window.innerWidth) * 1.55) - 6)
    : 0
  const x = show
    ? -((width * drawer) / 2 / window.innerWidth) * (1 + spacing / z) + 0.32
    : portrait
      ? 0.255
      : 1.46
  const pan = 0.16 * Math.sin(seconds * 0.19)
  car.root.visible = true
  car.root.position.set(x, 0.012, -spacing)
  car.root.rotation.set(0, (show ? 2.48 : 2.245) - (tuning ? 0.25 : 0.018) * Math.sin(seconds * 0.19), 0)
  camera.position.set(pan, 1.39 + 0.064 * Math.cos(seconds * 0.22), z)
  camera.lookAt(0, portrait ? 0.69 : 0.972, 0)
  if (sheet)
    camera.setViewOffset(
      window.innerWidth,
      window.innerHeight,
      0,
      window.innerHeight * 0.335,
      window.innerWidth,
      window.innerHeight,
    )
  else if (camera.view?.enabled) camera.clearViewOffset()
  camera.fov = (2 * Math.atan(width / (2 * camera.aspect * z)) * 180) / Math.PI
  camera.updateProjectionMatrix()
}

// Start low at the front wheel, crane up through the side profile and
// pull back into the selected driving camera. This never advances physics.
export function approach(camera, car, t) {
  const f = t * t * (3 - 2 * t)
  const join = clamp((t - 0.57) / 0.43)
  const ease = join * join * (3 - 2 * join)
  const a = mix(2.56, 0.023, f)
  const radius = mix(4.75, 6.32, f)
  endPosition.copy(camera.position)
  endRotation.copy(camera.quaternion)
  const { x, y, z } = car.root.position
  const forward = radius * Math.cos(a)
  camera.position.set(x + radius * Math.sin(a), y + 0.66 + f * 1.98 + grade(0) * forward, z + forward)
  camera.lookAt(x, y + 0.65 + f * 0.16, z - 0.66 * (1 - f))
  camera.position.lerp(endPosition, ease)
  camera.quaternion.slerp(endRotation, ease)
  const framing = (2 * Math.atan(0.43 * Math.max(1, 1.38 / camera.aspect)) * 180) / Math.PI
  camera.fov = mix(framing, camera.fov, ease)
  camera.updateProjectionMatrix()
  car.root.visible = true
}
