import { T, surface, texture } from './mesh.js'
import { at, length, random } from './drive.js'
import { weather } from './weather.js'
import { skyShader, skyTexture, sunDir } from './render.js'

const V = T.Vector3
const turn = 2.39996323
function point(base, a, span, rise) {
  return new V(base.x + span * Math.cos(a), base.y + rise, base.z + span * Math.sin(a))
}

// One repeating strip of furrowed bark, two leaf sprays and a cedar frond.
// Only individual sprays use alpha cutouts. No camera-facing geometry.
function atlas() {
  const r = random(781)
  const map = texture(1024, 512, (c, w, h) => {
    const tone = (v) => 'rgb(' + v + ',' + v + ',' + v + ')'
    c.fillStyle = '#9b9b9b'
    c.fillRect(0, 0, 238, h)
    for (let i = 0; i < 4100; i++) {
      const x = r() * 228,
        y = r() * h
      c.fillStyle = tone(67 + Math.floor(r() * 145))
      c.globalAlpha = 0.25 + 0.42 * r()
      c.fillRect(x, y, 0.65 + 3.6 * r(), 2 + r() ** 3 * 103)
    }
    c.globalAlpha = 1
    c.save()
    c.translate(384, 128)
    // A second spray uses a finer, irregular edge on the upper twigs.
    for (let type = 0; type < 2; type++) {
      for (let i = 0; i < 351; i++) {
        const a = r() * 6.28,
          d = Math.pow(r(), 0.63),
          x = d * Math.cos(a) * 110,
          y = d * Math.sin(a) * 107
        const k = (type ? 4.2 : 5.4) + 6 * r()
        c.save()
        c.translate(x, y)
        c.rotate(a + r() * 2)
        c.fillStyle = tone(Math.floor(90 + (0.3 + 0.7 * r()) * (96 + 59 * d)))
        c.beginPath()
        for (let j = 0; j < 10; j++) {
          const v = j * Math.PI * 0.2,
            rad = j % 2 ? k * 0.46 : k
          c.lineTo(Math.cos(v) * rad * 1.23, Math.sin(v) * rad)
        }
        c.closePath()
        c.fill()
        c.restore()
      }
      c.translate(0, 256)
    }
    c.restore()
    function twig(x, y, u, v, width, t) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(u, v)
      c.lineWidth = width
      c.strokeStyle = tone(t)
      c.stroke()
    }
    // Needles branch off the rachis and droop toward the end of each bough.
    for (let i = 0; i < 1480; i++) {
      const t = r(),
        x = (r() * 2 - 1) * (87 + 133 * Math.sin(t * Math.PI))
      c.fillStyle = tone(Math.floor(85 + 126 * r()))
      c.beginPath()
      c.ellipse(772 + x, 31 + t * 447, 3 + 5 * r(), 10 + 17 * r(), x * 0.004, 0, 6.29)
      c.fill()
    }
    for (let k = 0; k < 7; k++) {
      const x = 772 + (k - 3) * 65,
        y = 20 + Math.abs(k - 3) * 29
      twig(772, 498, x, y, 6, 110)
      for (let i = 0; i < 38; i++) {
        const t = i / 38,
          a = 772 + (x - 772) * t,
          b = 498 + (y - 498) * t
        for (const side of [-1, 1]) {
          const dx = side * (15 + r() * 32) * (1 - 0.48 * t),
            dy = -15 - 27 * r()
          const light = Math.floor(89 + 70 * t + 58 * r())
          twig(a, b, a + dx, b + dy, 3, light)
          for (let j = 1; j < 13; j++) {
            const u = a + (j / 13) * dx,
              v = b + (j / 13) * dy
            twig(
              u,
              v,
              u + side * (3 + 14 * r()),
              v - 16 * r(),
              0.8 + r() * 1.8,
              light + Math.floor(35 * r()),
            )
          }
        }
      }
    }
  })
  map.anisotropy = 2
  return map
}

