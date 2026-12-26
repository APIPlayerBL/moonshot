import * as T from 'three';
import {createBrickRabbit} from './brick-rabbit.js';
import {addBrickTerraces,brickTerrainMaterial,brickStrataMaterial} from './brick-environment.js';
import {createMarsOrb} from './mars-visuals.js';
import {addSurveyDistricts,addSurveyFloor,createSolarGlobe,makeSurveyGround,surveySceneryClear,surveyWingHeight} from './planet-environment.js';
import {LUNAR_HABITAT_SECTORS,LUNAR_HABITAT_MAX_RADIUS,LUNAR_FAR_RESERVE_DEPTHS,lunarHabitatSize} from './lunar-habitat.js';
import {createHabitatSightProbe} from './planet-habitat.js';
import {isPlayableZone,isExoplanetZone} from './solar-system.js';
import {PET_RARITY_META} from './ranch-economy.js';
import {createExoGlobe} from './exo-environment.js';
import {createScopeStarObservation} from './planet-transit.js';
import { MAX_WILD_ORDINAL, WILD_SLOT_SPECIES, rollWildlifeRarity } from './wildlife-rarity.js';
import {createLunarRabbitAnimation,LUNAR_RABBIT_IDLES} from './lunar-rabbit-animation.js';

export const SCOPE_YAW_LIMIT=.88;
export const SCOPE_PITCH_LIMIT=.44;

const SECTORS=LUNAR_HABITAT_SECTORS;
const ZONE='moon',SLOTS=WILD_SLOT_SPECIES[ZONE],INITIAL_ORDINALS=Object.freeze(SLOTS.map(()=>0));
const validOrdinal=value=>Number.isSafeInteger(value)&&value>=0&&value<=MAX_WILD_ORDINAL;
const validOrdinals=values=>Array.isArray(values)&&values.length===SLOTS.length&&SLOTS.every((_,slot)=>validOrdinal(values[slot]));
const COAT_SCALE=Object.freeze({common:1,rare:1.025,epic:1.05,legendary:1.075});
function requestedGameSeed(explicit){
  const query=new URLSearchParams(globalThis.location?.search??'').get('moonSeed');
  const value=explicit ?? (query!==null && /^\d{1,10}$/.test(query) ? Number(query) : NaN);
  return validSeed(value)?value:null;
}
const validSeed=seed=>Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff;
function cycleSeed(base,generation){
  let value=base^0x4d4f4f4e^Math.imul(generation>>>0,0x9e3779b1)^Math.imul(Math.floor(generation/0x100000000),0x85ebca6b);
  value=Math.imul(value^(value>>>16),0x21f0aaad);
  value=Math.imul(value^(value>>>15),0x735a2d97);
  return (value^(value>>>15))>>>0;
}

