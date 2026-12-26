// One bounded, reusable telescope rig: 58 world finishes, each with three
// different mechanical silhouettes. Only the current recipe is instantiated.
import * as THREE from 'three';
import { ALL_PROGRESSION_ORDER, SOLAR_ZONES } from './solar-system.js';
import { EXO_STARS } from './exo-catalog.js';
import { TELESCOPE_RANKS_PER_WORLD, telescopeOpticalLevel } from './ranch-economy.js';
import { createBrickInstancePool } from './brick-kit.js';
import { createBrickPlastic } from './brick-surface.js';

export const TELESCOPE_ART_STAGES=TELESCOPE_RANKS_PER_WORLD;
export const TELESCOPE_ART_LEVELS=ALL_PROGRESSION_ORDER.length*TELESCOPE_ART_STAGES;
export const TELESCOPE_MOUNT=Object.freeze({x:0,y:2.32,z:16});
const SOLAR_FINISH=[
  [0x2977e3,0xffd26e,0x72ddff,0xeaf0ff,0], // moon: enamel and brass
  [0xbd513d,0xffb779,0xffab7a,0xffddaa,1], // mars: rust heat shields
  [0x61778e,0xc3e6ee,0x87f6f1,0xd4e2eb,2], // mercury: cold steel fins
  [0xc98b38,0xf8d96f,0xe6bcff,0xffe6bc,3], // venus: warm cloud envelope
  [0x9b5638,0xffd389,0x8ddfec,0xffe3c3,4], // jupiter: layered gas bands
  [0xab7844,0xffdb94,0x9ff4f5,0xffedc8,5], // saturn: wide orbital shroud
  [0x478f9e,0xb7eae9,0x99ecff,0xcae7fc,6], // uranus: frosted side housings
  [0x3645ba,0xbba7fa,0x94d8ff,0xdfe7ff,7], // neptune: deep cobalt
];
const navy=0x20324c,dark=0x151c35;
const white=new THREE.Color(0xffffff);
const mix=(from,to,amount)=>new THREE.Color(from).lerp(new THREE.Color(to),amount).getHex();
const prism=(sides)=>new THREE.CylinderGeometry(.5,.5,1,sides);
const drum=prism(16), facet=prism(8);
const lens=new THREE.SphereGeometry(.5,16,8);
const pi=Math.PI,sides=[-1,1];
const styles=Object.freeze([
  [.85,.983,1.26,.59,1.25,1.49],
  [1.01,1.17,1.44,.69,1.21,1.63],
  [1.10,1.26,1.63,.93,1.28,1.70],
]); // shell, head, rim, glass, rear span, forward span
const glyphCenters=Object.freeze(Array.from({length:6},(_,i)=>[-.209+(i%3)*.204, i<3?.129:-.122]));
const THEMES=Object.freeze(ALL_PROGRESSION_ORDER.map((zoneId,i)=>{
  const zone=SOLAR_ZONES[zoneId], solar=SOLAR_FINISH[i];
  const variant=i<8?i%5:zone.ordinal%5;
  if(solar){
    const [frame,ring,glass,plate,family]=solar;
    return Object.freeze({zoneId,label:zone.label,frame,ring,glass,plate,family,variant,night:mix(dark,frame,.18),crest:i+1});
  }
  const star=EXO_STARS[zone.starId];
  const [tile,seam,bevel,sky,zenith]=zone.palette;
  return Object.freeze({zoneId,label:zone.label,
    frame:mix(tile,star.palette[0],.30), ring:mix(bevel,star.palette[1],.46),
    glass:mix(star.palette[1],sky,.27), plate:mix(bevel,0xfff9ec,.57),
    family:star.signature,variant,night:mix(seam,zenith,.45),crest:i+1});
}));

export function telescopeVisualSpec(level,effectiveOpticalLevel){
  const n=Math.trunc(level);
  const rank=Number.isFinite(n)?THREE.MathUtils.clamp(n,1,TELESCOPE_ART_LEVELS):1;
  const index=Math.floor((rank-1)/TELESCOPE_ART_STAGES), stage=(rank-1)%TELESCOPE_ART_STAGES+1;
  const optical=Math.trunc(effectiveOpticalLevel);
  // Art neither grants nor calculates luck. This value is passed from the
  // game's authoritative economy. It can be higher than the purchased stage.
  const opticalLevel=Number.isFinite(optical)?THREE.MathUtils.clamp(optical,1,16):telescopeOpticalLevel(rank);
  return {rank,stage,index,opticalLevel,theme:THEMES[index]};
}

