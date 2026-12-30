import { T } from './mesh.js'
import { at, grade, clamp, mix } from './drive.js'
import { weather, rainfall } from './weather.js'
import { mistShader, mistField } from './mist.js'

const pi = Math.PI
export const skyTexture = { value: null }
const reflectionMaps = new WeakMap()
export function setPanorama(scene, texture) {
  skyTexture.value = texture
  if (!reflectionMaps.has(texture)) reflectionMaps.set(texture, envMap(texture.image))
  scene.environment = reflectionMaps.get(texture)
}
export const sunDir = new T.Vector3(-0.395, 0.092, -0.91).normalize()
const bearing = 0.044,
  span = 2.02
// Wrap the vista onto the horizon. Extend the outer foothills behind the camera.
function envMap(image) {
  const w = 1024,
    h = 512
  const c = document.createElement('canvas')
  c.width = image.width
  c.height = image.height
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  const src = ctx.getImageData(0, 0, c.width, c.height).data
  const lut = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
  const data = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lat = (y / h - 0.5) * pi,
        lon = (x / w - 0.5) * 2 * pi
      const dx = Math.cos(lon) * Math.cos(lat),
        dz = Math.sin(lon) * Math.cos(lat),
        dy = Math.sin(lat)
      const a = Math.atan2(dx, -dz) - bearing
      let u = clamp(0.5 + a / span)
      // Limit the wrapped foothills to the outer edges so the sun only appears once.
      if (Math.abs(a) > span / 2)
        u -= Math.sign(a) * 0.165 * (1 - Math.abs((((Math.abs(a) - span / 2) * 2.95) % 2) - 1))
      const v = clamp(0.592 - lat / 0.739)
      const j = 4 * (Math.round(v * (c.height - 1)) * c.width + Math.round(u * (c.width - 1)))
      const spot = Math.pow(Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z), 6800)
      for (let k = 0; k < 3; k++) {
        const valley = clamp((lat + 0.31) * 7)
        const radiance =
          mix(0.065, lut[src[j + k]] * (0.78 + clamp(lat + 0.3) * 0.54), valley) + [68, 42, 20][k] * spot
        data[4 * (y * w + x) + k] = T.DataUtils.toHalfFloat(radiance)
      }
      data[4 * (y * w + x) + 3] = 15360
    }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  t.magFilter = t.minFilter = T.LinearFilter
  t.mapping = T.EquirectangularReflectionMapping
  t.needsUpdate = true
  return t
}

export const skyShader = `uniform sampler2D sky;uniform vec3 sun;
  uniform float night,rain,summer;
  vec3 panorama(vec3 d){
    float a=atan(d.x,-d.z)-${bearing};
    float u=0.5+a/${span};
    float edge=max(0.,abs(a)-${span / 2});
    u=clamp(u,0.,1.)-sign(a)*.165*(1.-abs(mod(edge*2.95,2.)-1.));
    float v=mix(.436+asin(d.y)/.675,.36+asin(d.y)/.488,summer);
    v+=smoothstep(0.,.55,edge)*(.019*sin(a*8.+v*4.)+.007*sin(a*19.-v*5.));
    vec3 color=texture2D(sky,vec2(u,v)).rgb;
    // Let the two outer foothills meet behind the camera.
    if(abs(a)>2.85)color=mix(color,texture2D(sky,vec2(.12,v)).rgb,smoothstep(2.85,3.08,abs(a)));
    // Valleys cool and lose contrast as the view approaches the waterline.
    float haze=(1.-smoothstep(.01,.49,abs(d.y)))*.042;
    color=mix(color,vec3(.54,.64,.78),haze);
    // Avoid stretching the last row into vertical bands above the panorama.
    color=mix(color,vec3(.139,.266,.506),smoothstep(.852,1.04,v));
    if(night>.5) {
      float luminance=dot(color,vec3(.24,.64,.12));
      vec3 blue=vec3(.002,.006,.018)+vec3(.038,.09,.205)*pow(luminance,.94);
      vec2 skyUV=vec2(a,asin(d.y));
      vec2 star=skyUV*257.;
      float hash=fract(sin(dot(floor(star),vec2(345.1,431.3)))*5145.8);
      blue+=smoothstep(.987,1.,hash)*(1.-smoothstep(.07,.45,length(fract(star)-.5)))*smoothstep(.093+.125*exp(-abs(a)*5.),.267,d.y)*.51;
      float moon=length(skyUV-vec2(-.27,.153));
      blue+=vec3(.68,.81,1.)*((1.-smoothstep(.019,.021,moon))*1.6+exp(-moon*19.)*.22);
      color=blue;
    }
    else if(rain>.5) {
      float mist=dot(color,vec3(.2126,.7152,.0722));
      color=vec3(.044,.066,.087)+vec3(.21,.265,.32)*mist;
    }
    else color+=vec3(2.,1.24,.6)*pow(max(0.,dot(sun,d)),5100.);
    return color;
  }`
