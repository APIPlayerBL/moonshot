import * as T from 'three';
import {SCOPE_PITCH_LIMIT,SCOPE_YAW_LIMIT} from './moon.js';
import {createPlanetEnvironment} from './planet-environment.js';
import {createExoEnvironment} from './exo-environment.js';
import {isPlayableZone,isExoplanetZone} from './solar-system.js';
import {createPlanetTransit} from './planet-transit.js';
import {createPlanetCreature} from './planet-creatures.js';
import {planPlanetHabitat,planetHabitatRoute,habitatHash,habitatRandom,createHabitatSightProbe} from './planet-habitat.js';
import {MAX_WILD_ORDINAL,WILD_SLOT_SPECIES,rollWildlifeRarity} from './wildlife-rarity.js';

const NEUTRAL_PITCH=Math.atan2(.72-2.52,8);
const IDLES=['look','sniff','breathe','groom','listen'];
const MARS_IDLE=Object.freeze({
  'mars-fox':['sniff','listen','groom'],'mars-tortoise':['breathe','emerge','shell'],
});
const knownZone=zone=>isPlayableZone(zone)&&zone!=='moon';
const validSeed=seed=>Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff;
const validOrdinal=value=>Number.isSafeInteger(value)&&value>=0&&value<=MAX_WILD_ORDINAL;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=T.MathUtils.lerp;

function requestedGameSeed(zone,explicit){
  const search=new URLSearchParams(globalThis.location?.search??'');
  const query=search.get(zone+'Seed')??(zone==='mars'?null:search.get('planetSeed'));
  const value=explicit??(query!==null&&/^\d{1,10}$/.test(query)?Number(query):NaN);
  return validSeed(value)?value:null;
}
function cycleSeed(base,generation,zone){
  let salt=0x4d415253;
  if(zone!=='mars'){
    salt=0x534f4c52;
    for(let i=0;i<zone.length;i++)salt=Math.imul(salt^zone.charCodeAt(i),0x01000193);
  }
  return habitatHash(base^salt^Math.imul(generation>>>0,0x9e3779b1)^Math.imul(Math.floor(generation/0x100000000),0x85ebca6b));
}