// Recipe is plain data, suitable for verifying every level without allocating geometries.
export function telescopeBlueprint(spec){
  const {stage,theme}=spec;
  const {frame,ring,glass,plate,family,variant,night,crest}=theme;
  const [body,head,rim,objective,rear,forward]=styles[stage-1];
  const fixed=[],swivel=[],moving=[];
  const put=(list,kind,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>list.push([kind,c,x,y,z,w,h,d,rx,ry,rz]);
  const solid=(...args)=>put(moving,'block',...args);
  const bevel=(...args)=>put(moving,'slope',...args);
  const band=(shape,tint,x,y,z,dia,len)=>put(moving,shape,tint,x,y,z,dia,len,dia,pi/2);
  const pane=(tint,x,y,z,dia,swell)=>put(moving,'glass',tint,x,y,z,dia,dia,swell);
  const yawBand=(tint,x,y,z,dia,len)=>put(swivel,'facet',tint,x,y,z,dia,len,dia,0,0,pi/2);

  // The footprint and mechanical hinge stay exact, so paths and aiming work on
  // every rank. Colours and shallow collar heights distinguish the plinth.
  const baseDiameter=3.10, mountStage=stage-1;
  for(const [dy,d,h,c] of [
    [.09,baseDiameter,.18,night],[.205,baseDiameter,.05,ring],
    [.293,2.88,.127,frame],[.380,2.68,.047,plate],
    [.446+mountStage*.018,2.38-mountStage*.11,.10+mountStage*.036,night],
    [1.842,1.17,.23,night],[2.028,.93,.16,ring],
  ])put(fixed,'facet',c,0,dy,0,d,h,d);
  for(let i=0;i<3;i++){
    const a=i*2*pi/3,x=Math.sin(a),z=Math.cos(a);
    put(fixed,'block',frame,x*.67,1.104,z*.67,.303,1.53,.31,-.46,a);
    put(fixed,'block',plate,x*.975,.508,z*.975,.309,.092,.408,0,a);
    put(fixed,'block',ring,x*.92,.578,z*.92,.161,.064,.209,0,a);
  }
  yawBand(night,0,0,0,.98,1.45);
  for(const side of sides){
    yawBand(frame,side*.75,0,0,.613+mountStage*.035,.14);
    yawBand(ring,side*.83,0,0,.565+mountStage*.033,.045);
  }

  // The glass is a real solid inset dome at both ends, not a painted ring.
  // Three visibly different housings: slender scout, wide bracket, crown.
  const aftShape=stage===1?'drum':'facet', frontShape=stage===2?'facet':'drum';
  band(aftShape,night,0,0,-1.73,.65+mountStage*.092,.25);
  band('drum',ring,0,0,-1.845,.58+mountStage*.114,.073);
  band('drum',night,0,0,-1.891,.48+mountStage*.104,.047);
  pane(glass,0,0,-1.927,.43+mountStage*.100,.081);
  band(aftShape,frame,0,0,-1.395,.56+mountStage*.17,.49);
  band('facet',night,0,0,-1.115,body+.084,.18);
  band(aftShape,plate,0,0,-.442,body,rear);
  band('facet',ring,0,0,.135,body+.092,.17);
  band(frontShape,frame,0,0,.75,head,forward*.7);
  band('facet',night,0,0,1.332,rim+.048,.17);
  band(frontShape,ring,0,0,1.48,rim,.15);
  band('drum',night,0,0,1.571,objective+.19,.064);
  pane(glass,0,0,1.605,objective,.134+mountStage*.026);

  if(stage===1){
    solid(frame,0,.400,-.338,.297,.12,.805);
    solid(ring,0,.466,-.355,.148,.048,.655);
    // Single square finder on the rear is visible while approaching from the pen.
    solid(night,0,.472,-1.028,.270,.27,.39);
    solid(plate,0,.615,-1.056,.296,.065,.31);
    pane(glass,0,.49,-1.242,.119,.043);
    for(const side of sides)solid(ring,side*.366,-.235,-.464,.109,.094,.72,0,0,-side*.19);
  }else if(stage===2){
    for(const side of sides){
      bevel(frame,side*.584,.105,-.095,.405,.424,1.21,0,side*pi/2);
      solid(plate,side*.695,.278,-.227,.288,.114,.91);
      solid(ring,side*.698,.316,-.27,.214,.06,.65);
      band('facet',night,side*.791,.03,.365,.327,.73);
      band('drum',ring,side*.791,.03,.752,.318,.095);
      pane(glass,side*.791,.03,.814,.240,.10);
      pane(glass,side*.725,.03,-.531,.166,.074);
    }
    solid(night,0,.49,-.632,.474,.256,.616);
    solid(frame,0,.635,-.638,.386,.06,.489);
    solid(ring,0,.684,-.699,.117,.038,.31);
    band('facet',plate,0,0,1.676,objective+.247,.068);
    pane(glass,0,0,1.726,objective*.868,.134);
  }else{
    // Segmented crown, fork arms and a raised guide lens replace the side brackets.
    for(const side of sides){
      bevel(plate,side*.672,-.111,-.053,.479,.42,1.50,0,side*pi/2);
      solid(night,side*.803,.133,.168,.270,.33,1.49);
      solid(frame,side*.818,.328,.295,.324,.16,1.21);
      solid(ring,side*.824,.426,.362,.202,.064,.864);
      band('facet',plate,side*.79,.158,1.006,.375,.264);
      pane(glass,side*.79,.158,1.154,.286,.143);
      band('facet',night,side*.594,.17,-1.336,.327,.698);
      pane(glass,side*.594,.17,-1.705,.24,.080);
    }
    solid(night,0,.57,-.470,.533,.32,.869);
    bevel(frame,0,.787,-.431,.414,.167,.83,0,pi);
    band('facet',night,0,.757,-.022,.374,.887);
    band('drum',ring,0,.757,.463,.370,.12);
    pane(glass,0,.757,.537,.253,.125);
    band('facet',plate,0,0,1.662,rim-.036,.119);
    band('drum',night,0,0,1.744,objective+.211,.056);
    pane(glass,0,0,1.79,objective*.948,.147);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      solid(i%2?frame:ring,.754*Math.sin(a),.754*Math.cos(a),1.668,
        i%2?.13:.18,.14,.192,0,0,-a);
    }
  }

  // The related systems share a recognizable mechanical motif; variants use
  // a different protruding gusset and each world has its own etched crest.
  const motifSize=.21+.031*variant;
  for(const side of sides){
    const x=side*(body*.39+.116);
    switch(family%5){
      case 0:
        solid(frame,x,.284+mountStage*.027,-.698,.165,.30+variant*.023,.48,0,0,side*.18);
        solid(ring,x,.430+mountStage*.03,-.726,motifSize,.078,.28,0,0,side*.18);
        break;
      case 1:
        bevel(frame,x,.164,-.749,motifSize,.325,.584,0,side*pi/2);
        solid(plate,x,.259,-.982,.145,.131,.28,0,0,side*.24);
        break;
      case 2:
        for(let i=0;i<3;i++)solid(i===1?ring:frame,x,.204,-1.02+i*.224,motifSize,.218+i*.037,.103,0,0,side*.19);
        break;
      case 3:
        band('facet',frame,x,.315,-.64,motifSize+.078,.543);
        pane(glass,x,.315,-.928,motifSize*.74,.07);
        break;
      case 4:
        solid(ring,x,.249,-.948,.125,.211,.551,0,0,side*.39);
        solid(frame,x,.313,-.37,motifSize,.122,.423,0,0,side*.28);
        break;
    }
    if(family>=5){
      bevel(frame,side*(body*.5+.127),-.178,.63,motifSize,.34,.64,0,side*pi/2);
      solid(plate,side*(body*.5+.173),-.136,.664,.13,.112,.397,0,0,side*.16);
    }
    // Side plate with binary constellation of real raised gold bosses.
    solid(night,side*(body*.5+.032),-.009,-.482,.071,.438,.625);
    solid(frame,side*(body*.5+.068),-.008,-.483,.039,.384,.546);
    for(let i=0;i<glyphCenters.length;i++) if(crest&(1<<i)){
      const [xg,yg]=glyphCenters[i];
      solid(ring,side*(body*.5+.101),yg,-.479+xg,.059,i%3===2?.059:.078,.072,0,0,0);
    }
    for(let i=0;i<stage;i++)solid(plate,side*(body*.5+.088),-.207+i*.092,-.198+.021*variant,.093,.058,.081);
  }
  return {fixed,swivel,moving};
}

