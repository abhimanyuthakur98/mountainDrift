import { T, mesh, paint, basic, texture, beam, glow, surface } from './mesh.js'
import { weather } from './weather.js'
import { clamp, mix } from './drive.js'

// Standard image-based lighting describes the broad base coat. Sample a
// separate, local cubemap for the narrow clear-coat lobe on top.
export function lacquer(probe, glass = false) {
  const mat = paint(glass ? 0x070e17 : 0xf5f5ef, glass ? 0.115 : 0.22, glass ? 0.43 : 0.26, {
    envMapIntensity: glass ? 0.44 : 0.84,
    side: T.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather)
    shader.uniforms.probeMap = probe.map
    shader.uniforms.hasProbe = probe.enabled
    shader.vertexShader =
      'varying vec3 panelPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPos=position;')
    shader.fragmentShader =
      'uniform float rain,night;uniform samplerCube probeMap;uniform float hasProbe;varying vec3 panelPos;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 V=normalize(vViewPosition);
      float NdotV=clamp(dot(normal,V),0.,1.);
      float fres=pow(1.-NdotV,3.8);
      vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
      vec3 clear=textureCube(probeMap,R).rgb*hasProbe;
      if(rain>.5){
        vec2 uv=(panelPos.xy+panelPos.zy*vec2(.72,.19))*135.;
        float seed=fract(sin(dot(floor(uv),vec2(72.12,8.8)))*224.7);
        float bead=length(fract(uv)-.5);
        outgoingLight+=vec3(.16,.21,.28)*step(.88,seed)*(1.-smoothstep(.03,.27,bead))*(1.-smoothstep(.5,1.5,fwidth(uv.x)));
      }
      ${
        glass
          ? `
        outgoingLight*=.51;
        outgoingLight+=clear*(.385+.57*fres)*vec3(.78,.9,1.);
        outgoingLight+=vec3(.014,.02,.024)*(.25+max(0.,R.y));
      `
          : `
        // Shaded rocker panels, wheel-well occlusion and the recess under the wing.
        float trim=smoothstep(.15,.59,panelPos.y);
        float pocket=(1.-smoothstep(.23,.325,abs(panelPos.x)))*
          (1.-smoothstep(.075,.18,abs(panelPos.y-.526)))*step(2.,panelPos.z);
        float well=smoothstep(.77,.91,abs(panelPos.x))*
          (1.-smoothstep(.39,.535,length(vec2(abs(panelPos.z)-1.33,panelPos.y-.32))));
        float shadow=1.-.24*exp(-pow(abs(panelPos.y-.97)*6.,2.))*smoothstep(1.95,2.15,panelPos.z);
        outgoingLight*=mix(.51,1.,trim)*(1.-.48*pocket)*(1.-.32*well)*shadow;
        outgoingLight*=mix(vec3(.78,.83,.9),vec3(1.02,1.02,1.02),smoothstep(-.27,.3,R.y));
        float broad=smoothstep(-.46,.19,R.y);
        outgoingLight*=mix(.8,1.1,broad);
        outgoingLight+=clear*(.214+.66*fres);
        float rim=pow(1.-NdotV,5.);
        outgoingLight+=vec3(1.,.72,.48)*rim*.145;
        outgoingLight+=(1.-night-rain)*vec3(1.,.74,.48)*pow(max(0.,dot(R,normalize(vec3(-.398,.085,-.91)))),390.)*1.3;
      `
      }
      #include <opaque_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => (glass ? 'windscreen' : 'silica')
  return mat
}

// Regular two-parameter patch. The transverse and longitudinal samples
// share normals across the body so highlights follow the panel curvature.
export function sheet(parent, material, n, m, point) {
  const points = [],
    uv = [],
    indices = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const k = points.length / 3
      points.push(...point(i / n, j / m))
      uv.push(i / n, j / m)
      if (i && j) indices.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
    }
  return mesh(parent, surface(points, indices, uv), material)
}
export function line(parent, mat, pts, r = 0.005) {
  return mesh(
    parent,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))),
      Math.max(8, pts.length * 3),
      r,
      6,
      false,
    ),
    mat,
  )
}