// Build in tree-local metres. Both levels share a trunk and branch endpoints,
// so detail changes never move the outline or change the tree's proportions.
export function treeGeometry(kind, near) {
  const fir = kind === 2,
    r = random(3167 + kind * 130)
  const pos = [],
    uv = [],
    col = [],
    ix = []
  const vertex = (p, u, v, value) => {
    pos.push(p.x, p.y, p.z)
    uv.push(u, v)
    col.push(value, value, value)
  }
  const join = (a, b, c, d) => ix.push(a, b, c, b, d, c)
  function wood(a, b, r1, r2, sides = near ? 5 : 3) {
    const along = b.clone().sub(a).normalize()
    const right = new V()
      .crossVectors(along, Math.abs(along.z) > 0.94 ? new V(1, 0, 0) : new V(0, 0, 1))
      .normalize()
    const other = new V().crossVectors(along, right)
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2
      const radial = right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle))
      const u = 0.006 + (0.204 * i) / sides,
        k = pos.length / 3
      const value = 0.55 + 0.39 * Math.max(0, radial.dot(sunDir))
      vertex(a.clone().addScaledVector(radial, r1), u, 0.016, value * 0.76)
      vertex(b.clone().addScaledVector(radial, r2), u, 0.984, value)
      if (i) join(k - 2, k - 1, k, k + 1)
    }
  }
  // A curved tuft has a raised spine and bent outer edges. The tips are
  // distributed around a twig, not aligned with the viewer.
  function spray(p, a, radius, lift, bend, light) {
    const leaf = random(Math.floor(497721 * a + 16132 * p.y))
    const dir = new V(Math.cos(a), 0, Math.sin(a))
    const right = new V(-dir.z, 0, dir.x)
    const w = radius * (fir ? 0.59 : 1),
      d = radius * (fir ? 1.21 : 0.9)
    const l = fir ? 0.51 : 0.252,
      width = fir ? 0.48 : 0.246
    const base = fir ? 0 : leaf() > 0.5 ? 0.5 : 0,
      twist = leaf() * 1.22 - 0.61
    const steps = near ? 2 : 1
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        v = t * 2 - 1
      for (let j = 0; j <= steps; j++) {
        const side = (2 * j) / steps - 1
        const k = pos.length / 3
        const pt = p
          .clone()
          .addScaledVector(dir, d * v)
          .addScaledVector(right, w * side * (1 - 0.16 * v))
        pt.y +=
          radius *
          (lift * v + bend * (1 - v * v - 0.84 * side * side) + twist * side + (0.5 - leaf()) * 0.27)
        vertex(
          pt,
          l + (side + 1) * width * 0.5,
          fir ? 1 - t : base + t * 0.5,
          light * (0.82 + 0.31 * t + twist * side * 0.25),
        )
        if (i && j) join(k - steps - 2, k - steps - 1, k - 1, k)
      }
    }
  }
  function crown(tip, a, size, light) {
    const leaf = random(Math.floor(38231 * a + 12516 * tip.z))
    // Layer outward-facing fans around the terminal bud at several pitches.
    for (let j = 0; j < (near ? 6 : 3); j++) {
      const rot = a + j * turn,
        span = size * (0.23 + leaf() * 0.51)
      const center = point(tip, rot, span, (leaf() - 0.43) * size * 0.68)
      const tilt = j % 3 === 0 ? -0.56 : j % 3 === 1 ? 0.52 : -0.18
      spray(center, rot, size * (near ? 0.733 : 0.86), tilt, 0.41, light * (0.8 + leaf() * 0.46))
    }
  }
  const trunk = [new V(0, -0.85, 0)]
  const count = fir ? 15 : 9
  for (let i = 1; i <= count; i++) {
    const t = i / count
    const next = new V(
      Math.sin(6 * t + kind) * t * (fir ? 0.12 : 0.56),
      t * (fir ? 10 : 8.82),
      Math.cos(4 * t) * t * (fir ? 0.16 : 0.73),
    )
    const width = fir ? 0.23 : 0.32
    wood(
      trunk.at(-1),
      next,
      i === 1 ? width * 1.52 : width * (1 - (i - 1) / count) + 0.039,
      width * (1 - t) + 0.039,
      near ? 8 : 5,
    )
    trunk.push(next)
  }
  if (near)
    for (let i = 0; i < 6; i++) wood(new V(0, 0.69, 0), point(new V(), turn * i, 0.69, -0.08), 0.18, 0.07)
  if (fir) {
    for (let j = 0; j < 64; j++) {
      const level = 3 + Math.floor(j / 5),
        t = level / 15
      const joint = trunk[level],
        a = j * turn + r() * 0.33
      const reach = (0.58 + 2.94 * (1 - t)) * (0.75 + 0.37 * r())
      const tip = point(joint, a, reach, reach * (t * 0.46 - 0.31))
      const light = 0.41 + t * 0.66 + r() * 0.2
      if (near) wood(joint, tip, 0.068 * (1 - t) + 0.016, 0.012, 4)
      spray(joint.clone().lerp(tip, 0.62), a, reach * 0.59, t * 0.66 - 0.58, 0.24, light)
      for (const side of near ? [-1, 1] : [1])
        spray(
          point(joint.clone().lerp(tip, 0.6), a + side * 1.3, reach * 0.22, 0.05),
          a + side * 0.56,
          reach * 0.46,
          -0.76,
          0.26,
          light * 0.83,
        )
    }
    // Fine, drooping shoots below the terminal leader.
    for (let i = 0; i < 8; i++) {
      const a = i * turn
      spray(point(trunk[count], a, 0.23, -0.22), a, 0.35, -1.42, 0.17, 1.05)
      spray(point(trunk[count], a, 0.28, -0.77), a, 0.48, -1.14, 0.22, 0.89)
    }
  } else {
    for (let j = 0; j < 14; j++) {
      const a = j * turn + r() * 0.79,
        level = 2 + Math.floor(j * 0.5)
      const root = trunk[level],
        span = (kind ? 2.46 : 3.12) * (0.76 + 0.47 * r()) * (level > 6 ? 0.58 : 1)
      const fork = point(root, a, span * 0.55, 1.08 + 0.65 * r())
      const end = point(fork, a + r() * 0.72 - 0.36, span * 0.45, 0.63 + 1.12 * r())
      const thick = 0.143 - level * 0.009
      wood(root, fork, thick, thick * 0.63)
      wood(fork, end, thick * 0.68, 0.025)
      for (const side of [-1, 0, 1]) {
        const dir = a + side * (0.52 + 0.42 * r())
        const tip = point(
          side ? fork : end,
          dir,
          (side ? 1.54 : 0.57) * (0.63 + 0.67 * r()),
          0.16 + r() * 0.93,
        )
        if (near || side) wood(side ? fork : end, tip, 0.049, 0.012, 4)
        const size = (0.91 + 0.58 * r()) * (kind ? 0.96 : 1)
        const light = (0.31 + tip.y * 0.086) * (0.79 + 0.36 * r())
        crown(tip, dir, size, light)
      }
    }
  }
  return surface(pos, ix, uv, col)
}

