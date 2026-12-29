import { T } from './mesh.js'
import { random } from './drive.js'

// Shared by the horizon, reflected horizon, fog, road and sprayed water.
export const weather = {
  summer: { value: 0 },
  spring: { value: 0 },
  night: { value: 0 },
  rain: { value: 0 },
  clock: { value: 0 },
  parking: { value: 0 },
}

// A fixed volume in world space wraps around the camera. The vertical motion
// is analytic, so the same drops run backwards when the replay clock does.
export function rainfall(scene) {
  const rand = random(903)
  const geo = new T.BufferGeometry()
  const positions = [],
    drops = []
  for (let i = 0; i < 4000; i++) {
    const x = rand() * 32,
      y = rand() * 15,
      z = rand() * 32,
      speed = rand()
    positions.push(x, y, z, x, y, z)
    drops.push(speed, 0, speed, 1)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('drop', new T.Float32BufferAttribute(drops, 2))
  const streaks = new T.LineSegments(
    geo,
    new T.ShaderMaterial({
      uniforms: weather,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float clock;
      attribute vec2 drop;
      varying float strength;
      void main() {
        vec3 volume=vec3(32.,15.,32.);
        vec3 drift=vec3(-1.4,-13.-drop.x*6.,1.);
        vec3 rel=mod(position+drift*clock-cameraPosition,volume)-.5*volume;
        rel-=drift*(drop.y*.021);
        strength=(.23-.20*drop.y)*smoothstep(.55,2.5,length(rel))*(1.-smoothstep(5.,15.,length(rel)));
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+rel,1.);
      }`,
      fragmentShader: `varying float strength;
    void main(){ gl_FragColor=vec4(.68,.86,1.,strength); }`,
    }),
  )
  streaks.frustumCulled = false
  streaks.layers.set(1)
  streaks.renderOrder = 3
  scene.add(streaks)
  return streaks
}
