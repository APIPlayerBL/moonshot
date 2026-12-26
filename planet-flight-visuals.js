import * as T from 'three';
import { createMarsOrb } from './mars-visuals.js';
import { createSolarGlobe } from './planet-environment.js';
import { createExoGlobe } from './exo-environment.js';
import { EXO_ZONES } from './exo-catalog.js';
import { SOLAR_ZONES } from './solar-system.js';
import { ORB_MOLD_GLSL } from './brick-environment.js';

const FOV = 44;
const VIEW = Math.tan(FOV * Math.PI / 360);
const PALETTES = Object.freeze({
  moon: 0x94abc9, mercury: 0xa39ca9, venus: 0xc89268,
  earth: 0x639fda, mars: 0xd8876c, jupiter: 0xd3a391, saturn: 0xdac6a0,
  uranus: 0x75bbc9, neptune: 0x6a87d7,
});
const ATMOSPHERE = Object.freeze({
  venus: .26, earth: .39, mars: .16, jupiter: .19, saturn: .16, uranus: .26, neptune: .29,
});
const CLIP_SKY = [
  'uniform vec3 tint;uniform float aspect;',
  'vec3 spaceColor(vec2 uv){',
  'vec2 q=uv-vec2(.52,.46);q.x*=clamp(aspect,.6,1.8);',
  'float field=exp(-dot(q,q)*4.3);',
  'float drift=(q.y+.24*q.x)*4.0;float diffuse=exp(-drift*drift-q.x*q.x*1.64);',
  'float lower=(q.y+.26*q.x+.18)*6.8;float mist=exp(-lower*lower-q.x*q.x*2.9);',
  'float polar=smoothstep(.15,.80,length(q));',
  'return vec3(.00195,.0032,.0087)*(1.-.32*polar)+tint*(.0077*field+.0034*diffuse)+vec3(.0011,.0013,.0032)*mist;',
  '}',
].join('\n');

