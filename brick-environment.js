import * as T from 'three';
import {createBrickBatch} from './brick-kit.js';
import {finishBrickPlastic} from './brick-surface.js';

/** Inlay joints in the authored triangles. Geometry, normal physics and ray bounds do not move. */
export function brickTerrainMaterial({step=1.5,stagger=true,atmospheric=false}={}){
  const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:!atmospheric,roughness:atmospheric?.64:.43,metalness:.012});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 brickWorld;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nbrickWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 brickWorld;\nfloat brickHash(vec2 c){return fract(sin(dot(c,vec2(27.17,87.33)))*43758.5453);}')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 plane=brickWorld.xz/${step.toFixed(3)};
        plane.x+=${stagger?'mod(floor(plane.y),2.)*.5':'0.'};
        vec2 tile=fract(plane),edge=min(tile,1.-tile);
        float d=min(edge.x,edge.y),aa=max(.001,max(fwidth(plane.x),fwidth(plane.y))*.68);
        float resolved=1.-smoothstep(.075,.24,aa);
        float groove=(1.-smoothstep(.010-aa,.019+aa,d))*resolved;
        float shoulder=smoothstep(.014-aa,.028+aa,d)*(1.-smoothstep(.048-aa,.064+aa,d))*resolved;
        float aisle=brickHash(floor(plane));
        float keyedLip=(edge.x<edge.y ? (tile.x<.5 ? .13 : -.065) : (tile.y<.5 ? .085 : -.039));
        diffuseColor.rgb*=(.955+.09*aisle)-groove*${atmospheric?'.13':'.29'}+shoulder*keyedLip;
        // Two pairs of shallow molded connectors, sparse enough to keep the animal silhouette clean.
        vec2 sub=fract(plane*2.)-.50;float r=length(sub);
        float ring=(smoothstep(.19-aa,.21+aa,r)-smoothstep(.24-aa,.26+aa,r));
        float nib=1.-smoothstep(.175-aa,.205+aa,r);
        float fade=(1.-smoothstep(.095,.22,aa))*step(.52,aisle);
        diffuseColor.rgb*=1.+fade*(nib*.115-ring*(.078+sub.y*.23));
        ${atmospheric?`
        float drift=sin(brickWorld.z*.56+brickWorld.x*.21+sin(brickWorld.x*.24)*1.18);
        float veil=smoothstep(-.40,.89,drift+.36*sin(brickWorld.z*.23-brickWorld.x*.57));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.76+vec3(.19,.205,.226)*.26,veil*.41);`:''}
      `);
  };
  mat.customProgramCacheKey=()=>`brick-field:${step}:${stagger}:${atmospheric}`;
  return finishBrickPlastic(mat,{grain:atmospheric?.024:.048,frequency:16});
}

/** Molded horizontal tooling grooves on the very same terrain obstacle meshes. */
export function brickStrataMaterial({roughness=.5,hiddenLayer=false}={}){
  const mat=new T.MeshStandardMaterial({flatShading:!hiddenLayer,roughness,metalness:.012});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 brickLocal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nbrickLocal=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 brickLocal;')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float sy=(brickLocal.y+.007)*5.5;
        float seam=abs(fract(sy)-.5);
        float a=max(.014,fwidth(sy)*.73);
        float visibleBands=1.-smoothstep(.11,.28,a);
        float groove=(1.-smoothstep(.031-a,.050+a,seam))*visibleBands;
        float lip=smoothstep(.049-a,.066+a,seam)*(1.-smoothstep(.14-a,.17+a,seam))*visibleBands;
        float course=mod(floor(sy),3.)/3.;
        float key=step(.5,fract(sy))*.19-.05;
        diffuseColor.rgb*=.94+.10*course-groove*${hiddenLayer?'.09':'.25'}+lip*key;
        ${hiddenLayer?'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.66+vec3(.37,.40,.43)*.34,.27);':''}
      `);
  };
  mat.customProgramCacheKey=()=>`brick-strata:${hiddenLayer}`;
  return finishBrickPlastic(mat,{grain:hiddenLayer?.025:.043,frequency:18});
}