// The same motion is used for the shadow pass. Trunks stay fixed at the
// roots, while the tips bend together in a gust and flutter independently.
const wind = `
uniform float clock,rain;
vec3 worldBranch(){
 vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
 float t=clock*(1.+.53*rain);
 float gust=sin(p.x*.19+p.z*.17+t*1.1)+.41*sin(t*1.83-p.z*.22);
 float y=max(0.,position.y);
 float flex=y*y*.00086*gust;
 if(uv.x>.24)flex+=.031*sin(t*3.1+p.y*2.+p.x*1.4+p.z);
 p.xz+=vec2(1.,.46)*flex*(1.+rain*.41)*min(1.,length(instanceMatrix[1].xyz));
 return p;
}`
function foliage() {
  const map = atlas()
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { ...weather, sky: skyTexture, sun: { value: sunDir }, needles: { value: map } },
    vertexShader:
      wind +
      `
     varying vec3 ray,albedo;
     varying vec2 leafUV;
     void main(){
       vec3 world=worldBranch();
       ray=world-cameraPosition;
       leafUV=uv;
       vec3 bark=vec3(.25,.166,.119);
       albedo=color*(uv.x>.24?instanceColor:bark);
       gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
     }`,
    fragmentShader:
      skyShader +
      `
     varying vec3 ray,albedo;
     varying vec2 leafUV;
     uniform sampler2D needles;
     void main(){
       vec4 tex=texture2D(needles,leafUV);
       if(tex.a<.37)discard;
       float d=length(ray);
       vec3 view=ray/max(.1,d);
       vec3 w=ray+cameraPosition;
       float sunlight=pow(max(0.,dot(view,sun)),5.);
       float shade=.82+.24*sin(w.x*1.7+w.z*.77)*sin(w.y*2.6+w.z*2.1);
       vec3 c=albedo*tex.rgb*shade;
       c*=vec3(.83,.89,.97)+vec3(.78,.46,.18)*sunlight;
       c*=mix(vec3(1.),vec3(.048,.09,.19),night)*mix(vec3(1.),vec3(.38,.56,.66),rain);
       vec3 haze=mix(vec3(.44,.39,.42),vec3(.22,.28,.34),rain);
       haze=mix(haze,vec3(.009,.019,.051),night);
       float fog=d*(.0055+.009*rain+.004*night);
       c=mix(c,haze,1.-exp(-fog*fog));
       if(d>79.)c=mix(c,panorama(view),smoothstep(79.,146.,d));
       gl_FragColor=vec4(c,1.);
     }`,
  })
  const depth = new T.MeshDepthMaterial({
    map,
    alphaTest: 0.37,
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
  })
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather)
    shader.vertexShader =
      wind +
      '\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'vec4 mvPosition=viewMatrix*vec4(worldBranch(),1.);gl_Position=projectionMatrix*mvPosition;',
      )
  }
  return { mat, depth }
}

