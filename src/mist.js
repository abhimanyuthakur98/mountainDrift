import { T } from './mesh.js'
import { random } from './drive.js'

// Tileable value noise. Build once, then move through it on the GPU.
export function mistField() {
  const size = 256,
    data = new Uint8Array(size * size)
  const r = random(486)
  const ease = (t) => t * t * (3 - 2 * t)
  for (let period = 4, weight = 122; period <= 64; period *= 2, weight *= 0.52) {
    const grid = Float32Array.from({ length: period * period }, () => r())
    const get = (x, y) => grid[(x % period) + (y % period) * period]
    for (let y = 0; y < size; y++) {
      const v = (y * period) / size,
        j = Math.floor(v),
        b = ease(v - j)
      for (let x = 0; x < size; x++) {
        const u = (x * period) / size,
          i = Math.floor(u),
          a = ease(u - i)
        const near = get(i, j) * (1 - a) + get(i + 1, j) * a
        const far = get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a
        data[x + y * size] += Math.round(weight * (near * (1 - b) + far * b))
      }
    }
  }
  const map = new T.DataTexture(data, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Integrate from fixed distances along the view ray. A bank stays put as a
// tree or a ridge crosses it, and the depth buffer stops mist at that surface.
export const mistShader = `
uniform mat4 fromClip;
uniform vec3 viewer,lightDir;
uniform float clock,rain,night,summer,spring;
uniform sampler2D windMap;
vec3 mountainMist(vec3 color,float depth){
  vec3 ray=(fromClip*vec4(v*2.-1.,0.,1.)).xyz;
  float distanceToScene=depth*length(ray);
  vec3 dir=normalize(ray);
  if(distanceToScene<18. || dir.y>.19)return color;
  vec2 drift=vec2(1.86+.84*rain,-.74+.32*summer)*clock;
  float density=0.;
  for(int i=0;i<7;i++){
    if(rays<.5 && i>=4)break;
    float t=float(i)*(rays<.5?1.82:1.);
    float dist=23.+t*(16.+4.6*t);
    float through=smoothstep(dist*.72,dist*1.22,distanceToScene);
    if(through==0.)break;
    vec3 p=viewer+dir*dist;
    vec2 uv=(p.xz-drift+vec2(.61,-.43)*p.y)/181.;
    float cloud=texture2D(windMap,uv).r;
    float detail=texture2D(windMap,uv*2.76+drift*.003).r;
    float altitude=p.y+cloud*23.+detail*6.;
    float height=abs(fract(altitude/58.)-.5)*2.;
    float wisps=smoothstep(.34,.641,cloud+.46*(detail-.5));
    float layer=1.-smoothstep(.06,.75+.18*rain,height);
    density+=through*wisps*(.16+layer)*(.56+smoothstep(27.,120.,dist));
  }
  float falloff=1.-smoothstep(-.052,.188,dir.y);
  float cover=(.237+.062*summer-.022*spring+.168*rain)*(rays<.5?1.82:1.);
  float opacity=(.56+.12*rain)*(1.-exp(-density*cover))*falloff;
  float scatter=pow(max(0.,dot(dir,lightDir)),7.);
  vec3 mist=mix(vec3(.55,.59,.68),vec3(1.02,.78,.56),scatter);
  mist=mix(mist,vec3(.32,.418,.51),rain);
  mist=mix(mist,vec3(.031,.056,.098),night);
  return mix(color,mist,opacity);
}
`