function directCustom(root,name,geometry,capacity,material,shadow=true){
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);
  mesh.name=name;mesh.count=0;mesh.castShadow=shadow;mesh.receiveShadow=shadow;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(mesh);return mesh;
}

export function createTelescopeRig(parent,{target,pivot=new THREE.Vector3(TELESCOPE_MOUNT.x,TELESCOPE_MOUNT.y,TELESCOPE_MOUNT.z)}={}){
  if(!parent?.isObject3D||!target?.isVector3)throw new TypeError('Expected telescope scene and target');
  const root=new THREE.Group();root.name='telescope';parent.add(root);
  const axis=target.clone().sub(pivot).normalize();
  const azimuth=Math.atan2(axis.x,axis.z), elevation=Math.asin(axis.y);
  const shell=createBrickPlastic({roughness:.37,metalness:.045,flatShading:true},{grain:.043});
  const window=createBrickPlastic({roughness:.27,metalness:.11,emissive:0xd9edff,emissiveIntensity:.13},{grain:.012});
  // Direct Mesh children and stable materials preserve player camera's private
  // telescope fade cache. Animated meshes share transforms, not a nested group.
  const mountShell=createBrickInstancePool(root,{name:'telescope-mount',capacities:{block:9},
    dynamic:true,material:shell,castShadow:true,receiveShadow:true});
  const bodyShell=createBrickInstancePool(root,{name:'telescope-body',capacities:{block:61,slope:18},
    dynamic:true,material:shell,castShadow:true,receiveShadow:true});
  const mountFacet=directCustom(root,'telescope-mount-rims',facet,7,shell);
  const yoke=directCustom(root,'telescope-yoke',facet,5,shell);
  const bodyFacet=directCustom(root,'telescope-body-facets',facet,30,shell);
  const barrel=directCustom(root,'telescope-barrel',drum,24,shell);
  const glazing=directCustom(root,'telescope-glass',lens,18,window,false);
  const aiming=[barrel,bodyFacet,glazing,...bodyShell.meshes];
  const custom=[mountFacet,yoke,bodyFacet,barrel,glazing];
  const scratch=new THREE.Object3D(), tint=new THREE.Color();
  for(const mesh of [yoke,...aiming])mesh.position.copy(pivot);
  for(const mesh of [mountFacet,...mountShell.meshes])mesh.position.set(pivot.x,0,pivot.z);

  let current=null,currentPower=0,disposed=false;
  function setAim(yaw,pitch){
    if(disposed||!Number.isFinite(yaw)||!Number.isFinite(pitch))return;
    const turn=azimuth-yaw;
    yoke.rotation.y=turn;
    for(const mesh of aiming)mesh.rotation.set(-(elevation+pitch),turn,0,'YXZ');
  }
  function fill(part,brickPool,customByShape){
    for(const [shape,c,x,y,z,w,h,d,rx,ry,rz] of part){
      scratch.position.set(x,y,z);scratch.scale.set(w,h,d);
      scratch.rotation.set(rx,ry,rz,'YXZ');scratch.updateMatrix();
      const mesh=customByShape[shape];
      if(mesh){
        const index=mesh.count;
        if(index>=mesh.instanceMatrix.count)throw new Error('Telescope '+shape+' instance pool is too small');
        mesh.setMatrixAt(index,scratch.matrix);mesh.setColorAt(index,tint.setHex(c));mesh.count++;
      }else if(!brickPool?.add(shape,c,scratch.matrix)){
        throw new Error('Telescope brick pool is too small for '+shape);
      }
    }
  }
  function setLevel(rank,power){
    if(disposed)return null;
    if(rank===current?.rank&&power===current.opticalLevel)return current;
    const spec=telescopeVisualSpec(rank,power);
    if(spec.rank!==current?.rank){
      const params=telescopeBlueprint(spec);
      mountShell.begin();bodyShell.begin();for(const mesh of custom)mesh.count=0;
      fill(params.fixed,mountShell,{facet:mountFacet});
      fill(params.swivel,null,{facet:yoke});
      fill(params.moving,bodyShell,{facet:bodyFacet,drum:barrel,glass:glazing});
      mountShell.finish();bodyShell.finish();
      for(const mesh of root.children){
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        mesh.computeBoundingSphere();mesh.computeBoundingBox();
      }
      root.userData.rank=spec.rank;root.userData.stage=spec.stage;root.userData.zoneId=spec.theme.zoneId;
      root.userData.worldIndex=spec.index;
    }
    if(spec.opticalLevel!==currentPower||spec.rank!==current?.rank){
      currentPower=spec.opticalLevel;
      window.emissive.copy(tint.setHex(spec.theme.glass)).lerp(white,.42);
      window.emissiveIntensity=.08+.27*((currentPower-1)/15);
      root.userData.opticalLevel=currentPower;
    }
    current=spec;
    return spec;
  }
  setLevel(1,1);setAim(0,0);
  return {root,setLevel,setAim,get spec(){return current;},dispose(){
    if(disposed)return;disposed=true;
    mountShell.dispose();bodyShell.dispose();for(const mesh of custom){mesh.removeFromParent();mesh.dispose();}
    shell.dispose();window.dispose();root.removeFromParent();
  }};
}
