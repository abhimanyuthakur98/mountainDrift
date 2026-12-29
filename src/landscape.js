import { T, mesh, surface, beam, box, cylinder, batch } from './mesh.js'
import { clamp, mix, random } from './drive.js'
import { weather } from './weather.js'
import { skyShader, skyTexture, sunDir } from './render.js'

// A world-space elevation field around the whole descent. Sample every road
// segment into a local patch so a switchback cannot be filled by an uphill spur.
// Treetops on the contours and the terrain below share one distance-fog pass.
export function hills(track, canopy) {
  const gap = 13,
    reach = 33,
    margin = gap * (reach + 1)
  const xs = track.path.map((p) => p.x),
    zs = track.path.map((p) => p.z)
  const x0 = Math.min(...xs) - margin,
    z0 = Math.min(...zs) - margin
  const cols = Math.ceil((Math.max(...xs) + margin - x0) / gap) + 1,
    rows = Math.ceil((Math.max(...zs) + margin - z0) / gap) + 1
  const n = cols * rows
  const nearest = new Int32Array(n).fill(-1),
    dist = new Float32Array(n).fill(Infinity)
  for (let s = 0; s < track.path.length; s += 10) {
    const p = track.path[s],
      cx = Math.round((p.x - x0) / gap),
      cz = Math.round((p.z - z0) / gap)
    for (let j = cz - reach; j <= cz + reach; j++) {
      const dz = (z0 + j * gap - p.z) ** 2
      for (let i = cx - reach; i <= cx + reach; i++) {
        const k = i + j * cols,
          v = dz + (x0 + i * gap - p.x) ** 2
        if (v < dist[k]) {
          dist[k] = v
          nearest[k] = s
        }
      }
    }
  }
  const pos = [],
    uv = [],
    indices = [],
    colors = [],
    r = random(track.length)
  const height = new Float32Array(n)
  const summer = track.id === 'haruna-1'
  for (let k = 0; k < n; k++) {
    const s = nearest[k],
      p = track.path[Math.max(0, s)]
    const x = x0 + (k % cols) * gap,
      z = z0 + Math.floor(k / cols) * gap,
      d = Math.sqrt(dist[k])
    const upslope = Math.tanh(((x - p.x) * Math.cos(p.a) + (z - p.z) * Math.sin(p.a)) * 0.035)
    const relief =
      0.34 * Math.sin(0.021 * x + 0.006 * z) +
      0.48 * Math.cos(0.013 * z - 0.009 * x) +
      0.24 * Math.sin(0.038 * z + 0.029 * x)
    const a = clamp((d - 14) / 35),
      b = clamp((d - 48) / 128)
    let h = p.y - 13 + (upslope * 9 + relief * 13) * a + b * (51 * relief - 12) + r() * 3
    if (s < 180 && z < 0) h -= (summer ? 27 : 13) * clamp(1 - s / 180)
    // The lake opens up at the summit and disappears behind higher
    // forested shoulders on the lower half of the descent.
    if (summer) h += clamp((s - 1660) / 760) * clamp((d - 44) / 78) * 26
    height[k] = mix(p.y - 25, h, a)
    pos.push(x, height[k], z)
    uv.push(x / 88, z / 98)
    colors.push(0.65 + 0.16 * relief + r() * 0.17, 0, 0)
  }
  // Smooth the ridgelines where the nearest road segment changes. Pin
  // the road bed so interpolated slopes stay below every curve.
  const temp = new Float32Array(n)
  for (let pass = 0; pass < 4; pass++) {
    temp.set(height)
    for (let k = cols + 1; k < n - cols - 1; k++) {
      if (dist[k] < 26 ** 2 || dist[k] > 388 ** 2) continue
      const h = 0.25 * (temp[k - 1] + temp[k + 1] + temp[k - cols] + temp[k + cols])
      height[k] = pos[k * 3 + 1] = mix(temp[k], h, 0.65)
    }
  }
  function ground(x, z) {
    const a = (x - x0) / gap,
      b = (z - z0) / gap,
      i = Math.floor(a),
      j = Math.floor(b),
      k = i + j * cols
    return mix(
      mix(height[k], height[k + 1], a - i),
      mix(height[k + cols], height[k + cols + 1], a - i),
      b - j,
    )
  }
  for (let j = 1; j < rows; j++)
    for (let i = 1; i < cols; i++) {
      const k = i + cols * j
      if (dist[k] > 405 ** 2) continue
      indices.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols)
      // Each curved clump follows its own contour. The bottom is sunk into
      // the slope, the top uses the transparent skyline of the forest atlas.
      if (dist[k] < 34 ** 2 || dist[k] > 335 ** 2 || i % 2 || j % 2) continue
      const cx = pos[k * 3],
        cz = pos[k * 3 + 2],
        p = track.path[nearest[k]]
      const angle = Math.atan2(p.x - cx, p.z - cz) + r() * 0.84 - 0.42
      const scale = 38 + 17 * r(),
        start = 0.36 + r() * 0.28,
        lum = 0.69 + r() * 0.33
      for (let q = 0; q <= 8; q++) {
        const u = q / 8 - 0.5,
          lat = u * scale,
          bow = u * u * scale * 0.56
        const x = cx + Math.cos(angle) * lat + Math.sin(angle) * bow
        const z = cz - Math.sin(angle) * lat + Math.cos(angle) * bow
        const h = ground(x, z)
        // Sink both ends and shorten the outer trees to hide rectangular edges.
        const crown = 1 - Math.pow(Math.abs(2 * u), 3)
        const t = h - 4 + scale * 0.46 * crown + Math.sin(11 * u) * 1.9
        const ix = pos.length / 3
        pos.push(x, h - 12, z, x, t, z)
        uv.push(start + 0.68 * u, 0.1, start + 0.68 * u, 1)
        colors.push(0.38, 1, 0, lum, 1, 0)
        if (q) indices.push(ix - 2, ix - 1, ix, ix, ix - 1, ix + 1)
      }
    }
  const mat = new T.ShaderMaterial({
    uniforms: { ...weather, sky: skyTexture, sun: { value: sunDir }, canopy: { value: canopy } },
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `varying vec3 ray,shade,axes;varying vec2 atlas;
    void main(){
      ray=position-cameraPosition;
      shade=color;
      shade.r*=mix(.64+.5*max(dot(normal,vec3(-.43,.68,-.56)),0.),1.,color.g);
      atlas=uv;
      axes=abs(normal);
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader:
      skyShader +
      `
    varying vec3 ray,shade,axes;varying vec2 atlas;
    uniform sampler2D canopy;uniform float spring;
    void main(){
      float d=length(ray);
      if(d>370.)discard;
      vec4 tree;
      if(shade.g<.5){
        // Project the forest along each axis so steep slopes keep the same
        // foliage density as the valley floor. Use the opaque, lower atlas rows.
        vec3 w=axes*axes;
        w*=w;
        w/=max(.0001,w.x+w.y+w.z);
        vec3 p=(ray+cameraPosition)/vec3(69.,64.,73.);
        vec3 band=.055+.33*abs(fract(p)*2.-1.);
        tree=texture2D(canopy,vec2(p.z,band.y))*w.x
            +texture2D(canopy,vec2(p.x,band.z))*w.y
            +texture2D(canopy,vec2(p.x+.33,band.y))*w.z;
      }else{
        tree=texture2D(canopy,atlas);
        if(tree.a<.42)discard;
      }
      vec3 forest=tree.rgb*shade.r*vec3(.94,1.04,.94);
      forest=mix(forest,forest*vec3(1.41,.88,.76),1.-spring-summer);
      forest*=mix(vec3(1.),vec3(.046,.099,.23),night)*mix(vec3(1.),vec3(.49,.64,.76),rain);
      vec3 haze=mix(vec3(.206,.26,.344),vec3(.177,.226,.283),rain);
      haze=mix(haze,vec3(.013,.025,.06),night);
      forest=mix(forest,haze,clamp(1.-exp(-d*(.0038+rain*.009+night*.003)),0.,.89));
      if(d>140.)forest=mix(forest,panorama(normalize(ray)),smoothstep(140.,360.,d));
      gl_FragColor=vec4(forest,1.);
    }`,
  })
  const hills = new T.Mesh(surface(pos, indices, uv, colors), mat)
  hills.renderOrder = 50
  return hills
}

// Irregular fans of sasa, silver grass and azalea, with occluded roots.
export function shrub(g, mat, r, p, H, kind) {
  const pos = [],
    uv = [],
    ix = [],
    col = [],
    rot = r() * Math.PI,
    shade = 0.58 + 0.36 * r()
  for (let j = 0; j < 2; j++) {
    const a = rot + j * 1.57
    for (let row = 0; row < 3; row++) {
      const t = row * 0.5,
        w = H * (0.63 + 0.12 * r())
      for (const d of [-1, 1]) {
        const i = pos.length / 3
        pos.push(p.x + d * w * Math.cos(a) + 0.13 * t * t, p.y + H * (t - 0.13), p.z + d * w * Math.sin(a))
        const u = (kind + (d === 1 ? 0.989 : 0.011)) / 3
        uv.push(u, t)
        const light = shade * (0.27 + 0.85 * t)
        col.push(light * 0.94, light, light * 0.86)
        if (row && d === 1) ix.push(i - 3, i - 2, i, i - 3, i, i - 1)
      }
    }
  }
  mesh(g, surface(pos, ix, uv, col), mat, 0, 0, 0, false)
}

// Cable sag, sheaves and a pair of observation cabins above the start.
export function ropeway(group, m) {
  const g = new T.Group()
  const line = (a, b, d) => beam(g, m.iron, a, b, d)
  for (const x of [-41, 14]) {
    const h = x === 14 ? 19 : 13
    for (const side of [-1, 1]) {
      line([x + side * 1.4, -18, -42], [x + side * 0.29, h, -42], 0.34)
      for (let i = -3; i < h - 3; i += 3)
        line([x + side * 0.61, i, -42], [x - side * 0.61, i + 3, -42], 0.104)
    }
    box(g, m.iron, x, h, -42, 1, 0.52, 7.5)
    for (const d of [-1, 1])
      for (const off of [-0.51, 0, 0.51]) {
        cylinder(g, m.zinc, x + off, h + 0.32, -42 + d * 2.96, 0.238, 0.25, 12).rotation.x = Math.PI / 2
      }
  }
  const y = (x) => 13.55 + ((x + 41) * 6) / 55 - 1.76 * Math.sin(((x + 41) * Math.PI) / 55)
  for (const side of [-1, 1]) {
    const z = -42 + side * 2.96
    for (let x = -41; x < 14; x += 2.5) line([x, y(x), z], [x + 2.5, y(x + 2.5), z], 0.055)
    line([-90, 9, z], [-41, y(-41), z], 0.056)
    line([14, y(14), z], [87, 41, z], 0.056)
    const x = side < 0 ? -11 : 6,
      h = y(x)
    line([x, h, z], [x, h - 1.9, z], 0.112)
    box(g, m.iron, x, h, z, 0.94, 0.25, 0.23)
    box(g, m.plaster, x, h - 1.9, z, 3.25, 0.24, 1.98)
    box(g, m.cloth, x, h - 2.64, z, 3.09, 1.37, 1.82)
    for (const t of [-1.48, -0.5, 0.5, 1.48]) box(g, m.sill, x + t, h - 2.64, z, 0.083, 1.4, 1.853)
    box(g, m.gate, x, h - 3.65, z, 3.16, 0.81, 1.92)
    box(g, m.plaster, x, h - 3.32, z, 3.19, 0.14, 1.95)
    box(g, m.iron, x, h - 4.1, z, 2.89, 0.16, 1.7)
  }
  batch(g)
  group.add(g)
}