function makeMoon() {
  const globe = new T.Mesh(new T.SphereGeometry(1, 44, 30), new T.ShaderMaterial({
    toneMapped:false, fog:false,
    vertexShader:'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 q;',ORB_MOLD_GLSL,
      'float lunarHash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}',
      'float lunarNoise(vec3 x){vec3 a=floor(x),u=fract(x);u=u*u*(3.-2.*u);',
      'return mix(mix(mix(lunarHash(a),lunarHash(a+vec3(1,0,0)),u.x),mix(lunarHash(a+vec3(0,1,0)),lunarHash(a+vec3(1,1,0)),u.x),u.y),',
      'mix(mix(lunarHash(a+vec3(0,0,1)),lunarHash(a+vec3(1,0,1)),u.x),mix(lunarHash(a+vec3(0,1,1)),lunarHash(a+vec3(1,1,1)),u.x),u.y),u.z);}',
      'float hollow(vec3 p,vec3 site,float size,float grain){float r=length(p-normalize(site))/size+grain*.14;',
      'float floorShade=1.-smoothstep(.66,.93,r);float rim=smoothstep(.66,.90,r)*(1.-smoothstep(.91,1.18,r));',
      'float side=dot(p-normalize(site),vec3(-.72,.44,.28))/size;',
      'return -.12*floorShade+rim*(.065+.14*side);}',
      'void main(){vec3 p=normalize(q);float coarse=lunarNoise(p*6.+8.);float rough=lunarNoise(p*31.);float grain=lunarNoise(p*106.)-.5;',
      'float sea=smoothstep(.47,.67,coarse*.75+.25*lunarNoise(p*13.-4.)-.17*p.y);',
      'float cr=hollow(p,vec3(-.27,-.44,.86),.23,grain)+hollow(p,vec3(.46,.22,.85),.19,grain)+hollow(p,vec3(.02,.58,.82),.105,grain);',
      'cr+=hollow(p,vec3(-.61,.14,.79),.14,grain)+hollow(p,vec3(.58,-.40,.74),.087,grain)+hollow(p,vec3(.15,-.68,.74),.10,grain);',
      'cr+=hollow(p,vec3(.23,.05,.97),.065,grain)+hollow(p,vec3(-.43,.57,.70),.08,grain);',
      'vec3 marble=mix(vec3(.455,.49,.59),vec3(.22,.27,.39),sea)+vec3(rough*.090+grain*.043+cr);',
      'float cosine=dot(p,normalize(vec3(-.61,.39,.76)));float light=.14+.84*smoothstep(-.13,.85,cosine);',
      'gl_FragColor=vec4(toyGlobeFinish(max(marble,vec3(0.))*light,p),1.);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  }));
  globe.name = 'moon-crater-globe';
  return { root:globe, globe, dispose(){globe.geometry.dispose();globe.material.dispose();} };
}

function makeSkin(id) {
  if (id === 'moon') return makeMoon();
  if (id === 'mars') {
    const globe = createMarsOrb();
    // Mars uses cached sphere geometry also referenced by telescope gates.
    return { root:globe, globe, dispose:() => globe.material.dispose() };
  }
  return Object.hasOwn(EXO_ZONES, id) ? createExoGlobe(id) : createSolarGlobe(id);
}

function makeHalo(color, strength) {
  const halo = new T.Mesh(new T.SphereGeometry(1.033, 32, 22), new T.ShaderMaterial({
    fog:false, toneMapped:false, transparent:true, depthWrite:false,
    uniforms:{ tint:{value:color.clone()}, strength:{value:strength}, limb:{value:0}, sweep:{value:0} },
    vertexShader:[
      'varying vec3 eye,n;',
      'void main(){vec4 view=modelViewMatrix*vec4(position,1.);eye=-view.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*view;}',
    ].join('\n'),
    fragmentShader:[
      'varying vec3 eye,n;uniform vec3 tint;uniform float strength,limb,sweep;',
      'void main(){vec3 normal=normalize(n);float front=clamp(dot(normal,normalize(eye)),0.,1.);',
      'float light=.22+.78*smoothstep(-.21,.69,dot(normal,normalize(vec3(-.62,.39,.68))));',
      'float glow=pow(1.-front,5.2)*light*strength;',
      'vec2 sweepAxis=vec2(cos(sweep),sin(sweep));',
      'float crescent=pow(1.-front,4.0)*smoothstep(.16,.89,dot(normal.xy,sweepAxis))*limb;',
      'float opacity=min(.24,glow+crescent);if(opacity<.0005)discard;',
      'gl_FragColor=vec4(mix(tint,vec3(.44,.55,.72),.21),opacity);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  }));
  halo.name = 'flight-atmosphere';
  halo.renderOrder = 4;
  return halo;
}

function makeSky(skyUniforms) {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms:skyUniforms, depthTest:false, depthWrite:false, toneMapped:false, fog:false,
    vertexShader:'varying vec2 vUV;void main(){vUV=uv;gl_Position=vec4(position.xy,.999,1.);}',
    fragmentShader:['varying vec2 vUV;',CLIP_SKY,'void main(){gl_FragColor=vec4(spaceColor(vUV),1.);',
      '#include <colorspace_fragment>','}'].join('\n'),
  }));
  mesh.name = 'flight-space';
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  return mesh;
}

function randomField(start) {
  let seed = start >>> 0;
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function makeStars(index, skyUniforms) {
  const [amount, nearest, farthest, minSize, brightness] = [
    [1090, 152, 335, 1.0, .56],
    [610, 42, 139, 1.23, .76],
    [290, 12, 49, 1.37, .82],
  ][index];
  const random = randomField(0x4ab3d67f ^ Math.imul(index + 1, 0x9e3779b9));
  const positions = new Float32Array(amount * 3);
  const values = new Float32Array(amount * 3);
  const pixelScale = Math.min(1.63, Math.sqrt(Math.max(1, Number(globalThis.devicePixelRatio) || 1)));
  for (let i = 0; i < amount; ++i) {
    const depth = nearest + (farthest - nearest) * random();
    const spread = depth * VIEW;
    positions.set([(random() * 2 - 1) * spread * 2.48,(random() * 2 - 1) * spread * 1.31,-depth], i * 3);
    const magnitude = random();
    values.set([(minSize + magnitude ** 2 * 1.48) * pixelScale,
      (.025 + .155 * magnitude ** 2.12) * brightness, random()], i * 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('star', new T.BufferAttribute(values, 3));
  const points = new T.Points(geometry, new T.ShaderMaterial({
    uniforms:skyUniforms, depthTest:false, depthWrite:false, fog:false, toneMapped:false,
    vertexShader:[
      'attribute vec3 star;varying vec3 vStar;varying vec2 vUV;',
      'void main(){vec4 eye=modelViewMatrix*vec4(position,1.);float depth=-eye.z;',
      'gl_Position=projectionMatrix*eye;vUV=gl_Position.xy/max(gl_Position.w,.001)*.5+.5;',
      'float nearFade=smoothstep(.72,4.0,depth);',
      'gl_PointSize=star.x;vStar=vec3(star.x,star.y*nearFade,star.z);}',
    ].join('\n'),
    fragmentShader:[
      'varying vec3 vStar;varying vec2 vUV;',CLIP_SKY,
      'void main(){vec2 c=(gl_PointCoord-.5)*2.;float r=dot(c,c);if(r>=1.||vStar.y<.001)discard;',
      'float core=1.-smoothstep(0.,1.,r);vec3 band=mix(vec3(.56,.71,1.),vec3(1.,.79,.61),vStar.z);',
      'gl_FragColor=vec4(spaceColor(vUV)+band*vStar.y*core,1.);',
      '#include <colorspace_fragment>','}',
    ].join('\n'),
  }));
  points.name = ['flight-far-stars','flight-mid-stars','flight-near-stars'][index];
  points.renderOrder = -19 + index;
  points.frustumCulled = false;
  return points;
}

function makeDust(skyUniforms) {
  const random = randomField(0x9a3c754b);
  const count = 188;
  const positions = new Float32Array(count * 6);
  const trail = new Float32Array(count * 6);
  for (let i=0;i<count;i++) {
    const depth = 11 + random() * 32;
    const spread = depth * VIEW;
    const point = [(random()*2-1)*spread*2.15,(random()*2-1)*spread*1.22,-depth];
    const gain = .024 + random() ** 2 * .132;
    const warm = random();
    positions.set(point,i*6); positions.set(point,i*6+3);
    trail.set([0,gain,warm,1,gain,warm],i*6);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('trail',new T.BufferAttribute(trail,3));
  const lines = new T.LineSegments(geometry,new T.ShaderMaterial({
    uniforms:skyUniforms, depthTest:false, depthWrite:false, fog:false, toneMapped:false,
    vertexShader:[
      'attribute vec3 trail;uniform float aspect,flow,surge;varying vec3 vTrail;varying vec2 vUV;varying float vAccent;',
      'void main(){',
      'vec4 eye=modelViewMatrix*vec4(position,1.);float depth=-eye.z;',
      'vec4 front=projectionMatrix*eye;vec2 head=front.xy/max(front.w,.001);',
      // Only peripheral dashes gain reach; bound the nearest dash in screen space.
      'float radius=length(head*vec2(.75,1.));float outer=surge*smoothstep(.25,.68,radius);',
      'vec4 back=projectionMatrix*(eye-vec4(0.,0.,.20+.89*flow+.43*outer,0.));',
      'vec2 delta=head-back.xy/max(back.w,.001);',
      'float extent=length(delta*vec2(aspect,1.));',
      'vec2 p=head-delta*trail.x*min(1.,(.030+.012*outer)/max(extent,.0001));',
      'front.xy=p*front.w;gl_Position=front;vUV=p*.5+.5;',
      'float edge=smoothstep(.07,.31,radius);',
      'float opacity=smoothstep(1.15,5.3,depth)*(1.-smoothstep(27.,39.,depth))*edge;',
      'vTrail=vec3(trail.x,trail.y*opacity*(.28+.72*flow)*(1.+.12*outer),trail.z);',
      'vAccent=.30*outer;',
      '}',
    ].join('\n'),
    fragmentShader:[
      'varying vec3 vTrail;varying vec2 vUV;varying float vAccent;uniform vec3 destinationAccent;',CLIP_SKY,
      'void main(){if(vTrail.y<.002)discard;',
      'vec3 hue=mix(vec3(.44,.67,1.),vec3(.98,.77,.57),vTrail.z);',
      'hue=mix(hue,destinationAccent,vAccent);',
      'float stroke=vTrail.y*(1.-smoothstep(0.,1.,vTrail.x));',
      'gl_FragColor=vec4(spaceColor(vUV)+hue*stroke,1.);',
      '#include <colorspace_fragment>','}',
    ].join('\n'),
  }));
  lines.name = 'flight-forward-dust';
  lines.renderOrder = -16;
  lines.frustumCulled = false;
  return lines;
}

const smooth = (from, to, phase) => {
  const a = T.MathUtils.clamp((phase - from) / (to - from), 0, 1);
  return a * a * (3 - 2 * a);
};
const ringed = id => id === 'saturn' || id === 'uranus';
const START_DISTANCE = 16.65;

/**
 * One normal-motion journey driven by the existing monotonic flight timeline.
 * The view has no avatar, cabin, second globe or input. It owns only its render resources.
 */
export function createPlanetFlightVisuals({origin,destination}) {
  if (!Object.hasOwn(SOLAR_ZONES, origin) || !Object.hasOwn(SOLAR_ZONES, destination) || origin === destination) {
    throw new RangeError('Planet flight needs two different known zones');
  }
  const scene = new T.Scene();
  scene.name = 'planet-flight';
  scene.background = new T.Color(0x080c16);
  const camera = new T.PerspectiveCamera(FOV, 1, .10, 640);
  const end = makeSkin(destination);
  const exoFrom = EXO_ZONES[origin], exoTo = EXO_ZONES[destination];
  const originTint = new T.Color(exoFrom?.palette[3] ?? PALETTES[origin]);
  const destinationTint = new T.Color(exoTo?.palette[3] ?? PALETTES[destination]);
  const skyUniforms = { tint:{value:originTint.clone()}, destinationAccent:{value:destinationTint.clone()},
    aspect:{value:1}, flow:{value:0}, surge:{value:0} };
  const backdrop = makeSky(skyUniforms);
  const stars = [0,1,2].map(index => makeStars(index, skyUniforms));
  const dust = makeDust(skyUniforms);
  const haloStrength = exoTo ? (exoTo.atmospheric ? .23 : .12) : (ATMOSPHERE[destination] ?? 0);
  // Airless destinations use this same shell only during the passing glint.
  const atmosphere = makeHalo(destinationTint,haloStrength);
  end.root.add(atmosphere);
  end.root.name = 'flight-destination-'+destination;
  end.root.position.set(0,0,-START_DISTANCE);
  scene.add(backdrop,...stars,dust,end.root);
  const finalDistance = exoTo ? 3.50 * Math.max(1, end.visualRadius || 1) : ringed(destination) ? 5.34 : 3.50;
  let disposed = false;

  function sample(progress, aspect) {
    if (disposed) return api;
    const p = Number.isFinite(progress) ? T.MathUtils.clamp(progress, 0, 1) : 0;
    const ratio = Number.isFinite(aspect) && aspect > 0 ? T.MathUtils.clamp(aspect, .18, 5) : 1;
    if (camera.aspect !== ratio) {
      camera.aspect = ratio;
      camera.updateProjectionMatrix();
    }
    const ease = smooth(0,1,p);
    const approach = 1 - (1-ease) ** 1.36;
    // The camera is actually moving forward: no side-pan, FOV ramp, roll or screen-facing fake disk.
    // Uniform planet scale only compensates for a portrait viewport; it is constant along the trip.
    camera.position.set(0,0,-(START_DISTANCE-finalDistance)*approach);
    camera.updateMatrixWorld();
    end.root.scale.setScalar(Math.min(1,ratio));
    end.root.rotation.set(.022,-.11+.30*ease,.01);
    skyUniforms.tint.value.copy(originTint).lerp(destinationTint,smooth(.10,.82,p));
    skyUniforms.aspect.value = ratio;
    const drift = exoFrom || exoTo ? .88 : 1;
    skyUniforms.flow.value = drift * smooth(.055,.34,p)*(1-smooth(.70,1,p));
    skyUniforms.surge.value = smooth(.15,.27,p) * (1-smooth(.48,.69,p));
    const limb = .18 * smooth(.30,.49,p) * (1-smooth(.68,.82,p));
    atmosphere.visible = haloStrength > 0 || limb > .0005;
    atmosphere.material.uniforms.limb.value = limb;
    atmosphere.material.uniforms.sweep.value = -.95 + 2.40 * smooth(.30,.82,p);
    scene.updateMatrixWorld();
    return api;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    atmosphere.removeFromParent();
    atmosphere.geometry.dispose();
    atmosphere.material.dispose();
    for (const object of [backdrop,...stars,dust]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    end.dispose();
    scene.clear();
  }

  const api = Object.freeze({ scene, camera, sample, dispose });
  return sample(0, 1);
}
