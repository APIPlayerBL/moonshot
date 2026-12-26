import * as T from 'three';

// Playable planet scopes share four real search lanes. The Moon retains its own habitat.
const lane=(id,yaw,distance)=>Object.freeze({id,yaw:Object.freeze(yaw),distance:Object.freeze(distance)});
export const PLANET_HABITAT_SECTORS=Object.freeze([
  lane('inner-west',[-.49,-.28],[11,19]),
  lane('inner-east',[.30,.49],[11,19]),
  lane('outer-west',[-.81,-.56],[55,76]),
  lane('outer-east',[.57,.81],[55,76]),
]);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const lerp=(a,b,t)=>a+(b-a)*t;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const TAU=2*Math.PI;
const spiral=2.399963229728653;
const depthBands=[[.05,.38],[.65,.97],[.26,.70],[.08,.94]];
// Each UTC pair has one open flank and one genuinely distant shelf at 69m or farther.
const outerDepthBands=[[55,63.4],[69,75.6],[57.5,65],[70,76]].map(([lo,hi])=>[(lo-55)/21,(hi-55)/21]);
const depthGrid=[.12,.88,.40,.65,0,1,.28,.54,.76];
const angleGrid=[.33,.75,.10,.55,.92,0,1];

export function habitatHash(value){
  let x=value>>>0;
  x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);
  return (x^(x>>>15))>>>0;
}
export function habitatRandom(seed){
  let value=seed>>>0;
  return ()=>((value=Math.imul(value,1664525)+1013904223>>>0)/4294967296);
}

/**
 * Reserve four distinct physical homes (two per alternating UTC population)
 * in a single lane. Authoritative terrain/mesh probes belong to the optical
 * scene. Sampling uses its own RNG; aim, frame timing and capture history
 * cannot change the habitat or send a creature to a non-rendered site.
 */
export function planPlanetHabitat({slot,seed,cameraZ,ground,contains,clear,anchorY,float=0,baseOffset=.057,atmospheric=false}){
  const sector=PLANET_HABITAT_SECTORS[slot];
  if(!sector)return [];
  const outer=slot>=2,bands=outer?outerDepthBands:depthBands;
  const seedForSlot=habitatHash(seed^Math.imul(slot+1,0x6a09e667));
  const pointAt=(rho,yaw)=>({x:Math.sin(yaw)*rho,z:cameraZ-Math.cos(yaw)*rho});
  function routeAt(home,phase){
    const fromLens=Math.hypot(home.x,home.z-cameraZ);
    // Distant models gain some physical size, never per-frame or because the player aims.
    const scale=clamp(.88+fromLens*.032,1.12,3.36);
    function sample({x,z}){
      if(!contains(x,z))return null;
      const yaw=Math.atan2(x,cameraZ-z),radius=Math.hypot(x,cameraZ-z);
      if(yaw<sector.yaw[0]-.008||yaw>sector.yaw[1]+.008||
        radius<sector.distance[0]-.65||radius>sector.distance[1]+.65)return null;
      const y=ground(x,z);
      if(!Number.isFinite(y))return null;
      if(!atmospheric){
        for(const [dx,dz] of [[.28,0],[-.28,0],[0,.28],[0,-.28]])
          if(Math.abs(ground(x+dx,z+dz)-y)>.19)return null;
      }
      const torso=y+float+baseOffset+anchorY*scale;
      return clear(x,torso,z)&&clear(x,torso+.16*scale,z)?y:null;
    }
    const homeY=sample(home);
    if(homeY===null)return null;
    const nodes=[home];
    // Enough genuine walking for the chosen patch, with finite tries and safe pauses.
    for(let i=0;i<10&&nodes.length<3;i++){
      const angle=phase+i*spiral,radius=i%3===0?1.36:i%3===1?1.05:.78;
      const target={x:home.x+Math.sin(angle)*radius,z:home.z+Math.cos(angle)*radius};
      if(nodes.some(p=>distance(p,target)<.54))continue;
      let height=homeY,clearSegment=true;
      for(let j=1;j<=5;j++){
        const point={x:lerp(home.x,target.x,j/5),z:lerp(home.z,target.z,j/5)};
        const level=sample(point);
        if(level===null||(!atmospheric&&Math.abs(level-height)>.115)){clearSegment=false;break;}
        height=level;
      }
      if(clearSegment)nodes.push(target);
    }
    return nodes.length>=2?{home,scale,nodes}:null;
  }
  function search(salt,spacing,randomize){
    const random=habitatRandom(salt),sites=[];
    function candidate(u,v,phase){
      const home=pointAt(lerp(...sector.distance,u),lerp(...sector.yaw,v));
      if(sites.some(next=>distance(home,next.home)<spacing))return false;
      const route=routeAt(home,phase);
      if(!route)return false;
      sites.push(route);
      return true;
    }
    for(const [lo,hi] of bands){
      let found=false;
      if(randomize)for(let i=0;i<12&&!found;i++){
        found=candidate(lerp(lo,hi,random()),lerp(.07,.93,random()),random()*TAU);
      }
      if(!found){
        // Far lanes must retain both of their distinct depth tiers even when using a fallback.
        const there=depthGrid.filter(d=>d>=lo&&d<=hi);
        const depths=outer?there.concat([lerp(lo,hi,.26),lerp(lo,hi,.57),lerp(lo,hi,.83),lo,hi]):
          there.concat(depthGrid.filter(d=>d<lo||d>hi));
        for(const d of depths){
          for(const y of angleGrid){
            if(candidate(d,y,d*9+y*5+slot)){found=true;break;}
          }
          if(found)break;
        }
      }
      if(!found)return [];
    }
    return sites;
  }
  const first=search(seedForSlot,2.62,true);
  return first.length===4?first:search(habitatHash(seedForSlot^0x9e3779b1),2.30,false);
}

