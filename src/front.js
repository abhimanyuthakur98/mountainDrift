import { T, mesh, glow } from './mesh.js'
import { weather } from './weather.js'

export function lighting(body, mats, id, mount) {
  const fd = id === 'fd',
    [x, y, z] = mount.light,
    [sx, sy, sz] = mount.stop
  const lamps = new T.Group()
  const map = glow(),
    beams = [],
    stops = []
  function flare(x, y, z, w, h, color) {
    const f = new T.Sprite(
      new T.SpriteMaterial({ map, color, blending: T.AdditiveBlending, depthWrite: false }),
    )
    f.position.set(x, y, z)
    f.scale.set(w, h, 1)
    body.add(f)
    return f
  }
  for (const side of [-1, 1]) {
    const beam = new T.SpotLight(0xe0eeff, 0, 46, 0.366, 0.74, 1.55)
    beam.position.set(side * x, Math.max(0.62, y), Math.min(-2.26, z - 0.27))
    beam.target.position.set(side * 1.3, -0.72, -17.5)
    lamps.add(beam, beam.target)
    const halo = flare(side * x, y, z - 0.066, fd ? 0.91 : 1.06, 0.44, 0xcde4ff)
    beams.push({ beam, halo })
    stops.push(flare(side * sx, sy, sz, 0.8, 0.41, 0xff1707))
  }
  return {
    lamps,
    update(on, p) {
      for (const { beam, halo } of beams) {
        beam.intensity = on ? 222 + 119 * weather.night.value : 0
        halo.visible = on
        halo.material.opacity = 0.44 + 0.3 * weather.night.value
      }
      mats.optic.emissiveIntensity = on ? 3.4 : 0
      const b = Math.max(p.brake, -p.wheelSlip * 0.47)
      mats.tail.emissiveIntensity = 1.3 + 3.9 * b
      mats.red.emissiveIntensity = (id === 'r34' ? 0.08 : id === 'fd' ? 1.1 : 0.42) + 3 * b
      for (const stop of stops) stop.material.opacity = 0.24 + 0.62 * b
    },
  }
}

// Crossed jets aligned to the exhaust with a hot core and a
// turbulent outer flame. Sample the shift clock so rewinding restores a burst.
export function exhaust(body, tip) {
  const mat = new T.ShaderMaterial({
    uniforms: { phase: { value: 0 }, power: { value: 0 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform float phase,power;
    void main(){
      float y=v.y;
      float x=abs(v.x-.5+.11*y*sin(phase*5.+y*12.));
      float turbulence=sin(x*45.-phase*13.+sin(y*14.+phase*7.));
      float radius=(1.-y)*(.32+.055*turbulence)+.09*sin(y*3.14);
      float a=(1.-smoothstep(radius*.32,radius+.04,x))*(1.-smoothstep(.28,1.,y+.13*turbulence));
      vec3 col=mix(vec3(.16,.5,2.),vec3(2.4,.37,.046),smoothstep(.02,.43,y));
      col+=vec3(2.,1.7,.66)*(1.-smoothstep(.045,.26,x+y*.37));
      gl_FragColor=vec4(col,power*a);
    }`,
  })
  const jet = new T.Group()
  jet.position.set(...tip)
  body.add(jet)
  for (let i = 0; i < 3; i++) {
    const plane = mesh(jet, new T.PlaneGeometry(0.29, 1), mat, 0, 0, 0.5, false)
    plane.rotation.order = 'ZXY'
    plane.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 3)
  }
  const halo = new T.Sprite(
    new T.SpriteMaterial({ map: glow(), color: 0xff6016, depthWrite: false, blending: T.AdditiveBlending }),
  )
  halo.position.z = 0.23
  jet.add(halo)
  return (p) => {
    const pulse = p.shift > 0.015 && p.speed > 12 && p.power > 0.45 ? Math.min(1, p.shift * 11) : 0
    jet.visible = pulse > 0
    jet.scale.z = pulse * (0.57 + 0.23 * Math.sin(236 * p.elapsed))
    mat.uniforms.phase.value = p.elapsed * 17
    mat.uniforms.power.value = pulse
    halo.material.opacity = 0.72 * pulse
  }
}