function plant(g, r, s, d, h, H, kind, gold, tint) {
  const p = at(s, d, h)
  const scale = H / 10
  const radial = Math.min(
    scale * (0.79 + 0.32 * r()),
    kind === 2 ? scale : (Math.abs(d) - (Math.abs(s - length) < 40 ? 6 : 3.55)) / 5,
  )
  const matrix = new T.Matrix4()
    .makeRotationY(6.28 * r())
    .scale(new V(radial, scale, radial))
    .setPosition(p.x, p.y, p.z)
  const seed = r()
  ;(g.userData.grove ??= []).push({ s, kind, H, matrix, gold, seed, tint })
}
export function tree(g, r, s, d, h, H, gold = false, tint = 1) {
  plant(g, r, s, d, h, H, r() > 0.57 ? 1 : 0, gold, tint)
}
export function cedar(g, r, s, d, h, H) {
  plant(g, r, s, d, h, H, 2, false, 0.76 + 0.36 * r())
}

function shade(t) {
  const green = t.kind === 2 || t.seed < 0.15
  const palette =
    t.kind === 2
      ? [0x39532c, 0x718341]
      : green || weather.summer.value
        ? [0x4f722e, 0xb0bd51]
        : weather.spring.value
          ? [0xcc8198, 0xffeee3]
          : t.gold
            ? [0xc46a12, 0xffda69]
            : [0x932512, 0xf86529]
  return new T.Color(palette[0]).lerp(new T.Color(palette[1]), t.seed).multiplyScalar(t.tint)
}

// Six reusable GPU buffers serve the whole pass. The streaming road tiles only
// own placement records. A restart or rewind repacks the visible instances.
export function forest(scene, lot, course) {
  const { mat, depth } = foliage()
  const sets = Array.from({ length: 6 }, (_, i) => {
    const obj = new T.InstancedMesh(treeGeometry(i % 3, i < 3), mat, 512)
    obj.frustumCulled = false
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
    obj.castShadow = i < 3
    obj.customDepthMaterial = depth
    obj.count = 0
    scene.add(obj)
    return obj
  })
  let last
  return function update(s, quality) {
    const parked = lot.visible,
      lite = quality === 'Lite'
    const season = weather.spring.value + weather.summer.value * 2
    const key = [parked, quality, Math.floor(s / 3), season].join('/')
    if (key === last) return
    last = key
    for (const obj of sets) obj.count = 0
    function add(g) {
      for (const t of g.userData.grove || []) {
        const d = parked ? t.s : t.s - s
        if (d < -32 || d > 161) continue
        const close = d < (lite ? 29 : 56) && t.H > 3.3
        if (lite && d > 76 && t.H < 6) continue
        const obj = sets[t.kind + (close ? 0 : 3)]
        obj.setMatrixAt(obj.count, t.matrix)
        if (t.season !== season) {
          t.season = season
          t.color = shade(t)
        }
        obj.setColorAt(obj.count, t.color)
        obj.count++
      }
    }
    if (parked) add(lot)
    else for (const tile of course.children) if (tile.visible) add(tile)
    for (const obj of sets) {
      obj.visible = obj.count > 0
      if (!obj.visible) continue
      obj.instanceMatrix.needsUpdate = true
      obj.instanceColor.needsUpdate = true
    }
  }
}