export function createMoon({seed:requestedSeed,wildlifeSeed}={}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,280),targets=[],occluders=[];
  const pinnedSeed=requestedGameSeed(requestedSeed),localSeed=pinnedSeed??(validSeed(wildlifeSeed)?wildlifeSeed:Math.floor(Math.random()*0x100000000));
  let seed=2084,roamSeed=localSeed,wildlifeGeneration=0;
  const wander=()=>((roamSeed=Math.imul(roamSeed,1664525)+1013904223>>>0)/4294967296);
  const between=(a,b)=>a+(b-a)*wander();
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pi=Math.PI,V=T.Vector3;
  scene.background=new T.Color(0x071027);
  scene.fog=new T.FogExp2(0x6a759f,.0123);
  scene.add(new T.HemisphereLight(0xe4e9ff,0x79779e,1.16));
  for(const [color,power,x,y,z] of [[0xffe6d3,2.14,4,7,3],[0x8db7ff,1.45,-2,3,-4]]){
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }
  // A fixed world-space celestial shell, centered on the telescope eye.
  // Both layers completely surround its aim; neither has a rectangular edge.
  const skyCenter=new V(0,2.52,8),starRadius=232,stars=[];
  for(let i=0;i<8500;i++){
    // Preserve the two seeded draws per star before terrain generation. Smooth
    // spherical density favors the existing observation band without a hard edge.
    const u=rand()*2-1,v=rand()*2-1;
    const azimuth=pi*u*(.52+.48*u*u),height=v*(.47+.53*v*v);
    const ring=Math.sqrt(1-height*height);
    stars.push(starRadius*ring*Math.sin(azimuth),starRadius*height,-starRadius*ring*Math.cos(azimuth));
  }
  const starGeo=new T.BufferGeometry();
  starGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3));
  const starShell=new T.Points(starGeo,new T.PointsMaterial({size:.094*starRadius/102,color:0xdfecff,fog:false,depthWrite:false}));
  starShell.name='moon-star-shell';starShell.position.copy(skyCenter);starShell.renderOrder=-90;scene.add(starShell);
  const sky=new T.Mesh(new T.SphereGeometry(250,28,16),new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,fog:false,
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 p;void main(){
      vec3 d=normalize(p);
      float y=2.52+103.*d.y;
      vec3 color=mix(vec3(.016,.052,.247),vec3(.002,.006,.035),smoothstep(-2.,12.,y));
      // Signed direction, not wrapped UVs: even the gentle nebula is continuous.
      float wake=103.*(d.y-.40*d.x)-4.48+.34*sin(19.*d.x+11.*d.z)+.16*sin(47.*d.x-9.*d.y);
      color+=vec3(.063,.043,.151)*exp(-abs(wake)*.56);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`
  }));sky.name='moon-sky-dome';sky.position.copy(skyCenter);sky.renderOrder=-100;sky.frustumCulled=false;scene.add(sky);

  const craters=[[-.95,1.65,.53],[.68,1.98,.29],[-2.2,-2.61,.68],[.14,-3.3,.57],[2.7,.35,.42],[-3.4,.15,.6],
    [-6.1,-.82,1.04],[-9,-5.7,1.7],[5.3,-1.47,1.31],[9.8,-7.2,1.18],[4.3,4.2,.96],[-3.4,-9,2.4],[-14,-9,1.9],[14.5,-13.1,2.4],[-17,-19,3],[1.7,-23.6,3.8],[16.4,-26.8,3.2]];
  function authoredGround(x,z){
    // The accessible side curves into the horizon, with a raised ridge on the right.
    const radial=Math.hypot(x,8-z),low=T.MathUtils.smoothstep(radial,28,59),deep=T.MathUtils.smoothstep(radial,47,83);
    const grand=T.MathUtils.smoothstep(radial,75,136);
    let y=-(x*x+(z+2)**2)/(227+447*low+236*grand)+.023*Math.sin(x*5+z*2)+.014*Math.cos(x*13-z*9);
    y+=2.66*Math.exp(-((x-8.2)**2/5.6+(z+4.5)**2/4.2));
    y+=.56*Math.exp(-((x+10.2)**2/5+(z+5.3)**2/10));
    y+=2.9*Math.exp(-((x+12.6)**2/14+(z+14.8)**2/9));
    y+=3.8*Math.exp(-((x-16.2)**2/11+(z+18.6)**2/17));
    for(const [cx,cz,r] of craters){
      const d=Math.hypot(x-cx,z-cz)/r;
      y+=r*(.15*Math.exp(-((d-1)**2)*50)-.72*Math.max(0,1-d*d));
    }
    // New arcuate rims and basalt highlands beyond the original crater floor.
    const r1=Math.hypot(x+35,z+49)/12,r2=Math.hypot(x-43,z+61)/15;
    y+=deep*(2.45*Math.exp(-32*(r1-1)**2)-2.15*Math.max(0,1-r1*r1)+
      2.71*Math.exp(-34*(r2-1)**2)-2.91*Math.max(0,1-r2*r2)+
      3.42*Math.exp(-((x+44)**2/240+(z+64)**2/180))+2.87*Math.exp(-((x-40)**2/318+(z+71)**2/185)));
    const outerCrater=Math.hypot(x+64,z+81)/19,outerBasin=Math.hypot(x-69,z+100)/22;
    y+=grand*(3.28*Math.exp(-32*(outerCrater-1)**2)-3.36*Math.max(0,1-outerCrater*outerCrater)+
      4.4*Math.exp(-32*(outerBasin-1)**2)-3.94*Math.max(0,1-outerBasin*outerBasin)+
      5.18*Math.exp(-((x+60)**2/410+(z+98)**2/314))+4.5*Math.exp(-((x-70)**2/435+(z+111)**2/406)));
    return surveyWingHeight(8,x,z,y);
  }
  const ground=makeSurveyGround(authoredGround,{id:'moon'});
  const terrainMaterial=brickTerrainMaterial({step:1.55}),tint=new T.Color(),rimTint=new T.Color(0x8580ad);
  // Preserve the high-detail inner craters; outside fine chunks stitch into
  // three coarser rings instead of paying the near mesh cost at the horizon.
  const contains=addSurveyFloor({id:'moon',ground,material:terrainMaterial,occluders,
    register(tile){scene.add(tile);return tile;},
    paint(x,z,y){
      const grain=.96+.035*Math.sin(x*3.1+z*2.7)*Math.cos(x*1.9-z*2.1);
      const far=T.MathUtils.smoothstep(Math.hypot(x,8-z),35,76);
      const belt=.5+.5*Math.sin(x*.18+z*.24+.64*Math.cos(x*.17));
      return tint.setHex(0xa6a0b6).multiplyScalar(grain*(1+Math.max(-.25,Math.min(0,y*.18))))
        .lerp(rimTint,far*(.10+.20*belt));
    }
  });
  const lit=brickStrataMaterial(),bright=new T.MeshStandardMaterial({color:0xffffff,roughness:.36,metalness:.085,emissive:0x155f8a,emissiveIntensity:.46,flatShading:true});
  const rock=new T.DodecahedronGeometry(.63),column=new T.CylinderGeometry(.42,.55,1,11);
  const prism=new T.OctahedronGeometry(.5),batches=new Map(),tmp=new T.Object3D();
  function add(shape,x,y,z,w,h,d,c,roll=0){
    if(!batches.has(shape))batches.set(shape,[]);
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,rand()*6,roll,'ZXY');tmp.updateMatrix();
    batches.get(shape).push([tmp.matrix.clone(),new T.Color(c)]);
  }
  for(let i=0;i<1450;i++){
    const x=rand()*48-24,z=rand()*37-30,s=.018+rand()**5*.27;
    if(craters.some(([cx,cz,r])=>Math.hypot(cx-x,cz-z)<r*1.17))continue;
    add(rock,x,ground(x,z)+.018,z,s,s*.66,s*.89,rand()<.52?0x655a88:0xafa6c9);
  }
  for(let i=0;i<175;i++){
    let x=rand()*78-39,z=-20-rand()*32;const r=1+rand()*3.2;
    let h=(.38+rand()*1.9)*(-z/24)*(1+Math.abs(x)*.052);
    if(Math.hypot(x,8-z)>29&&h>.74&&!surveySceneryClear(x,z,r+1)){
      const side=x<0?-1:1,depth=89+24*((i*.618034)%1),bearing=side*(.35+.53*((i*.361803)%1));
      x=Math.sin(bearing)*depth;z=8-Math.cos(bearing)*depth;h*=1.24;
    }
    add(column,x,ground(x,z)+h*.5-.16,z,r,h,r,rand()<.5?0x7874a5:0x5c5a91);
  }
  for(let i=0;i<17;i++){
    const a=pi*i/16;
    add(rock,4.7+Math.cos(a)*2,2.4*Math.sin(a)+.34,-12,1,1,1,0x7872ab);
  }
  function gradient(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
    for(const [r,a] of [[0,1],[.28,.72],[.64,.25],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(canvas);
  }
  const glowMap=gradient();
  function halo(parent,x,y,z,size,color){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:glowMap,color,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));
    sprite.position.set(x,y,z);sprite.scale.setScalar(size);parent.add(sprite);
  }
  for(const [x,z,r] of [[-1.6,1.26,.28],[1.23,1.76,.25],[-2.4,-1.7,.4],[2.61,-2.38,.42],[.28,-4,.34],[-4,-3,.74],[4,-1,.49],
    [-7,-2.8,.49],[-9.5,-5.8,.56],[8.65,-5.5,.58],[7.8,-7.2,.46],[-1.85,4.6,.41],[3.6,3,.44],[-13,-11.2,.9],[15.2,-11.6,.86],[-7.3,-16.3,.57],[10.4,-20.3,.73]]){
    const y=ground(x,z);
    for(let i=-1;i<=1;i++)add(prism,x+.38*r*i,y+r*.45,z,r*.52,r*(1.9-.5*Math.abs(i)),r*.56,i?0x49baff:0x83fcff,-i*.47);
    halo(scene,x,y+r*.38,z+.1,r*3.2,0x2cccff);
  }
  // Landmark arches/rims sit at different depths, not on the rabbit positions.
  for(let i=0;i<15;i++){
    const a=pi*i/14;
    const x=-16.2+Math.cos(a)*3.4,z=-17.5;
    add(rock,x,ground(x,z)+3.6*Math.sin(a)+.32,z,1.38,1.22,1.35,0x73719c);
  }
  for(const [shape,list] of batches){
    const batch=new T.InstancedMesh(shape,shape===prism?bright:lit,list.length);
    list.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c);});scene.add(batch);occluders.push(batch);
  }

  const beforeTerraces=new Set(scene.children);
  addBrickTerraces(scene,{id:'moon',ground,colors:[0x9186b7,0x535481,0xb7c4e3],far:-24.5,span:21,steps:7});
  for(const part of scene.children)if(!beforeTerraces.has(part)&&part.isMesh&&!part.material.transparent)occluders.push(part);
  addSurveyDistricts(scene,{id:'moon',mode:8,ground,occluders});
  scene.updateMatrixWorld(true);
  const habitatBlocked=createHabitatSightProbe(occluders);
  const neutralPitch=Math.atan2(.72-2.52,8),center=new T.Vector2(),raycaster=new T.Raycaster(),hits=[];
  const sightRay=new T.Raycaster(),sightDirection=new V();
  const states=[],reserved=[];
  const HOME_CLEARANCE=4.2,HOME_CHANGE=2.7;
  let zoom=1;
  camera.rotation.order='YXZ';
  camera.position.set(0,2.52,8);
  const marsOrb=createMarsOrb(),portalYaw=.10,portalPitch=neutralPitch+.21,portalDepth=78;
  const portalPosition=new V(
    portalDepth*Math.sin(portalYaw)*Math.cos(portalPitch),
    camera.position.y+portalDepth*Math.sin(portalPitch),
    camera.position.z-portalDepth*Math.cos(portalYaw)*Math.cos(portalPitch),
  );
  const observation=createScopeStarObservation({scene,camera,blocked,pickAnimal:pick});
  let transit=null,portal=null;
  function setTransitDestination(destination){
    if(!isPlayableZone(destination)||destination==='moon'||transit?.destination===destination)return false;
    const next=destination==='mars'?{root:marsOrb,globe:marsOrb}:isExoplanetZone(destination)?createExoGlobe(destination):createSolarGlobe(destination);
    if(portal){scene.remove(portal.root);portal.dispose?.();}
    portal=next;
    portal.root.position.copy(portalPosition);portal.root.scale.setScalar(2.4);
    portal.root.name=destination+'-world-target';
    transit=Object.freeze({kind:'planet',destination,planetId:destination,root:portal.root});
    scene.add(portal.root);portal.root.updateMatrixWorld(true);
    return true;
  }
  setTransitDestination('mars');
  function setAim(yaw,pitch){
    camera.rotation.set(neutralPitch+T.MathUtils.clamp(pitch,-SCOPE_PITCH_LIMIT,SCOPE_PITCH_LIMIT),-T.MathUtils.clamp(yaw,-SCOPE_YAW_LIMIT,SCOPE_YAW_LIMIT),0);
    camera.updateMatrixWorld();
  }
  const labelRay=new T.Raycaster(),labelDirection=new T.Vector3(),labelHits=[];
  function resetFocus(){zoom=1;camera.zoom=1;camera.updateProjectionMatrix();setAim(0,0);}
  function isVisible(object,root){
    for(let node=object;node;node=node.parent){
      if(!node.visible)return false;
      if(node===root)return true;
    }
    return false;
  }
  function pick(){
    raycaster.setFromCamera(center,camera);
    raycaster.near=camera.near;raycaster.far=camera.far;
    let nearest=null,distance=Infinity;
    for(const target of targets){
      if(!target.root.visible)continue;
      hits.length=0;raycaster.intersectObject(target.root,true,hits);
      const hit=hits.find(candidate=>isVisible(candidate.object,target.root));
      if(hit&&hit.distance<distance){nearest=target;distance=hit.distance;}
    }
    if(!nearest)return null;
    // Nothing translucent is a blocker; use exactly the opaque meshes rendered in front of the rabbit.
    return blocked(raycaster,distance,hits)?null:nearest;
  }
  function transitSurface(){
    if(!portal?.root.visible||!portal.globe.visible)return null;
    raycaster.setFromCamera(center,camera);
    raycaster.near=camera.near;raycaster.far=camera.far;
    hits.length=0;raycaster.intersectObject(portal.globe,false,hits);
    return hits.find(hit=>isVisible(hit.object,portal.root))??null;
  }
  // Alignment is used only to tell whether the lens has moved off the bought disk.
  function alignedTransit(destination){
    return Boolean(transit&&transit.destination===destination&&transitSurface());
  }
  function pickTransit(){
    const surface=transitSurface();
    if(!surface||blocked(raycaster,surface.distance,hits))return null;
    for(const target of targets){
      if(!target.root.visible)continue;
      hits.length=0;raycaster.intersectObject(target.root,true,hits);
      if(hits.some(hit=>isVisible(hit.object,target.root)))return null;
    }
    return transit;
  }
  function blocked(ray,distance,intersections){
    ray.far=distance-.001;
    for(const blocker of occluders){
      if(!blocker.visible)continue;
      intersections.length=0;ray.intersectObject(blocker,false,intersections);
      if(intersections.length)return true;
    }
    return false;
  }

  const distanceXZ=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function polar(radius,angle){return {x:Math.sin(angle)*radius,z:camera.position.z-Math.cos(angle)*radius};}
  function spotSize(radius){return lunarHabitatSize(radius);}
  function passRay(x,y,z){
    const dx=x-camera.position.x,dy=y-camera.position.y,dz=z-camera.position.z;
    const yaw=Math.atan2(dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz))-neutralPitch;
    if(Math.abs(yaw)>SCOPE_YAW_LIMIT-.035||Math.abs(pitch)>SCOPE_PITCH_LIMIT-.035)return false;
    if(Math.abs(yaw)<.062&&Math.abs(pitch)<.062)return false;
    sightDirection.set(dx,dy,dz);const rayLength=sightDirection.length();
    sightRay.set(camera.position,sightDirection.normalize());sightRay.near=camera.near;
    return !habitatBlocked(sightRay,rayLength);
  }
  function clearSpot(spot,size){
    const {x,z}=spot,y=ground(x,z)+.06;
    if(!contains(x,z)||Math.hypot(x,z-camera.position.z)>LUNAR_HABITAT_MAX_RADIUS)return false;
    const radius=Math.hypot(x-camera.position.x,z-camera.position.z);
    const steep=(dx,dz)=>Math.abs(ground(x+dx,z+dz)-ground(x,z))>.18;
    if(steep(.27,0)||steep(-.27,0)||steep(0,.27)||steep(0,-.27)||
      !passRay(x,y+.28*size,z)||!passRay(x,y+.60*size,z))return false;
    if(radius<=30)return true;
    // The parted torso sits slightly behind its root, and the far toy's
    // yaw/coat can shift the actual catch point either side of that line.
    // Probe a conservative, lower body envelope only in the distant arcs.
    const ux=(x-camera.position.x)/radius,uz=(z-camera.position.z)/radius;
    const tx=x+ux*.119*size,tz=z+uz*.119*size,side=.046*size,low=y+.228*size;
    return passRay(tx,low,tz)&&passRay(tx-uz*side,low,tz+ux*side)&&
      passRay(tx+uz*side,low,tz-ux*side);
  }
  function walkable(a,b,size){
    let lastY=ground(a.x,a.z);
    for(let i=1;i<=5;i++){
      const point={x:T.MathUtils.lerp(a.x,b.x,i/5),z:T.MathUtils.lerp(a.z,b.z,i/5)};
      const y=ground(point.x,point.z);
      if(Math.abs(y-lastY)>distanceXZ(a,b)*.14||!clearSpot(point,size))return false;
      lastY=y;
    }
    return true;
  }
  function routeAt(home,phase){
    const size=spotSize(Math.hypot(home.x,home.z-camera.position.z));
    if(!clearSpot(home,size))return null;
    const nodes=[home];
    for(let i=0;i<10&&nodes.length<4;i++){
      const angle=phase+i*2.39996323,radius=i%3===0?1.26:i%3===1?.96:.74;
      const point={x:home.x+Math.sin(angle)*radius,z:home.z+Math.cos(angle)*radius};
      if(nodes.every(other=>distanceXZ(point,other)>.58)&&walkable(home,point,size))nodes.push(point);
    }
    return nodes.length>1?{home,size,nodes}:null;
  }
  function randomHome(sector){
    const [a,b]=sector.angles[Math.floor(wander()*sector.angles.length)];
    return polar(between(...sector.depth),between(a,b));
  }
  function reserveOptions(sector){
    const options=[];
    function tryHome(home,phase){
      if(!reserved.every(other=>distanceXZ(home,other.home)>=HOME_CLEARANCE)||
        !options.every(other=>distanceXZ(home,other.home)>=3.6))return;
      const route=routeAt(home,phase);if(route)options.push(route);
    }
    if(sector.depth[0]>30){
      // Give each far rabbit two independently safe routes, one near the
      // new horizon and one around the nearer flank. Both need real ground.
      for(const [lo,hi] of LUNAR_FAR_RESERVE_DEPTHS){
        const [a,b]=sector.angles[0];
        const from=options.length;
        for(let i=0;i<14&&options.length===from;i++){
          tryHome(polar(between(lo,hi),between(a,b)),between(0,pi*2));
        }
        for(const v of [.47,.80,.23,.96,.08,0,1])for(const u of [.55,.29,.77,.09,.91,0,1]){
          if(options.length===from)tryHome(polar(T.MathUtils.lerp(lo,hi,v),T.MathUtils.lerp(a,b,u)),v*12+u*5);
        }
      }
    }
    for(let i=0;i<14&&options.length<2;i++)tryHome(randomHome(sector),between(0,pi*2));
    // The same finite polar grid is available for every seed, independent of random luck.
    for(const v of [.15,.86,.54,.32,1,0])for(const [a,b] of sector.angles)for(const u of [.38,.76,.10,1,0]){
      if(options.length<2)tryHome(polar(T.MathUtils.lerp(...sector.depth,v),T.MathUtils.lerp(a,b,u)),v*12+u*5);
    }
    if(options.length<2)throw new Error("Missing validated lunar route");
    reserved.push(...options);
    return options;
  }
  function extendReservedOptions(state){
    // Retain the original two primary choices and their seeded first view;
    // alternate real, prevalidated homes add variety without more rabbits.
    const sector=state.sector,far=sector.depth[0]>30;
    const minSpacing=sector.depth[1]<7?1.06:far?2.45:1.55;
    const own=state.options;
    const current=new Set(own);
    const avoid=reserved.filter(route=>!current.has(route));
    const bands=far?LUNAR_FAR_RESERVE_DEPTHS:[sector.depth,sector.depth];
    for(const [lo,hi] of bands){
      const count=own.length;
      for(const v of [.33,.74,.147,.90,.51,.04,1])for(const u of [.54,.21,.76,.10,.91,.39,0,1])for(const [a,b] of sector.angles){
        if(own.length!==count)continue;
        const home=polar(T.MathUtils.lerp(lo,hi,v),T.MathUtils.lerp(a,b,u));
        if(own.some(route=>distanceXZ(home,route.home)<minSpacing)||
          avoid.some(route=>distanceXZ(home,route.home)<HOME_CLEARANCE))continue;
        const route=routeAt(home,v*13+u*7+state.slot);
        if(route){own.push(route);reserved.push(route);}
      }
    }
  }
  function randomFacing(point){return Math.atan2(-point.x,camera.position.z-point.z)+between(-.34,.34);}
  function newIdle(state,opening=false){
    const idles=LUNAR_RABBIT_IDLES;
    const previous=idles.indexOf(state.idle);
    let i=Math.floor(wander()*(idles.length-(previous>=0?1:0)));
    if(previous>=0&&i>=previous)i++;
    state.idle=idles[i];state.idleElapsed=0;
    state.idleDuration=opening?between(9.4,12.1):between(7.1,9.5);
  }
  function setRoute(state,route){
    state.route=route;state.at=0;state.next=-1;state.lastOuter=-1;state.travel=0;state.speed=0;
    const {x,z}=route.home,root=state.target.root;
    root.position.set(x,ground(x,z)+.06,z);root.rotation.y=randomFacing(route.home);
    root.scale.setScalar(route.size);root.visible=true;
    state.shadow.scale.setScalar(route.size);state.shadow.visible=true;
    state.shadow.position.set(x,ground(x,z)+.017,z);
    newIdle(state,true);
    state.animator.update(0,{moving:false,speed:0,idle:state.idle,idleElapsed:0});
  }
  function publishSpawn(state,ordinal){
    const {root,slot}=state;
    const rarity=rollWildlifeRarity(wildlifeGeneration,ZONE,slot,ordinal);
    if(!state.model||state.target.rarity!==rarity){
      if(state.model)root.remove(state.model);
      state.model=createBrickRabbit(rarity);
      // Do not push new coats beyond the existing, ray-tested legendary size.
      const coat=COAT_SCALE[rarity]??(PET_RARITY_META[rarity]?.rank>=4?COAT_SCALE.legendary:1);
      state.model.scale.setScalar(coat);root.add(state.model);
      state.animator=createLunarRabbitAnimation(state.model,state.animationSeed);
    }
    state.ordinal=ordinal;root.userData.rarity=rarity;
    state.target=Object.freeze({root,rarity,species:SLOTS[slot],zone:ZONE,slot,generation:wildlifeGeneration,ordinal,spawnOrdinal:ordinal});
    targets[slot]=state.target;
    state.animalLabel=Object.freeze({
      ...state.target,
      key:state.target.zone+':'+wildlifeGeneration+':'+slot+':'+ordinal,
      head:root.getObjectByName('lunar-rabbit-head')??null,
      body:root.getObjectByName('lunar-rabbit-torso')??null,
    });
  }
  function newRabbit(slot,sector,options){
    const root=new T.Group();scene.add(root);
    const shadow=new T.Mesh(new T.PlaneGeometry(1.38,1),new T.MeshBasicMaterial({map:glowMap,color:0x170933,transparent:true,opacity:.66,depthWrite:false}));
    shadow.rotation.x=-pi/2;scene.add(shadow);
    const state={root,slot,sector,options,shadow,animationSeed:Math.floor(wander()*0x100000000),caught:null};
    states.push(state);publishSpawn(state,0);setRoute(state,options[Math.floor(wander()*options.length)]);
  }
  function replacementFor(state,oldCapture=state.caught,refresh=false){
    const oldHome=state.route.home;
    const otherStates=states.filter(other=>other!==state);
    const protectedHomes=otherStates.flatMap(other=>[...other.options,other.route]);
    for(let i=0;i<15;i++){
      const home=randomHome(state.sector);
      if(distanceXZ(home,oldHome)<HOME_CHANGE||distanceXZ(home,oldCapture)<1.9||
        !protectedHomes.every(other=>distanceXZ(home,other.home)>=HOME_CLEARANCE))continue;
      const route=routeAt(home,between(0,pi*2));if(route)return route;
    }
    // Reserved sites are mutually separated from all other rabbits, even after their replacements.
    const safe=state.options.reduce((best,next)=>distanceXZ(next.home,oldCapture)>distanceXZ(best.home,oldCapture)?next:best);
    return refresh?(routeAt(safe.home,between(0,pi*2))??safe):safe;
  }
  function markCaught(target,nextOrdinal=(target?.ordinal??-1)+1){
    const state=states.find(entry=>entry.target===target);
    if(!state||!target.root.visible||state.caught||!validOrdinal(nextOrdinal)||nextOrdinal!==target.ordinal+1)return false;
    state.ordinal=nextOrdinal;
    state.caught={x:target.root.position.x,z:target.root.position.z};
    target.root.visible=false;state.shadow.visible=false;
    return true;
  }
  function setWildlifeOrdinals(generation,ordinals){
    if(generation!==wildlifeGeneration||!validOrdinals(ordinals))return false;
    let changed=false;
    for(const state of states){
      const next=ordinals[state.slot];
      // Already committed catches keep their hidden root until same-generation reentry.
      if(next===state.ordinal)continue;
      state.caught=null;publishSpawn(state,next);
      state.target.root.visible=true;state.shadow.visible=true;
      changed=true;
    }
    if(changed)scene.updateMatrixWorld();
    return changed;
  }
  function beginSession(){
    for(const state of states)if(state.caught){
      const route=replacementFor(state);state.caught=null;
      publishSpawn(state,state.ordinal);setRoute(state,route);
    }
    scene.updateMatrixWorld();
  }
  function applyGeneration(generation,sharedSeed,ordinals=INITIAL_ORDINALS){
    if(!Number.isSafeInteger(generation)||generation<=wildlifeGeneration||!validOrdinals(ordinals)||
      rollWildlifeRarity(generation,ZONE,0,ordinals[0])===null)return false;
    wildlifeGeneration=generation;
    const base=pinnedSeed??(validSeed(sharedSeed)?sharedSeed:localSeed);
    roamSeed=cycleSeed(base,generation);
    // The existing safe-route planner sees other animals already moved in this pass.
    // Each fallback home remains reserved by its species, even when a random route is in use.
    for(const state of states){
      const previous=state.caught??state.target.root.position;
      const route=replacementFor(state,previous,true);
      state.caught=null;state.idle=undefined;
      publishSpawn(state,ordinals[state.slot]);setRoute(state,route);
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
    if(!from?.isVector3||!to?.isVector3)return true;
    labelDirection.subVectors(to,from);
    const distance=labelDirection.length();
    if(!Number.isFinite(distance)||distance<=camera.near)return true;
    labelRay.set(from,labelDirection.normalize());labelRay.near=camera.near;
    // The label ray shares the actual opaque geometry, without moving the capture ray.
    return blocked(labelRay,distance,labelHits);
  }
  function stepState(state,dt){
    const root=state.target.root;
    if(!root.visible)return;
    const nodes=state.route.nodes;
    if(state.next<0){
      state.idleElapsed+=dt;
      if(state.idleElapsed>=state.idleDuration){
        if(state.at===0){
          const choices=nodes.map((_,i)=>i).filter(i=>i>0&&i!==state.lastOuter);
          state.next=choices.length?choices[Math.floor(wander()*choices.length)]:1;
          state.lastOuter=state.next;
        }else state.next=0;
        state.travel=0;state.travelDuration=distanceXZ(nodes[state.at],nodes[state.next])/between(.32,.43);
      }
    }
    if(state.next>=0){
      const a=nodes[state.at],b=nodes[state.next],t=Math.min(1,(state.travel+=dt)/state.travelDuration);
      const mix=t*t*(3-2*t),angle=Math.atan2(b.x-a.x,b.z-a.z);
      const delta=Math.atan2(Math.sin(angle-root.rotation.y),Math.cos(angle-root.rotation.y));
      root.rotation.y+=delta*(1-Math.exp(-dt*5));
      root.position.x=T.MathUtils.lerp(a.x,b.x,mix);root.position.z=T.MathUtils.lerp(a.z,b.z,mix);
      state.speed=distanceXZ(a,b)/state.travelDuration*6*t*(1-t);
      if(t===1){state.at=state.next;state.next=-1;state.speed=0;newIdle(state);}
    }
    const {x,z}=root.position,y=ground(x,z);root.position.y=y+.06;
    state.shadow.position.set(x,y+.017,z);
    state.animator.update(dt,{moving:state.next>=0,speed:state.speed,idle:state.idle,idleElapsed:state.idleElapsed});
  }
  function update(dt,elapsed,aspect,focus,progress=0){
    portal.globe.rotation.y=elapsed*.053;
    for(const state of states)stepState(state,dt);
    camera.aspect=aspect;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(.325/Math.min(1,aspect)));
    // Zoom is centered in the lens, so focus never changes the aim direction.
    const desired=focus?.root?.visible&&targets[focus.slot]===focus?1+.08*T.MathUtils.clamp(progress,0,1):1;
    zoom+=(desired-zoom)*(1-Math.exp(-dt*9));camera.zoom=zoom;
    camera.updateProjectionMatrix();scene.updateMatrixWorld();
  }
  resetFocus();scene.updateMatrixWorld();
  // Keep the established route seed positions; the rarity roll has its own independent stream.
  for(let i=1;i<SECTORS.length;i++)wander();
  for(const [slot,sector] of SECTORS.entries())newRabbit(slot,sector,reserveOptions(sector));
  for(const state of states)extendReservedOptions(state);
  update(0,0,1,null,0);
  return {scene,camera,targets,update,resetFocus,setAim,pick,pickTransit,alignedTransit,setTransitDestination,beginSession,markCaught,applyGeneration,setWildlifeOrdinals,applyWildlifeOrdinals:setWildlifeOrdinals,getAnimalLabelTargets,isAnimalLabelOccluded,
    get starObservation(){return observation.starObservation;},setStarObservation:observation.setStarObservation,pickStarObservation:observation.pickStarObservation};
}

