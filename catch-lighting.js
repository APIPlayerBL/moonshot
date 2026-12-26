// Original catch presentation: depth-tested rays and a transient cue on the
// existing, palm-rooted animal. Score, rarity, trait order and save stay external.
import * as T from 'three';
import {PET_RARITY_META} from './ranch-economy.js';
import {PET_MODIFIERS} from './pet-modifiers.js';
import {attach as attachEffects,update as updateEffects,dispose as disposeEffects} from './pet-modifier-visuals.js';

const clamp=T.MathUtils.clamp;
const smooth=T.MathUtils.smoothstep;
const finite=(n,otherwise=0)=>Number.isFinite(n)?n:otherwise;
const has=(record,id)=>typeof id==='string'&&Object.hasOwn(record,id);
const paletteShaping=Object.freeze([
  [9,.42,.040],[10,.46,.046],[11,.50,.051],[12,.55,.055],[13,.58,.060],
  [13,.60,.061],[14,.64,.063],[15,.67,.067],[16,.71,.070],
].map(Object.freeze));
const off=()=>{};
const empty=()=>({update:off,dispose:off});
const isBody=node=>/^(brick-rabbit-body|mars-creature-torso|planet-creature-body)$/.test(node.name??'');
const ignore=node=>node.isInstancedMesh||node.isSprite||node.name==='pet-modifier-particles';

export function catchLightStyle(rarity){
  const meta=has(PET_RARITY_META,rarity)?PET_RARITY_META[rarity]:PET_RARITY_META.common;
  const rank=clamp(finite(meta.rank),0,paletteShaping.length-1);
  const [rays,energy,width]=paletteShaping[rank];
  return {rank,inner:meta.color,outer:meta.glow,rays,energy,width};
}

const VERTEX='varying vec2 targetUv;void main(){targetUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FRAGMENT=[
  'varying vec2 targetUv;',
  'uniform vec3 innerTint,outerTint;uniform float rayCount,beamWidth,energy,fill,drift;',
  'void main(){',
  'vec2 p=(targetUv-.5)*2.;float r=length(p);',
  'float angle=atan(p.y,p.x+.00001)*.15915494+drift;',
  'float polar=angle*rayCount;float sector=floor(polar);float f=abs(fract(polar)-.5);',
  'float variety=.5+.5*sin(mod(sector,rayCount)*2.39996+.87);',
  'float taper=beamWidth*(1.55-1.10*r)*(.69+.56*variety);',
  'float sharp=1.-smoothstep(taper,taper+.10,f);',
  'float soft=(1.-smoothstep(taper+.08,taper+.23,f))*.24;',
  'float start=smoothstep(.15,.43,r);float end=1.-smoothstep(.63+.09*variety,.92+.055*variety,r);',
  'float horizon=.59+.41*smoothstep(-.44,.48,p.y);',
  'float radialFog=.13*exp(-pow((r-.45)*4.5,2.))*smoothstep(.07,.34,r)*(1.-smoothstep(.64,.95,r));',
  'float alpha=(.93*sharp+soft)*start*end*horizon*energy+radialFog;',
  'vec3 color=mix(innerTint,outerTint,smoothstep(.27,.79,r));',
  'color=mix(color,vec3(.92,.94,1.),.20*sharp*(1.-r));',
  'gl_FragColor=vec4(color,clamp(alpha*fill,0.,.56));',
  '#include <colorspace_fragment>',
  '}',
].join('\n');

function ownedRays(scene,style){
  const geometry=new T.PlaneGeometry(2,2);
  const uniforms={
    innerTint:{value:new T.Color(style.inner)},outerTint:{value:new T.Color(style.outer)},
    rayCount:{value:style.rays},beamWidth:{value:style.width},energy:{value:style.energy},
    fill:{value:0},drift:{value:0},
  };
  const material=new T.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,
    transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name='catch-tier-light-rays';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=4;
  mesh.raycast=off;scene.add(mesh);
  return {mesh,uniforms,dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}};
}

function contains(root,object){
  for(let n=object;n;n=n.parent)if(n===root)return true;
  return false;
}
function modelEnvelope(actor){
  const bounds=new T.Box3(),box=new T.Box3(),inverse=new T.Matrix4(),local=new T.Matrix4();
  const bodyMeshes=[],previousParticles=[];
  let body=null;
  actor.updateWorldMatrix(true,true);
  inverse.copy(actor.matrixWorld).invert();
  actor.traverse(node=>{
    if(node.name==='pet-modifier-particles'){previousParticles.push([node,node.visible]);return;}
    if(!node.isMesh||ignore(node)||!node.geometry||node.visible===false)return;
    const geo=node.geometry;if(!geo.boundingBox)geo.computeBoundingBox();
    if(geo.boundingBox&&!geo.boundingBox.isEmpty()){
      box.copy(geo.boundingBox).applyMatrix4(local.multiplyMatrices(inverse,node.matrixWorld));
      bounds.union(box);
      if(!body&&isBody(node))body=node;
      if(node.material?.isMeshStandardMaterial)bodyMeshes.push(node);
    }
  });
  if(bounds.isEmpty())bounds.set(new T.Vector3(-.25,0,-.25),new T.Vector3(.25,.68,.25));
  return {bounds,body:body??bodyMeshes[0]??null,bodyMeshes,previousParticles};
}