// Fade far switchbacks into their corresponding point in the mountain panorama.
export function valleyFog(material, sky) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-valley'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    Object.assign(shader.uniforms, weather)
    shader.uniforms.sky = skyTexture
    shader.uniforms.sun = { value: sunDir }
    shader.vertexShader =
      'varying vec3 viewRay;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nviewRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;',
      )
    shader.fragmentShader =
      skyShader +
      'varying vec3 viewRay;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
      #include <fog_fragment>
      if(dot(viewRay,viewRay)>5625.){
        vec3 backdrop=panorama(normalize(viewRay));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,backdrop,smoothstep(75.,146.,length(viewRay)));
      }`,
      )
  }
}
function skyDome(scene, sky) {
  const sphere = new T.Mesh(
    new T.SphereGeometry(470, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { ...weather, sky: skyTexture, sun: { value: sunDir } },
      vertexShader: `varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
      fragmentShader:
        skyShader +
        `varying vec3 dir;
    void main(){gl_FragColor=vec4(panorama(normalize(dir)),1.);}`,
    }),
  )
  sphere.frustumCulled = false
  sphere.renderOrder = 100
  scene.add(sphere)
  setPanorama(scene, sky)
  scene.environmentIntensity = 0.52
}
export function pipeline(canvas, sky) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.09, 570)
  skyDome(scene, sky)
  scene.fog = new T.FogExp2(0xc4acac, 0.0058)
  const sun = new T.DirectionalLight(0xffd098, 3.42)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 28, bottom: -28, near: 0.2, far: 145 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00031
  sun.shadow.normalBias = 0.023
  const fill = new T.HemisphereLight(0xfff5fb, 0xbd9790, 1.19)
  scene.add(sun, sun.target, fill)
  const drops = rainfall(scene)
  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const dest = new T.WebGLRenderTarget(1, 1, { type, samples: 2, depthTexture: depth })
  const mirror = new T.WebGLRenderTarget(480, 270)
  const reflected = new T.PerspectiveCamera(),
    mat = new T.Matrix4()
  // A small local reflection probe supplies sharp moving trees, barriers and sky
  // on the clearcoat. Render one face per moving frame after the initial capture.
  const cube = new T.WebGLCubeRenderTarget(192, { type, minFilter: T.LinearFilter, generateMipmaps: false })
  const probe = new T.CubeCamera(0.14, camera.far, cube)
  const local = { map: { value: cube.texture }, enabled: { value: 0 } }
  let face = 0,
    lastProbe = -100,
    car
  const attach = (model) => {
    car = model
  }
  const reflection = { map: { value: mirror.texture }, matrix: { value: mat }, amount: { value: 1 } }
  const quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    ...weather,
    windMap: { value: mistField() },
    fromClip: { value: new T.Matrix4() },
    viewer: { value: camera.position },
    lightDir: { value: sunDir },
    frame: { value: dest.texture },
    depthBuffer: { value: depth },
    pixels: { value: new T.Vector2() },
    sun: { value: new T.Vector3() },
    speed: { value: 0 },
    impact: { value: 0 },
    aspect: { value: 1 },
    rays: { value: 1 },
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform sampler2D frame;
    uniform float speed,aspect,rays,impact;uniform vec3 sun;varying vec2 v;
    uniform sampler2D depthBuffer;
    uniform vec2 pixels;
    float eyeDepth(vec2 st){
      float z=texture2D(depthBuffer,st).r;
      return .09/(1.-z*(1.-.09/570.));
    }
    // Opposing screen-space samples cancel the depth gradient of flat
    // surfaces while retaining creases under the wing, wheel wells and rails.
    float cavity(vec2 st,float depth) {
      float shade=0.;
      float radius=clamp(.105/depth,.0016,.036);
      vec2 basis=vec2(1./aspect,1.);
      vec2 q=vec2(.94,.342);
      for(int i=0;i<6;i++){
        vec2 offset=q*basis*radius*(.16+float(i)*.152);
        float a=depth-eyeDepth(st+offset);
        float b=depth-eyeDepth(st-offset);
        float eps=.002*depth;
        float occ=clamp(a/(abs(a)+.025)+b/(abs(b)+.025)-eps,0.,1.);
        shade+=occ*(1.-smoothstep(.12,.68,min(abs(a),abs(b))));
        q=mat2(.362,.932,-.932,.362)*q;
      }
      return 1.-shade*.083;
    }
    ${mistShader}
    void main(){
      vec2 dv=v-vec2(.5,.52);vec3 c=texture2D(frame,v).rgb;
      float edge=smoothstep(.14,.54,length(dv*vec2(1.,.7)));
      if(speed>.01&&edge>.01){
        vec2 trail=dv*speed*edge*.0065;
        for(int i=1;i<6;i++)c+=texture2D(frame,v-trail*float(i)).rgb;
        c/=6.;
      }
      float z=eyeDepth(v);
      if(rays>0.){
        if(z<37.) c*=mix(cavity(v,z),1.,smoothstep(17.,37.,z));
        // Small highlight halo on sunlit metal and light lenses.
        vec3 glow=vec3(0.);
        for(int i=0;i<8;i++){
          float a=float(i)*2.40;
          vec2 offset=vec2(cos(a),sin(a))*pixels*(1.6+float(i)*1.12);
          vec3 tap=texture2D(frame,v+offset).rgb;
          glow+=clamp(tap-.73,0.,2.2);
        }
        c+=glow*.032;
      }
      // Screen-space light scattering, filtered by occluders between here and the sun.
      if(sun.z>0.&&rays>0.){
        vec2 delta=sun.xy-v;
        float r=length(delta*vec2(aspect,1.));
        float dust=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.);
        float shaft=0.;
        for(int i=0;i<12;i++){
          vec3 light=texture2D(frame,v+delta*(float(i)+dust)/12.).rgb;
          shaft+=smoothstep(.56,1.1,light.r*.64+light.g*.36);
        }
        c+=vec3(1.,.57,.25)*shaft*.013*exp(-r*2.3)*sun.z;
      }
      c=mountainMist(c,z);
      // Gentle shoulder on highlights, cool shadow lift and warm midtones.
      c=max(vec3(0.),c);
      c*=1.054;
      vec3 over=max(vec3(0.),c-.72);
      c=min(c,vec3(.72))+.28*(1.-exp(-over/.28));
      float l=dot(c,vec3(.2126,.7152,.0722));
      // Compress vivid foliage while preserving amber highlights and cool fill.
      c=mix(vec3(l),c,.916)*vec3(1.017,1.009,.991);
      c+=vec3(-.002,.003,.009)*exp(-l*8.);
      c=pow(max(c,vec3(0.)),vec3(1.071,1.048,1.031))+vec3(.001,.002,.004)*(1.-l);
      c*=1.-.31*dot(dv,dv);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      // Use the existing full-screen pass for the rail flash.
      float edgeHit=smoothstep(.26,.71,length(v-.5));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.188,.063),edgeHit*impact*.53);
    }`,
    }),
  )
  let quality = 'High',
    frame = 0
  function resize(q = quality) {
    quality = q
    const w = innerWidth,
      h = innerHeight,
      low = q === 'Lite'
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    uniforms.aspect.value = w / h
    uniforms.rays.value = low ? 0 : 1
    const px = Math.min(devicePixelRatio, Math.sqrt((low ? 810000 : 2280000) / (w * h)))
    renderer.setSize(w * px, h * px, false)
    if (dest.samples !== (low ? 0 : 4)) dest.dispose()
    dest.samples = low ? 0 : 4
    uniforms.pixels.value.set(1 / (w * px), 1 / (h * px))
    dest.setSize(Math.floor(w * px), Math.floor(h * px))
    mirror.setSize(480, Math.round((480 * h) / w))
    reflection.amount.value = low ? 0 : 1
    // Keep the light layout stable when changing quality. Removing the
    // caster forces every material to link a second shader on the next run.
    renderer.shadowMap.autoUpdate = !low
    sun.shadow.intensity = low ? 0 : 1
    frame = 0
    lastProbe = -100
  }
  resize()
  function atmosphere(mode, parked) {
    const night = mode === 'night',
      rain = mode === 'rain'
    weather.parking.value = +parked
    weather.night.value = +night
    weather.rain.value = +rain
    drops.visible = rain
    sun.color.setHex(night ? 0x89baff : rain ? 0xd4e3ff : 0xffd098)
    sun.intensity = night ? 0.58 : rain ? 1.02 : 3.42
    fill.color.setHex(night ? 0x7ebaff : rain ? 0xc2d9ff : 0xfff5fb)
    fill.groundColor.setHex(night ? 0x4c3a64 : rain ? 0x908da6 : 0xbd9790)
    fill.intensity = night ? 0.46 : rain ? 1.47 : 1.19
    scene.environmentIntensity = night ? 0.058 : rain ? 0.28 : 0.52
    scene.fog.color.setHex(night ? 0x151e39 : rain ? 0x788797 : 0xc4acac)
    scene.fog.density = night ? 0.012 : rain ? 0.014 : 0.0049
    lastProbe = -100
    frame = 0
  }
  const normal = new T.Vector3(),
    ground = new T.Vector3(),
    forward = new T.Vector3()
  const offset = new T.Vector3(),
    point = new T.Vector3()
  function draw(p, elapsed = p.elapsed) {
    weather.clock.value = elapsed
    const parked = weather.parking.value > 0
    const b = at(p.s),
      center = at(p.s + 11)
    sun.target.position.set(center.x, center.y, center.z)
    sun.position
      .copy(sun.target.position)
      .addScaledVector(new T.Vector3(-0.42, 0.367, -0.88).normalize(), 76)
    camera.updateMatrixWorld()
    uniforms.fromClip.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    local.enabled.value = quality === 'High' ? 1 : 0
    if (car?.visible && quality === 'Lite') lastProbe = -100
    if (car?.visible && quality === 'High' && (Math.abs(p.s - lastProbe) > 0.1 || frame === 1)) {
      const all = Math.abs(p.s - lastProbe) > 8 || frame === 1
      car.visible = false
      probe.position.copy(car.position)
      probe.position.y += 1.16
      probe.layers.enable(1)
      renderer.shadowMap.autoUpdate = false
      if (all) {
        probe.update(renderer, scene)
      } else {
        probe.updateMatrixWorld()
        renderer.setRenderTarget(cube, face)
        renderer.render(scene, probe.children[face])
        face = (face + 1) % 6
      }
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = true
      car.visible = true
      lastProbe = p.s
    }
    if (quality === 'High' && (frame++ % 2 === 0 || parked || !p.elapsed)) {
      // Reflect across the local road tangent plane. Exclude asphalt and terrain.
      ground.set(b.x, b.y, b.z)
      normal.set(Math.sin(b.a) * grade(p.s), 1, -Math.cos(b.a) * grade(p.s)).normalize()
      if (parked) normal.set(0, 1, 0)
      offset.copy(camera.position).sub(ground).reflect(normal)
      reflected.position.copy(ground).add(offset)
      camera.getWorldDirection(forward)
      reflected.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal)
      reflected.lookAt(point.copy(reflected.position).add(forward.reflect(normal)))
      reflected.projectionMatrix.copy(camera.projectionMatrix)
      reflected.updateMatrixWorld()
      mat.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse)
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(mirror)
      renderer.render(scene, reflected)
      renderer.shadowMap.autoUpdate = true
    }
    camera.layers.enable(1)
    renderer.setRenderTarget(dest)
    renderer.render(scene, camera)
    point.copy(camera.position).addScaledVector(sunDir, 50).project(camera)
    const vis = clamp((camera.getWorldDirection(forward).dot(sunDir) - 0.54) * 4)
    uniforms.sun.value.set(
      point.x * 0.5 + 0.5,
      point.y * 0.5 + 0.5,
      vis * (1 - weather.night.value - weather.rain.value),
    )
    uniforms.speed.value = clamp((p.speed - 13) / 31)
    uniforms.impact.value = parked ? 0 : clamp(p.hit)
    renderer.setRenderTarget(null)
    renderer.render(quad, quadCamera)
  }
  return { camera, scene, draw, resize, reflection, local, attach, atmosphere }
}
