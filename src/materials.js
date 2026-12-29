import { T, texture, paint, basic } from './mesh.js'
import { random, mix, clamp } from './drive.js'
import { weather } from './weather.js'
import { sunDir } from './render.js'
import maples from '../assets/maples.png'
import roadURL from '../assets/asphalt.png'
import stoneURL from '../assets/stone.png'
import cedarURL from '../assets/cedars.png'
export { maples, roadURL, stoneURL, cedarURL }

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
      diffuseColor.rgb*=1.-.48*rain-.21*parking;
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
      diffuseColor.rgb*=vec3(.59,.64,.62)+clamp(dirt*2.3,0.,.78);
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
function leaves(tex, evergreen = false) {
  // Backlighting through thin leaves approximates subsurface scattering.
  const mat = basic(0xffffff, { map: tex, side: T.DoubleSide, alphaTest: 0.39, vertexColors: true })
  mat.customProgramCacheKey = () => (evergreen ? 'cedars' : 'seasonal')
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
      ${
        evergreen
          ? ''
          : `if(spring>.5){
       // Use the source leaves' local contrast for the petals and retain dark bark.
       float bloom=clamp(diffuseColor.r*.86+natural*.48,0.,1.);
       vec3 pink=vec3(1.05,.58,.7)*bloom+vec3(.01,.008,.014);
       pink+=vec3(.02,.3,.21)*pow(bloom,3.);
       diffuseColor.rgb=mix(diffuseColor.rgb,pink,smoothstep(.025,.15,bloom));
      }`
      }
      diffuseColor.rgb*=vec3(.63,.68,.79)+vec3(.51,.38,.17)*through;
      diffuseColor.rgb+=through*natural*vec3(.12,.04,.014);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.036,.086,.25),night)*mix(vec3(1.),vec3(.38,.52,.61),rain);
    `,
      )
  }
  return mat
}
export function materialSet({ leafMap, roadMap, stoneMap, cedarMap }, reflection) {
  return {
    asphalt: asphalt(reflection, roadMap),
    wall: blocks(stoneMap),
    fir: leaves(cedarMap, true),
    leaves: leaves(leafMap),
    white: paint(0xf5f0d9, 0.7),
    yellow: paint(0xff981c, 0.56),
    ground: paint(0xffffff, 1, 0, { vertexColors: true, side: T.DoubleSide }),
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