export function createPlanetZone(zone,{seed:providedSeed,wildlifeSeed,environmentFactory,creatureFactory=createPlanetCreature}={}){
  if(!knownZone(zone)||(zone==='mars'&&typeof environmentFactory!=='function'))throw new RangeError('Unknown planet hunting zone');
  const mars=zone==='mars';
  const slots=WILD_SLOT_SPECIES[zone],initialOrdinals=slots.map(()=>0);
  const validOrdinals=values=>Array.isArray(values)&&values.length===slots.length&&slots.every((_,i)=>validOrdinal(values[i]));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,260),targets=[],states=[];
  const pinnedSeed=requestedGameSeed(zone,providedSeed),localSeed=pinnedSeed??(validSeed(wildlifeSeed)?wildlifeSeed:Math.floor(Math.random()*0x100000000));
  let generationSalt=cycleSeed(localSeed,0,zone),zoom=1,wildlifeGeneration=0,disposed=false;
  const env=environmentFactory?environmentFactory(scene):isExoplanetZone(zone)
    ?createExoEnvironment(zone,scene):createPlanetEnvironment(zone,scene),ground=env.ground;
  const contains=env.contains??((x,z)=>Math.abs(x)<=31.8&&z>=-39.8&&z<=7.8);
  const baseOffset=mars?.055:.057;
  const opticalRay=new T.Raycaster(),siteRay=new T.Raycaster(),center=new T.Vector2(),hits=[],direction=new T.Vector3();
  let habitatBlocked=null;
  const shadowGeometry=new T.CircleGeometry(1,mars?18:16),shadowMaterial=new T.MeshBasicMaterial({
    color:mars?0x4a271b:env.atmospheric?0x343451:0x242526,transparent:true,opacity:mars?.28:env.atmospheric?.14:.25,depthWrite:false,
  });

  camera.rotation.order='YXZ';camera.position.set(0,2.52,8);
  const transit=createPlanetTransit({origin:zone,scene,camera,blocked,pickAnimal:pick});
  function setAim(yaw,pitch){
    if(!Number.isFinite(yaw)||!Number.isFinite(pitch))return;
    camera.rotation.set(NEUTRAL_PITCH+T.MathUtils.clamp(pitch,-SCOPE_PITCH_LIMIT,SCOPE_PITCH_LIMIT),-T.MathUtils.clamp(yaw,-SCOPE_YAW_LIMIT,SCOPE_YAW_LIMIT),0);
    camera.updateMatrixWorld();
  }
  const labelRay=new T.Raycaster(),labelDirection=new T.Vector3(),labelHits=[];
  function resetFocus(){zoom=1;camera.zoom=1;camera.updateProjectionMatrix();setAim(0,0);}
  function isVisible(part,root){
    for(let o=part;o;o=o.parent){if(!o.visible)return false;if(o===root)return true;}
    return false;
  }
  function blocked(ray,distance,intersections){
    ray.far=distance-.001;
    for(const mesh of env.occluders){
      if(!mesh.visible)continue;
      intersections.length=0;ray.intersectObject(mesh,false,intersections);
      if(intersections.length)return true;
    }
    return false;
  }
  function pick(){
    if(disposed)return null;
    opticalRay.setFromCamera(center,camera);opticalRay.near=camera.near;opticalRay.far=camera.far;
    let winner=null,nearest=Infinity;
    for(const target of targets){
      if(!target.root.visible)continue;
      hits.length=0;opticalRay.intersectObject(target.root,true,hits);
      const hit=hits.find(item=>isVisible(item.object,target.root));
      if(hit&&hit.distance<nearest){winner=target;nearest=hit.distance;}
    }
    return winner&&!blocked(opticalRay,nearest,hits)?winner:null;
  }

  function clearPoint(x,y,z){
    direction.set(x-camera.position.x,y-camera.position.y,z-camera.position.z);
    const yaw=Math.atan2(direction.x,-direction.z),pitch=Math.atan2(direction.y,Math.hypot(direction.x,direction.z))-NEUTRAL_PITCH;
    if(Math.abs(yaw)>SCOPE_YAW_LIMIT-.04||Math.abs(pitch)>SCOPE_PITCH_LIMIT-.04||Math.abs(yaw)<.095)return false;
    const distance=direction.length();
    siteRay.set(camera.position,direction.normalize());siteRay.near=camera.near;
    return !habitatBlocked(siteRay,distance);
  }
  function publishSpawn(state,ordinal){
    const {slot,rig:{root},aimPoint}=state;
    const rarity=rollWildlifeRarity(wildlifeGeneration,zone,slot,ordinal);
    state.ordinal=ordinal;root.userData.rarity=rarity;
    state.target=Object.freeze({root,rarity,species:slots[slot],zone,slot,generation:wildlifeGeneration,ordinal,spawnOrdinal:ordinal,aimPoint});
    targets[slot]=state.target;
    state.animalLabel=Object.freeze({
      ...state.target,
      key:state.target.zone+':'+wildlifeGeneration+':'+slot+':'+ordinal,
      head:root.getObjectByName(mars?'mars-creature-head':'planet-creature-head')??null,
      body:root.getObjectByName(mars?'mars-creature-torso':'planet-creature-body')??null,
    });
  }
  function between(state,a,b){return lerp(a,b,state.random());}
  function rest(state,opening=false){
    const options=state.idles.filter(id=>id!==state.idle);
    state.idle=options[Math.floor(state.random()*options.length)];
    state.idleElapsed=0;
    state.restDuration=opening?(mars?between(state,9.7,11.8):between(state,9.8,12.4))
      :(mars?between(state,7.5,9.3):between(state,7.5,9.7));
  }
  function settleFoot(state){
    const root=state.rig.root,{x,z}=root.position,y=ground(x,z);
    root.position.y=y+state.float+baseOffset;
    state.shadow.position.set(x,y+(mars?.015:.017),z);
    state.shadow.scale.set(state.route.scale*(mars?.48:.56),state.route.scale*(mars?.67:.66),1);
  }
  function place(state){
    const route=planetHabitatRoute(state.sites,wildlifeGeneration,state.ordinal,generationSalt,state.slot);
    state.random=habitatRandom(habitatHash(generationSalt^Math.imul(state.slot+1,0x517cc1b7)
      ^Math.imul(state.ordinal+1,0x85ebca6b)));
    state.route=route;state.node=0;state.next=-1;state.lastOuter=-1;state.travel=0;state.speed=0;state.idle=undefined;
    const root=state.rig.root,{x,z}=route.home;
    root.position.x=x;root.position.z=z;root.rotation.y=Math.atan2(-x,camera.position.z-z)+between(state,mars?-.27:-.31,mars?.27:.31);
    root.scale.setScalar(route.scale);root.visible=true;state.shadow.visible=true;
    settleFoot(state);rest(state,true);state.rig.update(0,{moving:false,speed:0,idle:state.idle,idleElapsed:0});
  }
  function addTarget(slot){
    const species=slots[slot],rig=creatureFactory(species,habitatHash(localSeed^Math.imul(slot+1,0x21f0aaad)));
    const shadow=new T.Mesh(shadowGeometry,shadowMaterial);shadow.rotation.x=-Math.PI*.5;
    const float=env.atmospheric?.58+(slot%2)*.20:(species==='venus-mistmoth'?.52:(rig.root.userData.habitatFloat??0));
    const idles=mars?MARS_IDLE[species]:IDLES;
    const sites=planPlanetHabitat({slot,seed:localSeed,cameraZ:camera.position.z,ground,contains,
      clear:clearPoint,anchorY:rig.anchor.y,float,baseOffset,atmospheric:env.atmospheric});
    if(sites.length!==4)throw new Error('No safe habitat bank in '+zone+' slot '+slot);
    const state={slot,species,rig,shadow,float,idles,sites,aimPoint:Object.freeze(rig.anchor.toArray()),caught:null};
    states.push(state);scene.add(rig.root,shadow);publishSpawn(state,0);place(state);
  }
  function markCaught(target,nextOrdinal=(target?.ordinal??-1)+1){
    const state=states.find(entry=>entry.target===target);
    if(disposed||!state||!target.root.visible||state.caught||!validOrdinal(nextOrdinal)||nextOrdinal!==target.ordinal+1)return false;
    state.ordinal=nextOrdinal;state.caught={x:target.root.position.x,z:target.root.position.z};
    target.root.visible=false;state.shadow.visible=false;
    return true;
  }
  function beginSession(){
    if(disposed)return;
    for(const state of states)if(state.caught){
      state.caught=null;publishSpawn(state,state.ordinal);place(state);
    }
    scene.updateMatrixWorld();
  }
  function applyWildlifeOrdinals(generation,ordinals){
    if(disposed||generation!==wildlifeGeneration||!validOrdinals(ordinals))return false;
    let changed=false;
    for(const state of states){
      const next=ordinals[state.slot];if(next===state.ordinal)continue;
      state.caught=null;publishSpawn(state,next);place(state);changed=true;
    }
    if(changed)scene.updateMatrixWorld();
    return changed;
  }
  function applyGeneration(generation,sharedSeed,ordinals=initialOrdinals){
    if(disposed||!Number.isSafeInteger(generation)||generation<=wildlifeGeneration||!validOrdinals(ordinals)||
      rollWildlifeRarity(generation,zone,0,ordinals[0])===null)return false;
    wildlifeGeneration=generation;
    generationSalt=cycleSeed(pinnedSeed??(validSeed(sharedSeed)?sharedSeed:localSeed),generation,zone);
    for(const state of states){
      state.caught=null;publishSpawn(state,ordinals[state.slot]);place(state);
    }
    zoom=1;camera.zoom=1;camera.updateProjectionMatrix();scene.updateMatrixWorld();
    return true;
  }
  function getAnimalLabelTargets(){
    const labels=[];
    for(const state of states){
      const target=state.target;
      if(target===targets[state.slot]&&target.generation===wildlifeGeneration&&!state.caught&&target.root.visible){
        labels.push(state.animalLabel);
      }
    }
    return labels;
  }
  function isAnimalLabelOccluded(from,to){
    if(disposed||!from?.isVector3||!to?.isVector3)return true;
    labelDirection.subVectors(to,from);
    const distance=labelDirection.length();
    if(!Number.isFinite(distance)||distance<=camera.near)return true;
    labelRay.set(from,labelDirection.normalize());labelRay.near=camera.near;
    // The label ray shares the actual opaque geometry, without moving the capture ray.
    return blocked(labelRay,distance,labelHits);
  }
  function stepState(state,dt){
    const root=state.rig.root;if(!root.visible)return;
    const nodes=state.route.nodes;
    if(state.next<0){
      state.idleElapsed+=dt;
      if(state.idleElapsed>=state.restDuration){
        const choices=nodes.map((_,i)=>i).filter(i=>i>0&&i!==state.lastOuter);
        state.next=state.node===0?(choices[Math.floor(state.random()*choices.length)]??1):0;
        if(state.next>0)state.lastOuter=state.next;
        const speed=mars?(state.species==='mars-fox'?between(state,.31,.41):between(state,.23,.32)):
          env.atmospheric?between(state,.26,.39):between(state,.29,.43);
        state.travel=0;state.duration=range(nodes[state.node],nodes[state.next])/speed;
      }
    }
    if(state.next>=0){
      const a=nodes[state.node],b=nodes[state.next],t=Math.min(1,(state.travel+=dt)/state.duration);
      const ease=t*t*(3-2*t),heading=Math.atan2(b.x-a.x,b.z-a.z);
      const turn=Math.atan2(Math.sin(heading-root.rotation.y),Math.cos(heading-root.rotation.y));
      root.rotation.y+=turn*(1-Math.exp(-dt*5.2));
      root.position.x=lerp(a.x,b.x,ease);root.position.z=lerp(a.z,b.z,ease);
      state.speed=range(a,b)/state.duration*6*t*(1-t);
      if(t===1){state.node=state.next;state.next=-1;state.speed=0;rest(state);}
    }
    settleFoot(state);
    state.rig.update(dt,{moving:state.next>=0,speed:state.speed,idle:state.idle,idleElapsed:state.idleElapsed});
  }
  function update(dt,elapsed,aspect,focus,progress=0){
    if(disposed)return;
    transit.update(elapsed);
    dt=Number.isFinite(dt)?T.MathUtils.clamp(dt,0,.1):0;
    for(const state of states)stepState(state,dt);
    camera.aspect=aspect;camera.fov=T.MathUtils.radToDeg(2*Math.atan(.325/Math.min(1,aspect)));
    const desired=focus?.root?.visible&&targets[focus.slot]===focus?1+.08*T.MathUtils.clamp(progress,0,1):1;
    zoom+=(desired-zoom)*(1-Math.exp(-dt*9));camera.zoom=zoom;camera.updateProjectionMatrix();scene.updateMatrixWorld();
  }
  function dispose(){
    if(disposed)return;
    disposed=true;transit.dispose();env.dispose?.();shadowGeometry.dispose();shadowMaterial.dispose();
    // Creature geometry/materials belong to the shared catalog, including ranch models.
    scene.clear();targets.length=0;states.length=0;
  }
  resetFocus();scene.updateMatrixWorld();
  habitatBlocked=createHabitatSightProbe(env.occluders);
  try{for(let slot=0;slot<slots.length;slot++)addTarget(slot);}catch(error){dispose();throw error;}
  habitatBlocked=null;
  update(0,0,1,null,0);
  return {scene,camera,targets,zone,atmospheric:env.atmospheric,update,setAim,pick,beginSession,markCaught,resetFocus,
    nextPlanetId:transit.nextPlanetId,
    get transitDestination(){return transit.transitDestination;},get transitDirection(){return transit.transitDirection;},
    setTransitDestination:transit.setTransitDestination,alignedTransit:transit.alignedTransit,pickTransit:transit.pickTransit,
    get starObservation(){return transit.starObservation;},setStarObservation:transit.setStarObservation,pickStarObservation:transit.pickStarObservation,
    applyGeneration,applyWildlifeOrdinals,setWildlifeOrdinals:applyWildlifeOrdinals,dispose,getAnimalLabelTargets,isAnimalLabelOccluded};
}
