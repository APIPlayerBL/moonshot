import * as T from 'three';
import { PET_MODIFIERS } from './pet-modifiers.js';

const states = new WeakMap();
const { sin, cos, PI } = Math;
const tau = PI * 2;
const rainbow = [0xff3559, 0xff912e, 0xffed40, 0x43ff91, 0x30ddff, 0x6973ff, 0xef60ff];
export const giantScale = ids => ids?.includes('giant') ? 1.45 : 1;

// Share one shader variant across combinations. Preserve the moulded plastic finish,
// vertex colours and dark eye details of the original fauna batches.
function enamel(source, ids, clock) {
  const mat = source.clone();
  const tint = new T.Color(0);
  for (const id of ids) tint.add(new T.Color(PET_MODIFIERS[id].color));
  tint.multiplyScalar(1 / ids.length);
  const diamond = ids.includes('diamond'), gold = ids.includes('golden');
  const shadow = ids.includes('shadow'), cosmic = ids.includes('cosmic');
  if (diamond || gold) mat.roughness = .27;
  if (gold) { mat.metalness = .34; tint.lerp(new T.Color(0xffaf12), .74); }
  if (diamond) tint.lerp(new T.Color(0x64edff), .54);
  if (shadow || cosmic) tint.multiplyScalar(.28);
  const amount = new T.Vector4(
    shadow || cosmic ? .76 : gold || diamond ? .64 : .28,
    ids.includes('glowing') ? .65 : shadow ? .025 : .13,
    ids.includes('rainbow') ? .72 : diamond ? .32 : 0,
    diamond ? 1 : gold ? .54 : .08
  );
  mat.customProgramCacheKey = () => source.customProgramCacheKey() + '|pet-enamel';
  mat.onBeforeCompile = function(shader, renderer) {
    source.onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, {petTime:clock, petTint:{value:tint}, petMix:{value:amount}});
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float petTime;
      uniform vec3 petTint;
      uniform vec4 petMix;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float paint = smoothstep(.015,.16,dot(diffuseColor.rgb,vec3(.3,.55,.15)));
      float facet = dot(normal,vec3(2.,3.,1.));
      float sweep = dot(vViewPosition,vec3(5.,9.,0.)) + 2.4*petTime;
      vec3 spectrum = .52 + .48*cos(sweep + facet*.35 + vec3(0.,2.094,4.189));
      vec3 enamelColor = mix(petTint,spectrum,petMix.z);
      diffuseColor.rgb = mix(diffuseColor.rgb,enamelColor,paint*petMix.x);
      float glint = smoothstep(.82,1.,cos(sweep+facet));
      float rim = 1.-abs(dot(normal,normalize(vViewPosition)));
      totalEmissiveRadiance += paint*(enamelColor*petMix.y*(.65+rim)
        + petMix.w*glint*(.55+spectrum*.45) + spectrum*petMix.z*rim*.48);`);
  };
  return mat;
}

// Original faceted toy particles. A single instanced draw per animal, including
// the bright cores and highlights. Size and origin are in the torso's local space.
function particles(root, ids) {
  const body = root.getObjectByName('brick-rabbit-body') ??
    root.children.find(child => child.name.endsWith('-body') || child.name.endsWith('-torso')) ?? root;
  const bounds = new T.Box3();
  if (body.geometry) {
    if (!body.geometry.boundingBox) body.geometry.computeBoundingBox();
    bounds.copy(body.geometry.boundingBox);
  } else bounds.set(new T.Vector3(-.25,0,-.25), new T.Vector3(.25,.55,.25));
  const size = bounds.getSize(new T.Vector3());
  const unit = T.MathUtils.clamp((size.x+size.y+size.z)/1.45,.78,1.45);
  const rx = size.x*.51/unit+.092, rz = size.z*.52/unit+.05, top = size.y*.44/unit;
  const geo = new T.OctahedronGeometry(.5);
  const shade = [];
  for (let i=0; i<geo.attributes.normal.count; i++) {
    const n = .82 + geo.attributes.normal.getY(i)*.23 + geo.attributes.normal.getX(i)*.07;
    shade.push(n,n,n);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  const mesh = new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),ids.length*25+(ids.includes('fire')?24:0));
  mesh.name = 'pet-modifier-particles';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  bounds.getCenter(mesh.position);
  mesh.scale.setScalar(unit);
  body.add(mesh);
  const p = new T.Object3D(), color = new T.Color();
  function gem(c,x,y,z,w,h=w,d=w,roll=0,yaw=0) {
    p.position.set(x,y,z);
    p.scale.set(w,h,d);
    p.rotation.set(0,yaw,roll,'YXZ');
    p.updateMatrix();
    mesh.setMatrixAt(mesh.count,p.matrix);
    mesh.setColorAt(mesh.count++,color.setHex(c));
  }
  function star(c,x,y,z,s) {
    gem(c,x,y,z,s*.26,s,s*.26);
    gem(0xffffff,x,y,z,s*.83,s*.22,s*.83);
  }
  const sparse = ids.length>3;
  const nativeTints=new Map(ids.map(id=>[id,new T.Color(PET_MODIFIERS[id].color).getHex()]));
  function draw(t) {
    mesh.count = 0;
    let accentBudget=6,accentBand=0;
    for (const id of ids) {
      switch (id) {
        case 'fire':
          // Two banks along the flanks, tapering down towards the front feet.
          for (let i=0,n=sparse?5:8; i<n*2; i++) {
            const side=i<n?-1:1, u=(i%n)/(n-1), phase=i*4.12+t*9;
            const x=side*rx*(.19+.93*sin(u*2.35)), z=rz*(2.15*u-1);
            const h=(.38+.10*sin(phase)+.06*cos(phase*1.71))*(1-.38*u*u);
            const lean=.27*sin(phase*.72)-side*.14;
            const base=.055-.18*u*u;
            gem(0xff4810,x,base+h*.25,z,.16,h,.17,lean);
            gem(0xffce29,x*1.06,base,z+.038,.112,h*.61,.148,lean);
            const life = (t*1.5+i*.618)%1;
            gem(0xffac20,x+.05*sin(phase),base+.115+life*.39,z,.042*(1-life),.088*(1-life));
          }
          break;
        case 'electric':
          for (const side of [-1,1]) {
            for (let i=0;i<5;i++) {
              const w=.04+.013*sin(9*t+i);
              gem(i%2?0xfffcd3:0xffdc00,side*(rx+.04*sin(t*7)),.31-i*.091,.025,w,.18,w,side*(i%2?.84:-.68));
            }
          }
          break;
        case 'black-hole':
          {
            const y=top+.39+.03*sin(t*2), z=-rz*.58;
            gem(0x0b021c,0,y,z,.265,.265,.265,0,t);
            for (let i=0;i<24;i++) {
              const a=i*tau/24+t*2;
              gem(i%6<2?0xffb8fc:0x9b48ff,.214*cos(a),y+.073*cos(a),z+.168*sin(a),.105,.036,.047,.29,-a);
            }
          }
          break;
        case 'rainbow':
          for (let i=0;i<21;i++) {
            const a=PI*i/20;
              gem(rainbow[Math.floor(i/3)],(rx+.1)*cos(a),.035+(top+.55)*sin(a),-rz*.77,.103,.116,.085,a);
          }
          break;
        case 'frost':
        case 'crystalline':
          for (const side of [-1,1]) {
            const frost=id==='frost';
            for (let i=0;i<3;i++) {
              const h=i===1?.37:.25;
              gem(frost?(i===1?0x65cdff:0xc2f5ff):(i===1?0xf459dd:0xffabfa),
                side*rx*.98,(frost?-.035:top)+.018*sin(t*2+i),(i-1)*.106-.07,.115,h,.12,side*(frost?.49:-.45));
            }
          }
          break;
        case 'magnetic':
          for (let i=0;i<16;i++) {
            const a=i*tau/16+t*1.8;
            gem(i%8===0?0xffffff:i<8?0xff244d:0x278cff,(rx+.09)*cos(a),.18*cos(a), (rz+.08)*sin(a),.14,.046,.057,0,-a);
          }
          break;
        default:
          for (let i=0,n=sparse?4:7;i<n;i++) {
            const phase=i*tau/n, a=phase+t*.95;
            const life=(i*.618+t*.7)%1, s=.105*sin(PI*life)+.008;
            const x=(rx+.053)*cos(a), z=(rz+.055)*sin(a), y=.115+.16*sin(a*2+t);
            switch (id) {
              case 'diamond': star(i%2?0xffffff:0x75ffff,x,y,z,s*1.55); break;
              case 'golden': gem(0xffbf14,x,y,z,.118,.123,.039,.3,a*3); break;
              case 'glowing': star(0xffde77,x,.12+life*.25,z,s); break;
              case 'cosmic':
                if (i%2) star(0xffdd9d,x,.31-y,z,s);
                else gem(i%4?0x8761ff:0xec92ff,x,.31-y,z,.084,.084,.084,a);
                break;
              case 'shadow': gem(0x31195d,x*.92,.39-life*.51,z*.92,s,.235*sin(PI*life),s,.4*sin(a)); break;
              case 'water':
                gem(0x239fff,x,.04+.27*sin(PI*life),z,s,s*1.48,s,.32*cos(a));
                gem(0xbcffff,x,.04+.27*sin(PI*life)+s*.45,z,s*.5);
                break;
              case 'acid': gem(0xcaff17,x*.93,.24-life*.39,z*.93,s*.86,s*1.88,s*.86); break;
              case 'toxic':
                gem(0x63d336,x,.46*life,z,s*1.22,s*1.3,s*1.22,a);
                gem(0xad59d9,x+.045,.46*life+.05,z,s*.68);
                break;
              default:
                // New traits reuse the same non-raycast particle batch. A pet
                // carrying only an extended modifier must still initialize it.
                if(i<2&&accentBudget>0){
                  const orbit=a+accentBand*2.39996323;
                  gem(nativeTints.get(id),(rx+.065)*cos(orbit),top+.14+.12*sin(2*orbit+t),
                    (rz+.070)*sin(orbit),.045+s*.45,.09+s*.49,.045+s*.45,orbit);
                  accentBand++;accentBudget--;
                }
                break;
            }
          }
      }
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  return {draw, dispose() {
    mesh.removeFromParent();
    mesh.dispose();
    geo.dispose();
    mesh.material.dispose();
  }};
}

export function attach(root, modifiers) {
  dispose(root);
  const scale = giantScale(modifiers);
  const ids = (modifiers ?? []).filter(id => id !== 'giant' && Object.hasOwn(PET_MODIFIERS,id));
  if (!ids.length && scale === 1) return;
  const clock = {value:0}, originals = new Map(), copies = new Map();
  if (ids.length) root.traverse(node => {
    const source = node.material;
    if (!source?.isMeshStandardMaterial) return;
    if (!copies.has(source)) copies.set(source,enamel(source,ids,clock));
    originals.set(node,source);
    node.material = copies.get(source);
  });
  root.scale.multiplyScalar(scale);
  const fx = ids.length ? particles(root,ids) : null;
  states.set(root,{scale,clock,originals,copies,fx,phase:(root.id*.618)%1});
  update(root,0);
}

export function update(root, elapsedSeconds) {
  const state = states.get(root);
  if (!state?.fx) return;
  state.clock.value = elapsedSeconds + state.phase;
  state.fx.draw(state.clock.value);
}

export function dispose(root) {
  const state = states.get(root);
  if (!state) return;
  states.delete(root);
  root.scale.multiplyScalar(1/state.scale);
  state.fx?.dispose();
  for (const [node,source] of state.originals) node.material = source;
  for (const mat of state.copies.values()) mat.dispose();
}
