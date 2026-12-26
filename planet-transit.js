import * as T from 'three';
import {isPlayableZone,isExoplanetZone,nextTransitZone} from './solar-system.js';
import {createSolarGlobe} from './planet-environment.js';
import {createMarsOrb} from './mars-visuals.js';
import {EXO_STARS,isExoStar} from './exo-catalog.js';
import {createExoGlobe} from './exo-environment.js';

const NEUTRAL_PITCH=Math.atan2(.72-2.52,8);
const PORTAL_AIM=Object.freeze({yaw:.10,pitch:.21});
const EMPTY=Object.freeze({
  nextPlanetId:null,transitDestination:null,transitDirection:null,
  setTransitDestination:()=>false,alignedTransit:()=>false,pickTransit:()=>null,update:()=>{},dispose:()=>{},
  setStarObservation:()=>false,starObservation:null,pickStarObservation:()=>null,
});

// Star observations have their own token and ray. They never enter the
// planet route, purchase, or wildlife ledgers, even under the reticle.
export function createScopeStarObservation({scene,camera,blocked,pickAnimal}){
  const raycaster=new T.Raycaster(),center=new T.Vector2(),hits=[];
  let skin=null,target=null,disposed=false;
  function clear(){
    if(!skin)return;
    const previous=skin;skin=null;target=null;
    scene.remove(previous.root);previous.dispose();
  }
  function setStarObservation(id=null){
    if(disposed||(id!==null&&!isExoStar(id))||id===(target?.id??null))return false;
    const next=id===null?null:createExoGlobe(id);
    clear();
    if(next){
      const {direction}=EXO_STARS[id],altitude=NEUTRAL_PITCH+direction.pitch,depth=98;
      next.root.position.copy(camera.position).add(new T.Vector3(
        Math.sin(direction.yaw)*Math.cos(altitude),Math.sin(altitude),-Math.cos(direction.yaw)*Math.cos(altitude)
      ).multiplyScalar(depth));
      next.root.scale.setScalar(3.55);next.root.name=id+'-observed-star';
      skin=next;target=Object.freeze({kind:'star',id,root:next.root,direction});
      scene.add(next.root);next.root.updateMatrixWorld(true);
    }
    return true;
  }
  function pickStarObservation(){
    if(!skin?.root.visible||!skin.globe.visible)return null;
    raycaster.setFromCamera(center,camera);raycaster.near=camera.near;raycaster.far=camera.far;
    hits.length=0;raycaster.intersectObject(skin.globe,false,hits);
    const surface=hits[0];
    return surface&&!blocked(raycaster,surface.distance,hits)&&!pickAnimal?.()?target:null;
  }
  function dispose(){disposed=true;clear();}
  return Object.freeze({setStarObservation,pickStarObservation,dispose,get starObservation(){return target;}});
}

function planetSkin(id){
  if(isExoplanetZone(id))return createExoGlobe(id);
  if(id!=='mars')return createSolarGlobe(id);
  const globe=createMarsOrb();
  // The Mars sphere geometry is shared with the Lunar globe and the flight.
  return {root:globe,globe,dispose:()=>globe.material.dispose()};
}

export function createPlanetTransit({origin,scene,camera,blocked,pickAnimal}){
  if(!isPlayableZone(origin)||origin==='moon')return EMPTY;
  const observation=createScopeStarObservation({scene,camera,blocked,pickAnimal});
  const nextPlanetId=nextTransitZone(origin),depth=78;
  const {yaw,pitch}=PORTAL_AIM,altitude=NEUTRAL_PITCH+pitch;
  const position=camera.position.clone().add(new T.Vector3(
    Math.sin(yaw)*Math.cos(altitude),Math.sin(altitude),-Math.cos(yaw)*Math.cos(altitude),
  ).multiplyScalar(depth));
  const raycaster=new T.Raycaster(),center=new T.Vector2(),hits=[];
  let skin=null,route=null,disposed=false;

  function removeCurrent(){
    if(!skin)return;
    const former=skin;skin=null;route=null;
    scene.remove(former.root);former.dispose();
  }
  function setTransitDestination(destination=null){
    if(disposed||(destination!==null&&
      (!isPlayableZone(destination)||destination==='moon'||destination===origin)))return false;
    const desired=destination??nextPlanetId;
    if((route?.destination??null)===desired)return false;
    // Load the replacement first; an unavailable skin never tears down the old real disk.
    const next=desired===null?null:planetSkin(desired);
    removeCurrent();
    if(next){
      const {root}=next;
      root.position.copy(position);root.scale.setScalar(2.4);root.name=desired+'-chain-globe';
      skin=next;route=Object.freeze({kind:'planet',destination:desired,planetId:desired,root});
      scene.add(root);root.updateMatrixWorld(true);
    }
    return true;
  }
  function transitSurface(){
    if(disposed||!skin?.root.visible||!skin.globe.visible)return null;
    raycaster.setFromCamera(center,camera);raycaster.near=camera.near;raycaster.far=camera.far;
    hits.length=0;raycaster.intersectObject(skin.globe,false,hits);
    return hits[0]??null;
  }
  // This raw alignment query never grants a flight or a purchase through occlusion.
  function alignedTransit(destination){
    return Boolean(route&&route.destination===destination&&transitSurface());
  }
  function pickTransit(){
    const nearest=transitSurface();
    // Decorative rings cannot navigate. Opaque land and real, closer prey can block the globe.
    if(!nearest||blocked(raycaster,nearest.distance,hits)||pickAnimal())return null;
    return route;
  }
  function update(elapsed){
    if(!disposed&&skin&&Number.isFinite(elapsed))skin.globe.rotation.y=elapsed*.053;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;removeCurrent();observation.dispose();
  }
  setTransitDestination();
  return Object.freeze({
    nextPlanetId,
    get transitDestination(){return route?.destination??null;},
    get transitDirection(){return route?PORTAL_AIM:null;},
    setTransitDestination,alignedTransit,pickTransit,update,dispose,
    get starObservation(){return observation.starObservation;},
    setStarObservation:observation.setStarObservation,pickStarObservation:observation.pickStarObservation,
  });
}
