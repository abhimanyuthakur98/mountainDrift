import { T, texture, paint, basic } from './mesh.js'
import { random, mix, clamp } from './drive.js'
import { weather } from './weather.js'
import { sunDir } from './render.js'
import roadURL from '../assets/packed/asphalt.webp'
import stoneURL from '../assets/packed/stone.webp'
export { roadURL, stoneURL }

function noise(seed) {
  const rand = random(seed),
    g = Float32Array.from({ length: 65536 }, rand)
  function cell(x, y, mask) {
    return g[(x & mask) + ((y & mask) << 8)]
  }
  return (u, v, n) => {
    const mask = n - 1,
      x = Math.floor((u *= n)),
      y = Math.floor((v *= n))
    let fx = u - x,
      fy = v - y
    fx *= fx * (3 - 2 * fx)
    fy *= fy * (3 - 2 * fy)
    return mix(
      mix(cell(x, y, mask), cell(x + 1, y, mask), fx),
      mix(cell(x, y + 1, mask), cell(x + 1, y + 1, mask), fx),
      fy,
    )
  }
}
function tile(t) {
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  return t
}
function asphalt(reflection, aggregate) {
  const n = 1024,
    size = n * n,
    r = random(121),
    value = noise(82)
  const source = document.createElement('canvas')
  source.width = source.height = n
  const context = source.getContext('2d', { willReadFrequently: true })
  context.drawImage(aggregate.image, 0, 0, n, n)
  const scan = context.getImageData(0, 0, n, n).data
  const height = new Float32Array(size),
    albedo = new Uint8Array(size * 4),
    orm = new Uint8Array(size * 4),
    normal = new Uint8Array(size * 4)
  for (let i = 0; i < size; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n
    const a =
      value(u, v, 4) * 0.48 + value(u, v, 16) * 0.26 + value(u, v, 32) * 0.14 + value(u, v, 128) * 0.12
    const valueAtPixel = scan[4 * i + 1]
    const gravel = (valueAtPixel - 65) / 88 + (r() - 0.5) * 0.32
    const wet = clamp((a + 0.022 * gravel - 0.49) * 7)
    const base = clamp(valueAtPixel * 0.88 + 10 + (a - 0.5) * 19 + gravel * 13 - wet * 7, 11, 192)
    albedo.set([base, base + 2, base + 4, 255], i * 4)
    height[i] = (gravel * 0.57 + a) * (1 - 0.49 * wet)
    orm.set(
      [clamp(0.92 + 0.21 * gravel) * 255, (0.9 - 0.54 * wet) * 255, Math.floor(wet * 255), 255],
      i * 4,
    )
  }
  for (let i = 0; i < size; i++) {
    const slope = height[i] - height[i % n === 0 ? i + n - 1 : i - 1]
    normal.set(
      [128 + slope * 107, 128 + (height[i] - height[(i + size - n) % size]) * 107, 248, 255],
      i * 4,
    )
  }
  function map(data, color = false) {
    const t = new T.DataTexture(data, n, n)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.generateMipmaps = true
    t.anisotropy = 8
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    if (color) t.colorSpace = T.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const packed = map(orm)
  const mat = paint(0xffffff, 0.94, 0, {
    map: map(albedo, true),
    normalMap: map(normal),
    normalScale: new T.Vector2(0.54, 0.54),
    roughnessMap: packed,
    aoMap: packed,
    vertexColors: true,
    envMapIntensity: 0.31,
  })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...weather,
      mirror: reflection.map,
      projectMirror: reflection.matrix,
      reflections: reflection.amount,
    })
    shader.vertexShader =
      'uniform mat4 projectMirror;varying vec4 planar;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nplanar=projectMirror*modelMatrix*vec4(position,1.);',
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      // Integrate lane markings in the pavement, sharing its normals, wear
      // and reflected light. Derivative-based antialiasing keeps distant lines stable.
      vec2 coords = vMapUv*7.;
      float x=abs(coords.x);
      float sharp=texture2D(map,vMapUv).g;
      float worn=texture2D(map,vec2(vMapUv.x*.83,vMapUv.y*.51)).g;
      float grit=texture2D(map,vec2(vMapUv.x*2.7,vMapUv.y*2.7)).g;
      float grain=clamp((sharp*.45+grit*.35+worn*.2)*10.,0.,1.);
      float edge=clamp(fwidth(coords.x),.002,.24);
      float fleck=clamp(.018*(grain-.64),-.01,.008);
      float yellow=1.-smoothstep(.072-edge,.072+edge,abs(x-.124)-fleck);
      float white=1.-smoothstep(.089-edge,.089+edge,abs(x-5.17)-fleck);
      float wear=clamp(grain*1.65+.04,.08,1.)*(.57+.47*grain);
      float lane=abs(abs(x-2.64)-.872);
      float tracks=1.-.19*exp(-lane*lane*5.8);
      diffuseColor.rgb*=tracks*(.79+3.8*worn);
      if(parking>.5){
        // Painted bay edges, angled towards the overlook.
        vec2 bay=mat2(.58,-.815,.815,.58)*(coords-vec2(1.38,0.));
        float stripe=abs(mod(bay.x,3.17)-1.585);
        yellow=0.;
        white=(1.-smoothstep(.044,.068,stripe))*step(-3.38,bay.y)*step(bay.y,2.52);
        white=max(white,1.-smoothstep(.047,.074,abs(bay.y-2.52)));
      }
      // Offset resurfacing seams and eroded aggregate along the verge.
      float shoulder=smoothstep(3.57,5.51,x);
      float resurfaced=texture2D(map,vMapUv*.267+vec2(.34,.19)).r;
      float seam=abs(coords.x+1.47-.14*sin(coords.y*.21)-.12*worn);
      float crack=(1.-smoothstep(.008,.022+edge,seam))*smoothstep(.024,.09,resurfaced);
      diffuseColor.rgb*=1.-.42*crack*(1.-parking)-shoulder*(.39-.61*resurfaced)+.5*(worn-.07);
      diffuseColor.rgb*=1.-.48*rain-.21*parking;
      if(summer>.5&&parking<.5){
        // Weathered anti-skid stripes on the steeper switchback approaches.
        float zone=smoothstep(1220.,1270.,coords.y)*(1.-smoothstep(2100.,2120.,coords.y));
        float strip=1.-smoothstep(.46,.54,abs(mod(coords.y,3.)-1.5));
        float pigment=zone*strip*step(.36,x)*step(x,4.94)*wear*(1.-smoothstep(30.,54.,length(vViewPosition)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.057,.031)*(.55+grain),clamp(pigment*.71,0.,.87));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.39,.029),yellow*wear);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.91,.79),white*wear);
    `,
    )
    shader.fragmentShader =
      'uniform sampler2D mirror;varying vec4 planar;uniform float reflections, parking, clock;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 uvMirror=planar.xy/planar.w*.5+.5;
      vec2 bump=texture2D(normalMap,vNormalMapUv).rg-.5;
      float wet=texture2D(roughnessMap,vRoughnessMapUv).b;
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
      float water=clamp(wet*.74+.19*parking+.25*night+.58*rain,0.,1.);
      vec2 waviness=bump*vec2(.047,.18)*(1.45-water);
      if(rain>.5){
        vec2 tile=coords*3.1;
        float seed=fract(sin(dot(floor(tile),vec2(96.17,4.7)))*6734.51);
        float age=fract(seed+clock*1.45);
        vec2 drop=fract(tile)-vec2(.27+.44*seed,.5);
        float ring=length(drop)-age*.31;
        waviness+=drop*.108*exp(-abs(ring)*71.)*(1.-age);
      }
      vec2 sampleUV=uvMirror+waviness;
      vec3 reflection=texture2D(mirror,sampleUV).rgb;
      vec2 blur=vec2(.002,.016)*(1.-wet*.62);
      reflection=.45*reflection+.275*(texture2D(mirror,sampleUV+blur).rgb+texture2D(mirror,sampleUV-blur).rgb);
      float fade=1.-smoothstep(19.,58.,length(vViewPosition));
      float visibility=smoothstep(0.,.04,min(min(sampleUV.x,1.-sampleUV.x),min(sampleUV.y,1.-sampleUV.y)));
      float sheen=(.042+water*.47)*(.23+fresnel)+parking*(.075+.1*water);
      outgoingLight=mix(outgoingLight,reflection,clamp(sheen*reflections*fade*visibility,0.,.82));
      // Pool of amber light directly below each overhanging road lamp.
      if(parking<.5){
        float pool=mod(coords.y+9.,44.)-22.;
        vec2 dist=vec2(coords.x-3.45,pool)*vec2(.235,.16);
        outgoingLight+=vec3(1.,.48,.16)*exp(-dot(dist,dist))*(night+.4*rain)*(.06+diffuseColor.rgb*1.82);
      }
      #include <opaque_fragment>`,
      )
  }
  return mat
}
function blocks(t) {
  const mat = paint(0xbcbec8, 0.95, 0, {
    map: tile(t),
    bumpMap: t,
    bumpScale: 0.085,
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float dirt=texture2D(map,vMapUv*.34).g;
      float lichen=texture2D(map,vMapUv*.89+.2).r;
      float seepage=texture2D(map,vMapUv*vec2(2.21,.26)).r;
      float moss=smoothstep(.11,.43,dirt*.72+lichen*.55+seepage*.7);
      diffuseColor.rgb*=mix(vec3(.52,.61,.58),vec3(.69,.76,.68),moss)+clamp(dirt*2.3,0.,.78);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.81,.34),moss*.81);
      diffuseColor.rgb*=1.-.3*rain;

    `,
    )
  }
  return mat
}
function barrier() {
  const r = random(58)
  const t = texture(512, 256, (c, w, h) => {
    const img = c.createImageData(w, h)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const grime = 28 * (1 - Math.sin((Math.PI * i) / w)) ** 3 + 25 * (r() - 0.5)
        const v = clamp(225 - grime, 80, 255)
        img.data.set([v, v - 2, v - 6, 255], (w * j + i) * 4)
      }
    c.putImageData(img, 0, 0)
    for (let j = 0; j < 750; j++) {
      const x = r() * 512
      c.fillStyle = r() > 0.12 ? 'rgba(55,43,28,.065)' : 'rgba(119,70,32,.19)'
      c.fillRect(x, r() * 256, 0.25 + r() * 1.9, 2 + r() * 67)
    }
    c.fillStyle = '#47443d'
    c.fillRect(0, 0, 512, 1.6)
    c.fillStyle = '#efe6c7'
    c.fillRect(0, 1.6, 512, 1.4)
  })
  return paint(0xf3f2f0, 0.34, 0.48, { map: tile(t), side: T.DoubleSide })
}
// Mottled loam and fine moss beneath the trees. The grass uses the neutral
// texel at (0,0) so that its per-vertex tints survive the shared batch.
function forestFloor() {
  const patch = noise(711)
  const r = random(271)
  const map = texture(512, 512, (c, w, h) => {
    const image = c.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w,
          v = y / h
        const a = patch(u, v, 8) * 0.42 + patch(u, v, 32) * 0.33 + patch(u, v, 128) * 0.25
        const grit = r() - 0.5
        const t = clamp(0.38 + 0.73 * a + grit * 0.45)
        const offset = (y * w + x) * 4
        image.data[offset] = t * (237 + 18 * a)
        image.data[offset + 1] = t * (205 + 65 * a)
        image.data[offset + 2] = t * (195 + 54 * a)
        image.data[offset + 3] = 255
      }
    c.putImageData(image, 0, 0)
    for (let i = 0; i < 3200; i++) {
      c.fillStyle = r() < 0.6 ? '#35281894' : '#eed687ac'
      c.beginPath()
      c.ellipse(r() * w, r() * h, 0.7, 1 + r() * 2, 6.28 * r(), 0, 6.29)
      c.fill()
    }
    for (const x of [-1, w - 1])
      for (const y of [-1, h - 1]) {
        c.fillStyle = '#bcbcbc'
        c.fillRect(x, y, 2, 2)
      }
  })
  return paint(0xffffff, 1, 0, { map: tile(map), vertexColors: true, side: T.DoubleSide })
}

function leaves(tex) {
  // Backlighting through thin leaves approximates subsurface scattering.
  const mat = basic(0xffffff, { map: tex, side: T.DoubleSide, alphaTest: 0.39, vertexColors: true })
  mat.customProgramCacheKey = () => 'understory'
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather)
    shader.uniforms.sunDir = { value: sunDir }
    shader.vertexShader =
      'varying vec3 look;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nlook=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;',
      )
    shader.fragmentShader =
      'uniform float spring;uniform vec3 sunDir;varying vec3 look;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float through=pow(max(dot(normalize(look),sunDir),0.),5.);
      float natural=dot(diffuseColor.rgb,vec3(.23,.62,.15));
      diffuseColor.rgb=mix(vec3(natural),diffuseColor.rgb,.88);
      diffuseColor.rgb*=vec3(.56,.64,.73)+vec3(.58,.46,.22)*through;
      // Filtered light across the canopy. Positions are stable as the car moves.
      vec3 branch=look+cameraPosition;
      float mottling=sin(branch.x*.53+branch.z*.77+sin(branch.y*1.73))*sin(branch.y*.74+branch.z*.56);
      diffuseColor.rgb*=.9+.22*mottling;
      diffuseColor.rgb+=through*natural*vec3(.12,.04,.014);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.036,.086,.25),night)*mix(vec3(1.),vec3(.38,.52,.61),rain);
    `,
      )
  }
  return mat
}
export function materialSet({ roadMap, stoneMap, understory }, reflection) {
  return {
    asphalt: asphalt(reflection, roadMap),
    wall: blocks(stoneMap),
    brush: leaves(understory),
    mirror: paint(0xa5bbca, 0.135, 0.88, { envMapIntensity: 1.12 }),
    rim: paint(0xe95010, 0.35, 0.2),
    iron: paint(0x36383a, 0.68, 0.43),
    basalt: paint(0x807865, 0.91, 0.01, { map: stoneMap, vertexColors: true, side: T.DoubleSide }),
    white: paint(0xf5f0d9, 0.7),
    yellow: paint(0xff981c, 0.56),
    ground: forestFloor(),
    metal: barrier(),
    zinc: paint(0x878583, 0.41, 0.48),
    dark: paint(0x424045, 0.7),
    post: paint(0xe8e1d3, 0.55),
    cable: basic(0x231d26),
    reflector: basic(0xff7821),
    cedar: paint(0x442318, 0.84),
    gate: paint(0xd83415, 0.55),
    black: paint(0x221b23, 0.45),
    skid: basic(0x18151a, {
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
      vertexColors: true,
      side: T.DoubleSide,
    }),
  }
}