function cueFx(actor,body){
  const proxy=new T.Group();proxy.name='catch-actual-trait-proxy';
  (body??actor).add(proxy);
  let darkAnchor=null,traitId=null;
  if(body?.geometry){
    // Borrow bounds only. The invisible locator never draws or raycasts; its
    // real attached particle mesh may render. Never dispose borrowed geometry.
    darkAnchor=new T.MeshBasicMaterial({visible:false,depthWrite:false});
    const locator=new T.Mesh(body.geometry,darkAnchor);
    locator.name='brick-rabbit-body';locator.raycast=off;proxy.add(locator);
  }
  let particles=null;
  return {
    set(id){
      if(traitId===id)return;
      disposeEffects(proxy);particles=null;traitId=id;
      if(!id||id==='giant')return;
      attachEffects(proxy,[id]);
      particles=proxy.getObjectByName('pet-modifier-particles')??null;
      if(particles){
        particles.name='catch-actual-trait-particles'; particles.userData.traitId=id;
        particles.material.transparent=true;particles.material.opacity=0;
        particles.material.depthTest=true;particles.material.depthWrite=false;
      }
    },
    update(time,weight,quiet){
      if(!particles)return;
      particles.visible=weight>.004;
      particles.material.opacity=clamp(weight,0,1)*(quiet ? .46 : .81);
      if(particles.visible)updateEffects(proxy,time);
    },
    dispose(){disposeEffects(proxy);proxy.removeFromParent();proxy.clear();darkAnchor?.dispose();},
  };
}