function rearLens() {
  const map = texture(512, 512, (c) => {
    c.translate(256, 256)
    const grad = c.createRadialGradient(-43, -46, 0, 0, 0, 254)
    for (const [x, col] of [
      [0, '#610008'],
      [0.21, '#260109'],
      [0.32, '#850611'],
      [0.45, '#450009'],
      [0.56, '#9c0011'],
      [0.68, '#ff271b'],
      [0.76, '#ac000c'],
      [0.88, '#42000c'],
      [1, '#080007'],
    ])
      grad.addColorStop(x, col)
    c.fillStyle = grad
    c.fillRect(-256, -256, 512, 512)
    for (let n = 0; n < 24; n++) {
      c.beginPath()
      c.arc(0, 0, 16 + n * 9.8, 0, Math.PI * 2)
      c.strokeStyle = n % 2 ? 'rgba(255,130,94,.2)' : 'rgba(30,0,5,.51)'
      c.lineWidth = 4
      c.stroke()
    }
    for (let j = 0; j < 44; j++) {
      c.rotate(Math.PI / 22)
      c.fillStyle = '#ff4730'
      c.fillRect(-6, 151, 12, 31)
      c.fillStyle = '#ffafa0'
      c.fillRect(-5, 163, 10, 9)
      c.fillStyle = '#5b000c'
      c.fillRect(-4, 192, 8, 25)
    }
    c.fillStyle = 'rgba(255,212,188,.30)'
    c.beginPath()
    c.ellipse(-45, -151, 90, 11, -0.26, 0, 7)
    c.fill()
  })
  return paint(0xd92628, 0.14, 0.27, { map, emissiveMap: map, emissive: 0xff6550, emissiveIntensity: 1.45 })
}
export function tail({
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
}) {
  const flare = glow(),
    flares = [],
    lens = rearLens()
  // Cross-sections through the bumper and tail panel. Each row specifies
  // height, half-width, centre depth and the inset around the number plate.
  const rows = [
    [0.202, 0.832, 2.146, 0],
    [0.22, 0.882, 2.2, 0],
    [0.246, 0.899, 2.218, 0],
    [0.279, 0.912, 2.214, 0],
    [0.308, 0.916, 2.222, 0],
    [0.344, 0.92, 2.236, 0],
    [0.363, 0.923, 2.243, 0.04],
    [0.385, 0.926, 2.248, 0.094],
    [0.406, 0.929, 2.254, 0.112],
    [0.63, 0.935, 2.28, 0.138],
    [0.655, 0.935, 2.283, 0.136],
    [0.677, 0.934, 2.281, 0.084],
    [0.697, 0.933, 2.278, 0.012],
    [0.709, 0.931, 2.274, 0],
    [0.743, 0.928, 2.266, 0],
    [0.755, 0.925, 2.25, 0],
    [0.758, 0.923, 2.232, 0],
    [0.766, 0.92, 2.227, 0],
    [0.776, 0.917, 2.237, 0],
    [0.787, 0.917, 2.247, 0],
    [0.82, 0.916, 2.25, 0],
    [0.941, 0.905, 2.239, 0],
    [1.028, 0.897, 2.22, 0],
    [1.067, 0.876, 2.209, 0],
    [1.083, 0.864, 2.196, 0],
    [1.092, 0.841, 2.172, 0],
    [1.096, 0.838, 2.105, 0],
    [1.09, 0.812, 1.887, 0],
    [1.08, 0.807, 1.53, 0],
  ]
  function shape(u, i) {
    const [h, w, z, inset] = rows[i]
    const x = (2 * u - 1) * w
    const f = Math.abs(x / w)
    const mask = clamp((0.369 - h * 0.066 - Math.abs(x)) / 0.072)
    return [
      x,
      h + 0.009 * (1 - f * f),
      z - 0.064 * f * f - 0.158 * f ** 22 - inset * mask * mask * (3 - 2 * mask),
    ]
  }
  sheet(body, pearl, 112, rows.length - 1, (u, t) => shape(u, Math.round(t * (rows.length - 1))))
  for (const i of [4, 17, 25]) {
    const seamPoints = Array.from({ length: 49 }, (_, j) => {
      const p = shape(j / 48, i)
      p[2] += 0.003
      return p
    })
    line(body, i === 17 ? black : seam, seamPoints, i === 17 ? 0.005 : 0.0028)
  }
  // Rear lip, mesh opening and finned undertray
  round(carbon, 0, 0.185, 2.023, 1.758, 0.118, 0.405, 0.044)
  round(black, 0, 0.232, 2.195, 1.175, 0.105, 0.103, 0.032)
  round(carbon, 0, 0.265, 2.216, 1.004, 0.042, 0.046, 0.014)
  for (let i = -2; i <= 2; i++)
    round(carbon, 0.192 * i, 0.151, 2.126, 0.018, 0.106, 0.287, 0.005).rotation.x = 0.155
  round(black, 0, 0.528, 2.157, 0.557, 0.293, 0.045, 0.02)
  round(chrome, 0, 0.53, 2.186, 0.474, 0.248, 0.018, 0.01)
  for (const d of [-1, 1]) {
    line(
      body,
      seam,
      [
        [0.39 * d, 1.102, 1.51],
        [0.395 * d, 1.097, 2.156],
        [0.396 * d, 1.061, 2.208],
        [0.399 * d, 0.848, 2.24],
        [0.425 * d, 0.795, 2.235],
        [0.461 * d, 0.774, 2.218],
      ],
      0.004,
    )
    // Recess edges and a pair of plate lamps
    round(alloy, 0.144 * d, 0.674, 2.211, 0.083, 0.012, 0.044, 0.004)
    round(carbon, 0.693 * d, 0.337, 2.2, 0.198, 0.05, 0.029, 0.014).rotation.y = d * 0.12
    round(red, 0.693 * d, 0.337, 2.22, 0.177, 0.029, 0.018, 0.01).rotation.y = d * 0.12
    const z = 2.256
    round(carbon, 0.652 * d, 0.708, z, 0.325, 0.061, 0.019, 0.02).rotation.y = d * 0.126
    round(alloy, 0.652 * d, 0.708, z + 0.013, 0.308, 0.047, 0.016, 0.016).rotation.y = d * 0.126
    for (let j = 0; j < 23; j++) {
      const x = 0.511 + 0.0125 * j
      round(j < 10 ? chrome : seam, d * x, 0.708, z + 0.021 - (x - 0.65) * 0.13, 0.007, 0.036, 0.007, 0.002)
    }
    // A dark body-coloured socket, polished rim and convex prismatic lens.
    for (const outer of [false, true]) {
      const x = d * (outer ? 0.731 : 0.505),
        y = outer ? 0.932 : 0.927
      const r = outer ? 0.132 : 0.098,
        depth = outer ? 2.202 : 2.225
      const angle = d * (outer ? 0.143 : 0.074)
      const ring = (mat, radius, tube, off) => {
        const obj = loop(mat, x, y, depth + off, radius, tube)
        obj.rotation.y = angle
      }
      ring(pearl, r * 1.02, 0.015, 0)
      ring(black, r * 0.94, 0.012, 0.014)
      ring(chrome, r * 0.882, 0.0035, 0.022)
      ring(red, r * 0.84, 0.007, 0.025)
      const cap = mesh(
        body,
        new T.SphereGeometry(r * 0.866, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
        lens,
        x,
        y,
        depth + 0.021,
      )
      cap.scale.y = 0.165
      cap.rotation.order = 'YXZ'
      cap.rotation.set(Math.PI / 2, angle, 0)
      const uv = cap.geometry.attributes.uv,
        xyz = cap.geometry.attributes.position
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, 0.5 + xyz.getX(k) / (1.76 * r), 0.5 - xyz.getZ(k) / (1.76 * r))
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: flare,
          color: 0xff1d09,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      )
      f.position.set(x, y, depth + 0.074)
      f.scale.set(0.67, 0.49, 1)
      body.add(f)
      flares.push(f)
    }
    // Canted wing pedestals and endplates
    const X = 0.772 * d
    round(pearl, X, 1.118, 1.953, 0.112, 0.059, 0.356, 0.023)
    const foot = [
      [1.115, 1.783, 2.103, 0.055],
      [1.144, 1.81, 2.092, 0.047],
      [1.175, 1.862, 2.086, 0.034],
      [1.285, 1.941, 2.139, 0.025],
      [1.326, 1.923, 2.174, 0.026],
      [1.397, 1.882, 2.187, 0.026],
      [1.41, 1.891, 2.18, 0.018],
    ]
    sheet(body, pearl, 24, foot.length - 1, (u, t) => {
      const [y, front, rear, w] = foot[Math.round(t * (foot.length - 1))]
      const a = u * 2 * Math.PI,
        shape = (v) => Math.sign(v) * Math.abs(v) ** 0.49
      return [X + shape(Math.sin(a)) * w, y, (front + rear) / 2 + (shape(Math.cos(a)) * (rear - front)) / 2]
    })
    for (const z of [1.989, 2.102]) {
      const bolt = disk(alloy, X + d * 0.027, 1.345, z, 0.011, 0.007)
      bolt.rotation.set(0, 0, Math.PI / 2)
    }
  }
  sheet(body, carbon, 42, 30, (u, t) => {
    const a = t * 2 * Math.PI,
      x = (u - 0.5) * 1.54
    return [
      x,
      1.33 + 0.024 * Math.sin(a) + 0.022 * Math.cos(a) + 0.012 * x * x,
      2.038 + 0.141 * Math.cos(a) + 0.046 * x * x,
    ]
  })
  const led = basic(0x992119)
  round(led, 0, 1.342, 2.185, 0.295, 0.017, 0.017, 0.007)
  // Rolled, heat-stained stainless exhaust tip
  disk(carbon, -0.604, 0.207, 2.217, 0.114, 0.27)
  disk(black, -0.604, 0.207, 2.361, 0.091, 0.019)
  loop(chrome, -0.604, 0.207, 2.37, 0.099, 0.008)
  loop(alloy, -0.604, 0.207, 2.366, 0.083, 0.004)
  return (p) => {
    const b = Math.max(p.brake, Math.max(0, -p.wheelSlip) * 0.47)
    lens.emissiveIntensity = 1.13 + b * 3.9
    led.color.setRGB(0.18 + b * 3, 0.003 + 0.04 * b, 0.011)
    flares.forEach((f) => (f.material.opacity = 0.26 + b * 0.66))
  }
}