export const ORB_MOLD_GLSL=`
  vec3 toyGlobeFinish(vec3 paint,vec3 p){
    vec3 n=normalize(p);
    vec2 grid=vec2(atan(n.z,n.x)*3.81972,(asin(clamp(n.y,-1.,1.))+1.5708)*5.093);
    grid.x+=mod(floor(grid.y),2.)*.5;
    vec2 v=abs(fract(grid)-.5);
    float d=.5-max(v.x,v.y*.94);
    float aa=max(.009,max(fwidth(grid.x),fwidth(grid.y))*.68);
    float resolved=1.-smoothstep(.14,.33,aa);
    float seam=(1.-smoothstep(.016-aa,.038+aa,d))*resolved;
    float lip=(smoothstep(.035-aa,.055+aa,d)-smoothstep(.095-aa,.127+aa,d))*resolved;
    float glint=pow(max(0.,dot(n,normalize(vec3(-.31,.53,.80)))),32.);
    float edgeLight=pow(1.-clamp(n.z,0.,1.),3.)*smoothstep(.1,.75,-n.x+n.y*.35);
    return paint*(1.-.23*seam+.16*lip)+vec3(.11,.117,.13)*glint+vec3(.013,.020,.033)*edgeLight;
  }
`;

/**
 * Visible brick assemblies along the outside edge of the search field.
 * Never enter the live route corridor; these are not gameplay colliders.
 */
export function addBrickTerraces(scene,{id,ground,colors,far=-23,span=18,atmospheric=false,forest=false,vent=false,steps=6}){
  const name=id+(atmospheric?'-assembled-clouds':'-assembled-terraces');
  const batch=createBrickBatch(scene,{name});
  const cloud=createBrickBatch(scene,{name:id+'-layered-mist'});
  const [base,dark,high]=colors;
  let seed=4147932+id.charCodeAt(0)*937+id.charCodeAt(1)*249;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const side of [-1,1])for(let i=0;i<steps;i++){
    const x=side*(span*.34+i*span*.15+rand()*.65),z=far-(i%3)*1.95-rand()*1.08;
    const y=ground(x,z),w=(atmospheric?3.5:2.05)+rand()*(atmospheric?3.2:1.75);
    const d=1.12+rand()*(atmospheric?2.16:1.43),rot=side*(.06+i*.022);
    const h=atmospheric?.13+rand()*.25:.28+rand()*.48;
    const shelf=atmospheric?cloud:batch;
    shelf.add('plate',dark,x,y+h*.22,z,w,h*.48,d,0,rot);
    shelf.add('plate',base,x-.14*side,y+h*.58,z-.09,w*.91,h*.36,d*.92,0,rot);
    shelf.add('plate',i%3===0?high:base,x-.23*side,y+h*.86,z-.15,w*.82,h*.24,d*.84,0,rot);
    if(!atmospheric){
      for(const mul of [-1,0,1])shelf.add('stud',high,x+mul*w*.19-.24*side,y+h+.044,z+.03,.22,.07,.22);
      shelf.add('slope',base,x+side*w*.32,y+h*.43,z+.56,w*.32,h*.84,d*.38,0,rot);
    }else{
      cloud.add('plate',high,x+side*w*.27,y+h*.27+.15,z+.62,w*.59,h*.57,d*.64,0,rot);
      cloud.add('plate',base,x-side*w*.17,y+h*.77+.40,z-.24,w*.62,h*.48,d*.67,0,rot);
    }
    if(forest){
      for(const offset of [0,.82]){
        const fx=x+offset-.30,fz=z-.51-offset,fy=ground(fx,fz),growth=.61+rand()*.55;
        batch.add('block',0x593f34,fx,fy+.64*growth,fz,.28*growth,1.28*growth,.32*growth);
        for(let l=0;l<3;l++){
          const spread=(1.34-l*.31)*growth;
          const leafy=[0x275443,0x337350,0x589555][l];
          batch.add('plate',leafy,fx,fy+(1.13+l*.34)*growth,fz,spread,.32*growth,spread,0,l*.37);
          batch.add('slope',leafy,fx,fy+(1.29+l*.31)*growth,fz+.30*spread,spread*.89,.41*growth,spread*.43,0,Math.PI);
        }
        batch.add('stud',0x7fa55a,fx,fy+2.01*growth,fz,.25*growth,.13*growth,.25*growth);
      }
    }
    if(vent&&i%2===0){
      batch.add('block',dark,x,y+h+.42,z,w*.28,.79,d*.51);
      batch.add('plate',base,x,y+h+.80,z,w*.35,.14,d*.56);
      batch.add('stud',0xe8a451,x,y+h+.94,z,w*.26,.16,w*.26);
      for(let j=0;j<3;j++)cloud.add('plate',0xffd792,x+side*j*.22,y+h+1.20+j*.21,z-.09*j,.51+j*.21,.19,.56+j*.19,0,j*.15);
    }
  }
  batch.finish();
  for(const mesh of cloud.finish()){
    mesh.material.transparent=true;mesh.material.opacity=atmospheric?.52:.32;
    mesh.material.depthWrite=false;mesh.renderOrder=2;
  }
  return {dispose(){batch.dispose();cloud.dispose();}};
}