function paintCue(nodes){
  const items=[],copies=new Map(),tint=new T.Color();
  let active=false;
  function enable(){
    if(active)return;active=true;
    for(const node of nodes){
      const base=node.material;
      if(!base?.isMeshStandardMaterial)continue;
      let patch=copies.get(base);
      if(!patch){
        const copy=base.clone();
        // Keep both the existing mould shader and combined enamel untouched.
        const cueTint={value:new T.Color()},cueAmount={value:0};
        copy.customProgramCacheKey=()=>base.customProgramCacheKey()+'|catch-trait-pigment';
        copy.onBeforeCompile=function(shader,renderer){
          base.onBeforeCompile.call(this,shader,renderer);
          shader.uniforms.catchCueTint=cueTint;shader.uniforms.catchCueAmount=cueAmount;
          shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>','#include <common>\nuniform vec3 catchCueTint;\nuniform float catchCueAmount;')
            .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
              float catchCoat=smoothstep(.04,.31,dot(diffuseColor.rgb,vec3(.30,.55,.15)));
              float catchRim=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
              totalEmissiveRadiance+=catchCueTint*catchCueAmount*catchCoat*(.56+.44*catchRim);
            `);
        };
        patch={copy,cueTint,cueAmount};
        copies.set(base,patch);
      }
      items.push({node,original:base,replacement:patch.copy});
      node.material=patch.copy;
    }
  }
  function restore(){
    for(const {node,original,replacement} of items)if(node.material===replacement)node.material=original;
    items.length=0;
    for(const {copy} of copies.values())copy.dispose();
    copies.clear();active=false;
  }
  return {
    update(color,amount){
      if(amount<=.003){if(active)restore();return;}
      enable();tint.copy(color);
      for(const {cueTint,cueAmount} of copies.values()){
        cueTint.value.copy(tint);cueAmount.value=amount;
      }
    },
    dispose:restore,
  };
}

/** Animation state belongs to this single ceremony, not the player or pet. */
export function createCatchLighting({scene,camera,actor,rarity,modifierIds,reducedMotion=false,lowEffects=false}={}){
  if(reducedMotion||!scene?.isObject3D||!camera?.isPerspectiveCamera||!actor?.isObject3D||!contains(scene,actor))return empty();
  const style=catchLightStyle(rarity),known=Array.isArray(modifierIds)?new Set(modifierIds):null;
  const {bounds,body,bodyMeshes,previousParticles}=modelEnvelope(actor);
  const geometry=ownedRays(scene,style),rays=geometry.mesh,uniforms=geometry.uniforms;
  let overlay,paint;
  try{
    overlay=cueFx(actor,body);paint=paintCue(bodyMeshes);
    for(const [node] of previousParticles)node.visible=false;
  }catch{
    overlay?.dispose();paint?.dispose();geometry.dispose();
    for(const [node,visible] of previousParticles)node.visible=visible;
    return empty();
  }
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const camPos=new T.Vector3(),forward=new T.Vector3(),worldCenter=new T.Vector3(),toCenter=new T.Vector3(),point=new T.Vector3();
  const position=new T.Vector3(),worldSize=new T.Vector3(),cameraQ=new T.Quaternion(),sceneQ=new T.Quaternion();
  const baseInner=new T.Color(style.inner),baseOuter=new T.Color(style.outer);
  const lastInner=baseInner.clone(),lastOuter=baseOuter.clone(),toInner=baseInner.clone(),toOuter=baseOuter.clone();
  const cueColor=baseInner.clone();
  let cue=null,cueAt=0,dead=false;
  function clear(){
    if(dead)return;dead=true;
    for(const [node,wasVisible] of previousParticles)node.visible=wasVisible;
    try{paint.dispose();}finally{try{overlay.dispose();}finally{geometry.dispose();}}
  }
  function placed(){
    actor.updateWorldMatrix(true,false);camera.updateWorldMatrix(true,false);
    camera.getWorldPosition(camPos);camera.getWorldDirection(forward);
    worldCenter.copy(center).applyMatrix4(actor.matrixWorld);toCenter.subVectors(worldCenter,camPos);
    const depth=toCenter.dot(forward);
    if(depth<=camera.near+.15)return false;
    let farSide=0;
    for(let n=0;n<8;n++){
      point.set(n&1?bounds.max.x:bounds.min.x,n&2?bounds.max.y:bounds.min.y,n&4?bounds.max.z:bounds.min.z)
        .applyMatrix4(actor.matrixWorld).sub(worldCenter);
      farSide=Math.max(farSide,point.dot(forward));
    }
    actor.getWorldScale(worldSize);
    const extra=farSide+.14+Math.max(worldSize.x,worldSize.y,worldSize.z)*(.25+.07*size.z);
    const depthAt=depth+extra;if(depthAt>camera.far-.15)return false;
    position.copy(camPos).addScaledVector(toCenter,depthAt/depth);scene.worldToLocal(position);
    rays.position.copy(position);
    camera.getWorldQuaternion(cameraQ);scene.getWorldQuaternion(sceneQ).invert();
    rays.quaternion.copy(sceneQ).multiply(cameraQ);
    const frustum=Math.tan(T.MathUtils.degToRad(camera.fov*.5))*depthAt/Math.max(.1,camera.zoom);
    const edge=Math.min(frustum*.59,frustum*camera.aspect*.85);
    const artistic=Math.hypot(size.x*worldSize.x,size.y*worldSize.y,size.z*worldSize.z)*.90*depthAt/depth;
    const radius=clamp(artistic,.23,Math.max(.25,edge));
    rays.scale.set(radius,radius,1);
    return true;
  }
  return {
    update({time=0,weight=1,modifierId=null}={}){
      if(dead)return;
      if(!contains(scene,actor)){clear();return;}
      try{
      const t=finite(time),w=clamp(finite(weight),0,1);
      const next=has(PET_MODIFIERS,modifierId)&&(!known||known.has(modifierId))?modifierId:null;
      if(next!==cue){
        cue=next;rays.userData.activeModifier=cue;cueAt=t;lastInner.copy(uniforms.innerTint.value);lastOuter.copy(uniforms.outerTint.value);
        if(cue){
          cueColor.set(PET_MODIFIERS[cue].color);
          toInner.copy(baseInner).lerp(cueColor,.83);
          toOuter.copy(baseOuter).lerp(cueColor,.73);
        }else{toInner.copy(baseInner);toOuter.copy(baseOuter);}
        overlay.set(cue);
      }
      const age=Math.max(0,t-cueAt),transition=smooth(age,0,.24);
      uniforms.innerTint.value.copy(lastInner).lerp(toInner,transition);
      uniforms.outerTint.value.copy(lastOuter).lerp(toOuter,transition);
      uniforms.drift.value=.020+Math.sin(Math.min(12,t)*.62)*.017*(lowEffects ? .55 : 1);
      uniforms.fill.value=w*(lowEffects ? .62 : 1);
      const visible=w>.004 && placed();
      rays.visible=visible;
      const shown=cue&&visible?smooth(age,0,.17)*w:0;
      overlay.update(t,shown,lowEffects);
      paint.update(cueColor,shown*(lowEffects ? .19 : .33));
      }catch{clear();}
    },
    dispose:clear,
  };
}