// Each adjacent UTC slice picks from a disjoint pair; an individual capture
// alternates homes inside its own pair. The deterministic choice is independent
// of previously rendered movement and never touches another persistent slot.
export function planetHabitatRoute(sites,generation,ordinal,salt,slot){
  const pair=(generation%2)*2;
  const offset=(ordinal%2)^(habitatHash(salt^Math.imul(slot+1,0x85ebca6b))&1);
  return sites[pair+offset];
}

// Construction-only broad phase. Exact candidate triangles are still raycast
// with their own material and transform; live aiming keeps scene raycasting below.
export function createHabitatSightProbe(occluders){
  const entryPoint=new T.Vector3(),instanceMatrix=new T.Matrix4(),hits=[],entries=[];
  for(const mesh of occluders){
    if(!mesh.visible)continue;
    mesh.updateWorldMatrix(true,false);
    if(mesh.isInstancedMesh){
      mesh.geometry.computeBoundingBox();
      const bounds=mesh.geometry.boundingBox;
      const proxy=new T.Mesh(mesh.geometry,mesh.material);
      const instances=[];
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,instanceMatrix);
        const matrix=new T.Matrix4().multiplyMatrices(mesh.matrixWorld,instanceMatrix);
        instances.push({matrix,bounds:bounds.clone().applyMatrix4(matrix)});
      }
      entries.push({proxy,instances,bounds:new T.Box3().setFromObject(mesh)});
    }else entries.push({mesh,bounds:new T.Box3().setFromObject(mesh)});
  }
  function mayHit(ray,farSquared,bounds){
    const entry=ray.intersectBox(bounds,entryPoint);
    return !!entry&&(ray.origin.distanceToSquared(entry)<=farSquared||bounds.containsPoint(ray.origin));
  }
  return (raycaster,distance)=>{
    raycaster.far=distance-.001;
    const ray=raycaster.ray,farSquared=raycaster.far*raycaster.far;
    for(const entry of entries){
      if(!mayHit(ray,farSquared,entry.bounds))continue;
      if(entry.mesh){
        hits.length=0;raycaster.intersectObject(entry.mesh,false,hits);
        if(hits.length)return true;
      }else for(const item of entry.instances){
        if(!mayHit(ray,farSquared,item.bounds))continue;
        entry.proxy.matrixWorld.copy(item.matrix);
        hits.length=0;raycaster.intersectObject(entry.proxy,false,hits);
        if(hits.length)return true;
      }
    }
    return false;
  };
}
