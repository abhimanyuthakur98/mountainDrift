import { T, mesh, basic, paint, glow, box, texture } from './mesh.js'
import { line, sheet } from './coachwork.js'
import { weather } from './weather.js'

// Recessed projector housings, an intercooler behind the centre intake and
// polished bezels. The two light targets follow body pitch and yaw in world space.
export function nose({ body, pearl, carbon, chrome, black, seam, alloy, round, disk, loop }) {
  const optic = paint(0x8ca5b5, 0.14, 0.52, { emissive: 0xb4dfff })
  const cover = paint(0xacc9f0, 0.095, 0.5, { transparent: true, opacity: 0.19, depthWrite: false })
  const marker = paint(0xff6c0d, 0.28, 0.26, { emissive: 0xff4c06, emissiveIntensity: 0.65 })
  const lamps = new T.Group()
  const flare = glow()
  const lenses = []
  const fine = paint(0x25242a, 0.37, 0.55)
  const grille = texture(512, 128, (c, w, h) => {
    c.fillStyle = '#090a0e'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#454950'
    c.lineWidth = 2
    for (let y = 0; y <= 128; y += 10)
      for (let x = 0; x <= 512; x += 16) {
        c.beginPath()
        c.moveTo(x, y - 5)
        c.lineTo(x + 8, y)
        c.lineTo(x, y + 5)
        c.lineTo(x - 8, y)
        c.closePath()
        c.stroke()
      }
  })
  const screen = paint(0xffffff, 0.44, 0.23, { map: grille })
  const badge = texture(256, 256, (c) => {
    c.font = '900 108px Race'
    c.textAlign = 'center'
    c.fillStyle = '#ece6e2'
    c.fillText('GT', 128, 99)
    c.font = 'italic 800 185px Race'
    c.strokeStyle = '#ddd'
    c.lineWidth = 11
    c.strokeText('R', 128, 237)
    c.fillStyle = '#ec2022'
    c.fillText('R', 128, 237)
  })
  function panel(m, x, y, z, w, h) {
    const face = mesh(body, new T.PlaneGeometry(w, h), m, x, y, z, false)
    face.rotation.y = Math.PI
  }
  round(pearl, 0, 0.518, -2.019, 1.855, 0.673, 0.525, 0.119)
  round(carbon, 0, 0.149, -2.097, 1.91, 0.084, 0.525, 0.034)
  round(black, 0, 0.39, -2.271, 1.014, 0.317, 0.074, 0.037)
  round(fine, 0, 0.387, -2.299, 0.932, 0.258, 0.025, 0.012)
  for (let i = -6; i <= 6; i++) box(body, alloy, 0, 0.385 + 0.018 * i, -2.317, 0.827, 0.007, 0.009)
  for (const d of [-1, 1]) {
    round(alloy, d * 0.429, 0.385, -2.315, 0.036, 0.239, 0.013, 0.005)
    round(pearl, d * 0.534, 0.369, -2.256, 0.083, 0.354, 0.133, 0.022).rotation.z = -d * 0.103
    round(carbon, d * 0.711, 0.379, -2.248, 0.306, 0.232, 0.112, 0.028)
    panel(screen, d * 0.709, 0.38, -2.306, 0.248, 0.18)
    round(black, d * 0.703, 0.612, -2.271, 0.305, 0.079, 0.063, 0.026)
    round(marker, d * 0.704, 0.612, -2.301, 0.239, 0.036, 0.021, 0.009)
    round(pearl, d * 0.822, 0.24, -2.136, 0.161, 0.119, 0.347)
    // Low beam, high beam, side marker and clear lens surround.
    round(carbon, d * 0.604, 0.757, -2.251, 0.498, 0.168, 0.117, 0.04)
    round(black, d * 0.605, 0.754, -2.298, 0.464, 0.132, 0.041, 0.017)
    for (const [x, r] of [
      [0.472, 0.049],
      [0.61, 0.055],
      [0.721, 0.043],
    ]) {
      disk(alloy, d * x, 0.754, -2.319, r + 0.008)
      loop(chrome, d * x, 0.754, -2.33, r, 0.005)
      disk(fine, d * x, 0.754, -2.33, r - 0.006)
      const glass = mesh(
        body,
        new T.SphereGeometry(r * (x === 0.61 ? 0.78 : 0.62), 28, 16),
        x === 0.721 ? chrome : optic,
        d * x,
        0.754,
        -2.338,
        false,
      )
      glass.scale.z = 0.47
      loop(chrome, d * x, 0.754, -2.341, r * 0.66, 0.002)
    }
    round(cover, d * 0.611, 0.756, -2.36, 0.464, 0.145, 0.02, 0.009)
    round(marker, d * 0.803, 0.752, -2.301, 0.039, 0.104, 0.043, 0.013)
    for (let i = 0; i < 5; i++)
      box(body, chrome, d * (0.784 + 0.008 * i), 0.751, -2.325, 0.002, 0.087, 0.003)
    round(optic, d * 0.592, 0.688, -2.316, 0.382, 0.008, 0.01, 0.003)
    round(pearl, d * 0.627, 0.855, -2.221, 0.493, 0.042, 0.154, 0.016)
    round(pearl, d * 0.857, 0.75, -2.241, 0.061, 0.191, 0.118, 0.026)
    round(pearl, d * 0.718, 0.655, -2.276, 0.315, 0.036, 0.058, 0.016)
    round(pearl, d * 0.692, 0.23, -2.27, 0.438, 0.046, 0.112, 0.02)
    round(carbon, d * 0.832, 0.187, -2.31, 0.151, 0.045, 0.075, 0.012)
    const light = new T.SpotLight(0xe0eeff, 0, 46, 0.366, 0.74, 1.55)
    light.position.set(d * 0.604, 0.75, -2.42)
    light.target.position.set(d * 1.3, -0.72, -17.5)
    lamps.add(light, light.target)
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: flare,
        blending: T.AdditiveBlending,
        depthWrite: false,
        color: 0xc9e8ff,
      }),
    )
    halo.position.set(d * 0.61, 0.752, -2.425)
    halo.scale.set(1.21, 0.49, 1)
    body.add(halo)
    lenses.push({ light, halo })
    // Long stamped bonnet edges and a sharper secondary crease inboard.
    const seamAt = (t) => [d * (0.398 + 0.388 * t), 0.888 + 0.096 * t, -2.267 + 1.223 * t]
    const ridgeAt = (t) => [d * (0.288 + 0.209 * t), 0.902 + 0.098 * t, -2.223 + 1.162 * t]
    for (const [point, material, r] of [
      [seamAt, seam, 0.0045],
      [ridgeAt, pearl, 0.009],
    ]) {
      line(
        body,
        material,
        Array.from({ length: 16 }, (_, i) => point(i / 15)),
        r,
      )
    }
    sheet(body, pearl, 20, 12, (u, t) => {
      const a = seamAt(t),
        b = ridgeAt(t)
      return [b[0] + u * (a[0] - b[0]), b[1] + u * (a[1] - b[1]), b[2] + u * (a[2] - b[2])]
    })
    for (let i = 0; i < 5; i++)
      round(carbon, d * 0.57, 0.969 + 0.008 * i, -1.51 + 0.074 * i, 0.141, 0.012, 0.038, 0.005).rotation.y =
        -0.13 * d
    line(
      body,
      black,
      [
        [d * 0.69, 0.994, -1.046],
        [d * 0.47, 1.021, -1.007],
        [d * 0.18, 1.016, -1.026],
      ],
      0.009,
    )
    line(
      body,
      carbon,
      [
        [d * 0.78, 0.163, -2.338],
        [d * 0.92, 0.172, -2.286],
        [d * 0.953, 0.157, -1.872],
      ],
      0.017,
    )
  }
  sheet(body, pearl, 40, 20, (u, t) => {
    const a = u * 2 - 1
    return [a * (0.303 + 0.214 * t), 0.901 + 0.098 * t + 0.008 * (1 - a * a), -2.236 + 1.189 * t]
  })
  round(carbon, 0, 0.74, -2.273, 0.74, 0.165, 0.089, 0.019)
  panel(screen, 0, 0.742, -2.321, 0.714, 0.148)
  panel(basic(0xffffff, { map: badge, transparent: true }), 0, 0.746, -2.33, 0.119, 0.129)
  round(pearl, 0, 0.86, -2.234, 0.813, 0.062, 0.149, 0.019)
  round(carbon, 0, 0.19, -2.338, 1.761, 0.038, 0.072, 0.009)
  return {
    lamps,
    update(enabled) {
      for (const { light, halo } of lenses) {
        light.intensity = enabled ? 222 + 119 * weather.night.value : 0
        halo.visible = enabled
        halo.material.opacity = 0.43 + 0.3 * weather.night.value
      }
      optic.emissiveIntensity = enabled ? 3.2 : 0
    },
  }
}

// Crossed jets aligned to the exhaust with a hot core and a
// turbulent outer flame. Sample the shift clock so rewinding restores a burst.
export function exhaust(body) {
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
  jet.position.set(-0.604, 0.207, 2.37)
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
