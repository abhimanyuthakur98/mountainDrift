import { T, paint, texture } from './mesh.js'
import { weather } from './weather.js'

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
        outgoingLight*=.28;
        outgoingLight+=clear*(.18+.51*fres)*vec3(.78,.9,1.);
        outgoingLight+=vec3(.014,.02,.024)*(.25+max(0.,R.y));
        float tint=smoothstep(.84,1.31,panelPos.y);
        outgoingLight*=.42+.63*tint;
        outgoingLight*=1.-.46*smoothstep(1.2,1.275,panelPos.y);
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
        outgoingLight+=clear*(.157+.70*fres);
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

export function rearLens() {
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
