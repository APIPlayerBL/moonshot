import * as THREE from 'three';
import { attach, update as updateModifiers, dispose as disposeModifiers } from './pet-modifier-visuals.js';
import {createBrickBatch} from './brick-kit.js';
import {createBrickPlastic} from './brick-surface.js';
import {createLunarRabbitAnimation,LUNAR_RABBIT_IDLES} from './lunar-rabbit-animation.js';
import {ORB_MOLD_GLSL} from './brick-environment.js';
import {createBrickRabbit} from './brick-rabbit.js';
import { createMarsCreature, isMarsSpecies, MARS_FOX } from './mars-visuals.js';
import { createPlanetCreature, isPlanetCreature } from './planet-creatures.js';
import { PET_RARITY_META } from './ranch-economy.js';
import { createShootingStation, SHOOTING_GEOMETRY } from './shooting-model.js';
import { createTelescopeRig, TELESCOPE_MOUNT } from './telescope-rig.js';

export const RANCH_PENS = Object.freeze([-28, -14, 0, 14, 28].map((x, index) => Object.freeze({
  id: index + 1, x, front: -3, rear: -19.5, width: 14, gateHalfWidth: 1.8,
})));
export const RANCH_SHOOTING_STATIONS = Object.freeze(RANCH_PENS.map(pen => Object.freeze({
  id: pen.id, x: pen.x + 5, z: SHOOTING_GEOMETRY.spotZ, rotation: 0,
})));
const OWN_PEN = RANCH_PENS[2];

export function createWorld(scene) {
  const T=THREE, boxes=[], batches=new Map(), dummy=new T.Object3D();
  let seed=903;
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const pick=a=>a[Math.floor(rand()*a.length)], pi=Math.PI;
  const block=(x,z,w,d,height)=>boxes.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,height});
  const cube=new T.BoxGeometry();
  const lit=createBrickPlastic({roughness:.43,flatShading:true}), bright=new T.MeshBasicMaterial();
  const ranchBricks=createBrickBatch(scene,{name:'ranch-brick-assembly',castShadow:true,receiveShadow:true});
  const groundBricks=createBrickBatch(scene,{name:'ranch-molded-plates',castShadow:false,receiveShadow:true});
  const groundCollars=createBrickBatch(scene,{name:'ranch-relief-collars',castShadow:false,receiveShadow:true,roughness:.55});
  function part(geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,m=lit){
    if(!batches.has(geo)) batches.set(geo,new Map());
    const batch=batches.get(geo);
    if(!batch.has(m)) batch.set(m,[]);
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
    dummy.rotation.set(rx,ry,rz,'YXZ');dummy.updateMatrix();
    batch.get(m).push([dummy.matrix.clone(),new T.Color(c)]);
  }
  const b=(...args)=>part(cube,...args), glow=(c,x,y,z,w,h,d)=>b(c,x,y,z,w,h,d,0,0,0,bright);
  function paint(size,fn){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    fn(canvas.getContext('2d'),size);
    const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t;
  }
  const tile=(c,x,y,z,w,h,d)=>b(c,x,y,z,w,h,d);
  scene.fog=null;
  scene.add(new T.HemisphereLight(0xe4eff7,0x77919a,1.18));
  const sun=new T.DirectionalLight(0xffe3bd,2.19);
  sun.position.set(-23,52,-19);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-46,right:46,top:39,bottom:-39,near:1,far:125});
  sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.023;sun.shadow.bias=-.00015;
  scene.add(sun);
  const rim=new T.DirectionalLight(0x9fc8ff,.47);rim.position.set(13,9,24);scene.add(rim);
  const sky=new T.Group();scene.add(sky);
  // Camera-centred star shell and a separate world-space target.
  const dome=new T.Mesh(new T.SphereGeometry(356,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 v;
    float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float cloud(vec2 p){
      float a=0.,w=.52;
      for(int i=0;i<6;i++){a+=noise(p)*w;p=mat2(1.6,1.2,-1.2,1.6)*p+13.;w*=.52;}
      return a;
    }
    void main(){
      vec3 p=normalize(v);
      vec2 q=vec2(p.x+.42*p.z,p.y-.37*p.x);
      float a=cloud(q*4.2),b=cloud(q*8.+a*2.);
      float stripe=exp(-6.*abs(q.y-.043+.39*(a-.5)));
      vec3 col=vec3(.0013,.002,.021)+vec3(.004,.012,.08)*a;
      col+=mix(vec3(.027,.104,.34),vec3(.18,.034,.29),smoothstep(.26,.69,a))*stripe*b*b;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }));dome.renderOrder=-10;sky.add(dome);
  const starMap=paint(64,ctx=>{
    const g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#ffffff');g.addColorStop(.21,'#e1faff');g.addColorStop(.4,'#a4baff55');g.addColorStop(1,'#5392ff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    ctx.fillStyle='#d2e7fb73';ctx.fillRect(31,4,2,56);ctx.fillRect(4,31,56,2);
  });
  const seedBeforeSpace=seed;
  for(const [count,size] of [[14500,1.27],[1750,2.38],[285,5.6]]){
    const points=[],colors=[];
    for(let i=0;i<count;i++){
      const a=rand()*2*pi,y=rand()*2-1,r=Math.sqrt(1-y*y);
      points.push(304*r*Math.cos(a),304*y,304*r*Math.sin(a));
      const k=.48+rand()*.65;colors.push(k*(.61+rand()*.45),k*.86,k);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    sky.add(new T.Points(geo,new T.PointsMaterial({size,vertexColors:true,map:starMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false})));
  }
  const target=new T.Vector3(40,34,156),radius=22.5;
  const lunarMap=paint(1536,(ctx,s)=>{
    ctx.fillStyle='#d9dbec';ctx.fillRect(0,0,s,s);
    for(let i=0;i<620;i++){
      const x=rand()*s,y=rand()*s,r=12+rand()**3*109;
      for(let j=0;j<20;j++){
        const px=x+(rand()-.5)*r*1.7,py=y+(rand()-.5)*r;
        ctx.fillStyle=pick(['#55588746','#a0a9c933','#fffdec48','#67709334','#fefefc55']);
        ctx.beginPath();
        for(let l=0;l<8;l++)ctx.lineTo(px+Math.cos(l*pi/4)*r*rand(),py+Math.sin(l*pi/4)*r*.58*rand());
        ctx.fill();
      }
    }
    for(let i=0;i<2300;i++){
      const x=rand()*s,y=rand()*s,r=1.5+rand()**9*43;
      const grad=ctx.createRadialGradient(x,y,0,x,y,r);
      for(const [k,c] of [[0,'#7378928f'],[.56,'#82869c80'],[.7,'#5255728f'],[.78,'#fffffbc5'],[1,'#fffdfa00']])grad.addColorStop(k,c);
      ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    for(let i=0;i<125000;i++){
      ctx.fillStyle=i%2?'#ffffff36':'#41416724';ctx.fillRect(rand()*s,rand()*s,rand()*4,rand()*4);
    }
  });
  const moon=new T.Mesh(new T.SphereGeometry(radius,96,64),new T.ShaderMaterial({
    uniforms:{surface:{value:lunarMap}},
    vertexShader:`varying vec2 t;varying vec3 n;varying vec3 viewDir;
    void main(){t=uv;n=normal;viewDir=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D surface;varying vec2 t;varying vec3 n;varying vec3 viewDir;
    ${ORB_MOLD_GLSL}
    void main(){vec3 normalDir=normalize(n);
      float lambert=max(0.,dot(normalDir,normalize(vec3(.61,.55,-.83))));
      float edge=pow(1.-max(0.,dot(normalDir,normalize(viewDir))),3.);
      vec3 base=texture2D(surface,t).rgb;
      gl_FragColor=vec4(toyGlobeFinish(base*(vec3(.21,.24,.46)+lambert*1.26)+vec3(.49,.65,1.)*edge,normalDir),1.);
      #include <colorspace_fragment>
    }`
  }));
  moon.position.copy(target);scene.add(moon);
  const aura=paint(256,ctx=>{
    const g=ctx.createRadialGradient(128,128,0,128,128,128);
    for(const [k,c] of [[0,'#ffffff'],[.49,'#b7d3ff'],[.53,'#698effa0'],[.66,'#4868fc42'],[1,'#3858ff00']])g.addColorStop(k,c);
    ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  });
  const glowRing=new T.Sprite(new T.SpriteMaterial({map:aura,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  glowRing.position.copy(target);glowRing.scale.setScalar(radius*4);scene.add(glowRing);
  seed=seedBeforeSpace;
  const grass=[0x477f35,0x548c3c,0x668d3c,0x397d47],dirt=[0x89563c,0x956345,0x754936];
  const penSlots=[-7.5,-14.5].flatMap(z=>[-4.5,-1.5,1.5,4.5].map(x=>({x,z})));
  // A solid recessed tray is visible only in the joints. Every walking cap still
  // ends at y=0, including the entrance, pen and route to the telescope.
  tile(0x314d37,0,-.4935,-3.5,80,.633,41);
  const surfaceTint=new T.Color(),collarTint=new T.Color(),collarBase=new T.Color(0x334f3a);
  const greenBase=new T.Color(0x4b8040);
  function openStud(x,z,radius){
    // Leave the large flat tan inlays, gate threshold and telescope base clean.
    if(Math.abs(x)<1.77+radius&&Math.abs(z+3)<.24+radius)return false;
    if(Math.hypot(x,z-16)<1.42+radius)return false;
    return penSlots.every(slot=>Math.abs(x-slot.x)>1.25+radius||Math.abs(z-slot.z)>1.21+radius);
  }
  // One small mould pitch all the way to the walls, with a cropped final row
  // at the existing boundary. The near pieces have deeper lips, not bigger tiles.
  const pitch=1.25;
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<64;i++)for(let j=0;j<33;j++){
    const d=j===32?1:pitch;
    const x=-40+(i+.5)*pitch,z=-24+j*pitch+d/2,side=Math.abs(x);
    const shoulder=smooth(side,1.97,4.6)*(1-smooth(side,9.5,16))*smooth(z,-18,-10);
    const quiet=!openStud(x,z,.22);
    const mould=((i*3+j*5)&3);
    const noise=Math.imul(Math.imul(i+257,194869)^Math.imul(j+293,273149),0x85ebca6b);
    const kind=(noise^(noise>>>16))&3;
    const broad=.977+.039*Math.sin(x*.32+z*.21)+.026*Math.sin(z*.39-x*.21);
    const c=surfaceTint.setHex(grass[kind],T.SRGBColorSpace)
      .lerp(greenBase,.60-.15*shoulder).multiplyScalar(broad).getHex(T.SRGBColorSpace);
    const split=shoulder>.34&&!quiet;
    if(split){
      // A real darker plinth peeks out around the narrow chamfered crown.
      // All raised detail is in the existing joint depth, never above the walking surface.
      const rise=(.077+.013*mould)*(.79+.21*shoulder);
      const gap=(.044+.011*mould)*shoulder;
      const shade=collarTint.setHex(c,T.SRGBColorSpace).lerp(collarBase,.34)
        .multiplyScalar(.86-.06*shoulder).getHex(T.SRGBColorSpace);
      groundCollars.add('tile',shade,x,(-.34-rise)/2,z,pitch-.024,.34-rise,d-.024);
      groundBricks.add('tile',c,x,-(rise+.008)/2,z,pitch-.041-gap,rise+.008,d-.041-gap);
    }else{
      groundBricks.add('tile',c,x,-.17,z,pitch-.033,.34,d-.033);
    }
    // A few scaled low studs mark selected pieces; distance clears the detail
    // without replacing the tiny moulds with visibly larger geometry.
    const marks=(noise>>>12)&31, density=split?9:side<24&&z>-16?5:2;
    if(side<2.1||marks>=density)continue;
    const across=(noise&1024)?1:-1,lengthwise=(noise&2048)?1:-1;
    const px=x+across*.23,pz=z+lengthwise*(d===1?.15:.21);
    const radius=split?.084:.076;
    if(openStud(px,pz,radius)) groundBricks.add('microStud',c,px,.019,pz,2*radius,.041,2*radius);
  }
  function tree(x,y,z,s,color){
    ranchBricks.add('block',0x945122,x,y+1.6*s,z,.77*s,3.2*s,.77*s);
    for(const dir of [-1,1]){
      ranchBricks.add('slope',0xa6622b,x+dir*.52*s,y+2.42*s,z,.72*s,1.52*s,.65*s,0,dir*Math.PI/2);
      ranchBricks.add('plate',color,x+dir*1.17*s,y+3.46*s,z,2.07*s,1.04*s,2.17*s,0,dir*.14);
      ranchBricks.add('stud',color,x+dir*1.82*s,y+4.03*s,z+.27*s,.31*s,.14*s,.31*s);
    }
    ranchBricks.add('plate',color,x,y+4.17*s,z,2.75*s,1.33*s,2.65*s);
    ranchBricks.add('slope',color,x,y+4.98*s,z,1.47*s,.39*s,1.61*s,0,Math.PI);
    for(const side of [-1,1])ranchBricks.add('stud',color,x+side*.36*s,y+5.23*s,z-.34*s,.31*s,.16*s,.31*s);
  }
  const leaves=[0x70a932,0x389557,0xca6e9a,0x57974a,0x97ba56];
  function wall(x,z,w,d,top,palette=grass){
    const seam=top-1.6-Math.floor(rand()*5)*.8;
    const soil=pick(dirt),green=pick(palette);
    const count=Math.ceil(seam/1.30),height=seam/count;
    for(let i=0;i<count;i++){
      const spread=i%2?.985:1;
      ranchBricks.add('block',i%3===0?0xab6549:soil,x,(i+.5)*height,z,w*spread,height-.018,d*spread);
    }
    const turfHeight=top-seam;
    ranchBricks.add('block',green,x,seam+turfHeight*.47,z,w,turfHeight*.94,d);
    ranchBricks.add('plate',green,x,top-turfHeight*.03,z,w+.015,turfHeight*.06,d+.015);
    for(const sign of [-1,1])ranchBricks.add('stud',green,x+sign*w*.23,top+.087,z,d*.155,.17,d*.155);
    if(rand()<.29)tree(x,top,z,.74+rand()*.65,pick(leaves));
  }
  for(let i=-21;i<21;i++){
    const x=i*2+1;
    wall(x,-23,2,4,10+Math.floor(Math.abs(x)/9));
  }
  for(const dir of [-1,1]){
    for(let i=-10;i<9;i++)wall(dir*42,i*2+1,4,2,12+Math.floor(i/6));
  }
  function label(text,x,y,z,w,h,yaw,color){
    const map=paint(512,ctx=>{
      ctx.fillStyle=color;ctx.fillRect(0,0,512,512);
      ctx.scale(1,w/h);
      ctx.font='900 72px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=11;ctx.strokeStyle='#321e17';ctx.fillStyle='#fffef6';
      ctx.strokeText(text,256,256*h/w,466);ctx.fillText(text,256,256*h/w,466);
    });
    const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    sign.position.set(x,y,z);sign.rotation.y=yaw;scene.add(sign);
  }
  // Mark the own pen's open gate and eight ground-level spots without obstructing the path.
  for(const x of [-1.99,1.99]){
    tile(0xa3672b,x,1.55,-3,.58,.16,.58);
    tile(0xffcf73,x,1.67,-3,.40,.10,.40);
  }
  tile(0xd3a164,0,.02,-3,3.54,.04,.48);
  for(const {x,z} of penSlots){
    tile(0xac733d,x,.015,z,2.50,.03,2.42);
    tile(0xd6ac6c,x,.031,z,2.28,.018,2.20);
  }
  const fences=[[0xae68f3,0xe3bfff],[0x368cff,0x89deff],[0xe7ae54,0xffe6a3],[0x0dc368,0x85ffab],[0xef5294,0xffb3cd]];
  function fencePost(c,x,z,w,h){
    const base=.26,cap=.13;
    ranchBricks.add('block',c,x,base/2,z,w,base,w);
    ranchBricks.add('block',c,x,(h+base-cap)*.5,z,w*.94,h-base-cap,w*.94);
    ranchBricks.add('plate',c,x,h-cap*.5,z,w,cap,w);
    ranchBricks.add('stud',c,x,h+.037,z,w*.52,.067,w*.52);
  }
  function fenceRail(c,x,y,z,w,d){
    const length=Math.max(w,d),parts=Math.max(2,Math.round(length/2.6)),piece=length/parts;
    for(let i=0;i<parts;i++){
      const offset=(i+.5-parts*.5)*piece;
      ranchBricks.add('block',c,x+(w>d?offset:0),y,z+(d>w?offset:0),w>d?piece-.023:w,.34,d>w?piece-.023:d);
    }
  }
  for(const [i,layout] of RANCH_PENS.entries()){
    const {x,front,rear,width}=layout, depth=front-rear, centerZ=(front+rear)/2;
    const [post,rail]=fences[i];
    block(x,rear,width,.32,1.44);
    for(let k=-7;k<=7;k+=3.5)fencePost(post,x+k,rear,.4,1.5);
    for(const h of [.46,1.06])fenceRail(rail,x,h,rear,width,.22);
    for(const dir of [-1,1]){
      const e=x+dir*6.92;
      if(dir===1||i===0){
        block(e,centerZ,.35,depth,1.48);
        for(let z=rear+3;z<front;z+=3)fencePost(post,e,z,.39,1.5);
        fencePost(post,e,front,.39,1.5);
        for(const h of [.46,1.06])fenceRail(rail,e,h,centerZ,.22,depth);
      }
      block(x+dir*4.4,-3,5.2,.39,1.5);
      for(const h of [.46,1.06])fenceRail(rail,x+dir*4.4,h,-3,5.2,.22);
      for(const k of [1.99,4.7])fencePost(post,x+dir*k,-3,.41,1.52);
    }
    const sx=x-3.85;
    for(const k of [-1,1])tile(0x93542b,sx+k*1.55,1,-2.62,.31,2,.31);
    tile(0x854621,sx,1.23,-2.6,3.58,1.52,.25);
    tile(0xbb7634,sx,2,-2.6,3.87,.23,.48);
    label(i===2?'МОЙ ЗАГОН':'ЗАГОН '+(i+1),sx,1.23,-2.45,2.95,1.14,0,'#e89916');
    block(sx,-2.62,3.58,.36,2);
  }
  for(const dir of [-1,1]){
    const x=dir*26,c=dir===1?0xff3049:0x147eff;
    block(x,14.7,7,4,4.8);
    for(let row=0;row<5;row++){
      const count=row%2===0?4:5;
      for(let i=0;i<count;i++)ranchBricks.add('block',(row+i)%3===0?0xbd6d38:0xa95c32,x+(i+.5-count*.5)*7/count,(row+.5)*.76,16.6,7/count-.025,.734,.40);
    }
    for(let i=0;i<7;i++)ranchBricks.add('block',i%2===0?0xd99c4e:0xd08b4d,x+i-3,.72,13.2,.98,1.44,1.1);
    tile(0xffbc5b,x,1.53,13.2,7.3,.2,1.24);
    for(const k of [-1,1])tile(0x8c481e,x+k*3.28,2,13.2,.39,4,.39);
    for(let i=-4;i<=4;i++){
      const tint=i%2?0xffffff:c;
      ranchBricks.add('plate',tint,x+i*.85,4.48,14.46,.827,.25,5.12,-.26);
      ranchBricks.add('slope',tint,x+i*.85,3.68,12,.845,.54,.24,0,Math.PI);
      tile(pick(leaves),x+i*.62,1.92,13.24,.54,.59,.56);
    }
    label(dir===1?'ЛАВКА':'РЫНОК',x,5.62,14.4,4.4,1.31,pi,dir===1?'#fb3041':'#147eff');
  }

  function finishBatches(parent,privateMaterials=new Map()){
    const meshes=[];
    for(const [geo,materials] of batches)for(const [mat,items] of materials){
      if(parent!==scene&&!privateMaterials.has(mat))privateMaterials.set(mat,mat.clone());
      const mesh=new T.InstancedMesh(geo,privateMaterials.get(mat)??mat,items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      mesh.castShadow=mat!==bright;mesh.receiveShadow=mat!==bright;parent.add(mesh);
      meshes.push(mesh);
    }
    batches.clear();
    return meshes;
  }
  finishBatches(scene);ranchBricks.finish();groundCollars.finish();groundBricks.finish();
  const shootingStations=Object.freeze(RANCH_SHOOTING_STATIONS.map(layout=>{
    const station=createShootingStation(scene,layout);
    const {targetZ,colliderWidth,colliderDepth,colliderHeight}=SHOOTING_GEOMETRY;
    // The foundation is solid; its separate player's mat stays clear on all sides.
    // Axis-aligned ranch colliders share the stations' north-facing orientation.
    block(layout.x,layout.z+targetZ,colliderWidth,colliderDepth,colliderHeight);
    return station;
  }));
  function setShootingLevel(level){for(const station of shootingStations)station.setLevel(level);}
  const ornamentMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const telescope=createTelescopeRig(scene,{target});
  block(TELESCOPE_MOUNT.x,TELESCOPE_MOUNT.z,2.4,2.4,4);
  const setTelescopeLevel=telescope.setLevel, setTelescopeAim=telescope.setAim;
  const pets=[];
  function bunny(x,z,scale,angle,rarity,parent=scene){
    const pet=createBrickRabbit(rarity);
    pet.position.set(x,0,z);pet.rotation.y=angle;pet.scale.setScalar(scale);parent.add(pet);
    const body=pet.getObjectByName('brick-rabbit-body');
    pet.traverse(part=>{if(part.isMesh)part.castShadow=part===body;});
    return pet;
  }
  function addRanchRabbit(x,z,scale,angle,rarity){
    const pet=bunny(x,z,scale,angle,rarity);
    const {update:animate}=createLunarRabbitAnimation(pet,`ranch:${x}:${z}`);
    pets.push({pet,angle,animate});
  }
  for(const [i,{x}] of RANCH_PENS.filter(pen=>pen!==OWN_PEN).entries()){
    const style=['legendary','rare','common','epic'][i];
    addRanchRabbit(x-2.7,-9.6,1.85,.44,style);addRanchRabbit(x+2.6,-6.7,1.24,-.48,style);
    addRanchRabbit(x+.9,-15.2,2.36,.24,'common');
  }
  const penGroup=new T.Group();
  penGroup.name='own-pen-rabbits';scene.add(penGroup);
  const placed=new Map();
  let labelTargets=Object.freeze([]);
  const pen={
    capacity:penSlots.length,
    getAnimalLabelTargets(){return labelTargets;},
    contains(position){
      return Math.abs(position.x-OWN_PEN.x)<=OWN_PEN.width/2-.7&&position.z>=OWN_PEN.rear+.55&&position.z<=OWN_PEN.front-.55;
    },
    setRabbits(rabbits){
      const wanted=new Map(),used=new Set();
      for(const entry of rabbits){
        if(!entry||entry.id==null||wanted.has(entry.id)||!Object.hasOwn(PET_RARITY_META,entry.rarity))continue;
        const species=entry.species??'rabbit';
        if(species!=='rabbit'&&!isMarsSpecies(species)&&!isPlanetCreature(species))continue;
        wanted.set(entry.id,{id:entry.id,rarity:entry.rarity,species,requested:entry.slot,slot:null,ownedPet:entry});
        if(wanted.size===penSlots.length)break;
      }
      function assign(entry,slot){
        if(Number.isInteger(slot)&&slot>=0&&slot<penSlots.length&&!used.has(slot)){
          entry.slot=slot;used.add(slot);
        }
      }
      for(const entry of wanted.values())assign(entry,entry.requested);
      for(const entry of wanted.values())if(entry.slot===null)assign(entry,placed.get(entry.id)?.slot);
      for(const entry of wanted.values())if(entry.slot===null)assign(entry,penSlots.findIndex((_,i)=>!used.has(i)));
      for(const [id,record] of placed){
        const next=wanted.get(id);
        if(next?.rarity===record.rarity&&next.species===record.species && (next.ownedPet.modifiers??[]).join()===record.modifierKey)continue;
        disposeModifiers(record.pet);
        penGroup.remove(record.pet);
        if(record.pet.isInstancedMesh)record.pet.dispose();
        placed.delete(id);
      }
      for(const {id,rarity,species,slot,ownedPet} of wanted.values()){
        const {x,z}=penSlots[slot],angle=slot%2===0?.34:-.34;
        let record=placed.get(id);
        if(!record){
          let pet,animate=null,scale=1.48;
          if(species==='rabbit'){
            pet=bunny(x,z,scale,angle,rarity,penGroup);
            animate=createLunarRabbitAnimation(pet,id).update;
          }else{
            const mars=isMarsSpecies(species);
            const creature=mars?createMarsCreature(species,id):createPlanetCreature(species,id);
            pet=creature.root;animate=creature.update;
            scale=mars?(species===MARS_FOX?1.18:1.28):pet.userData.penScale;
            pet.position.set(x,0,z);pet.rotation.y=angle;pet.scale.setScalar(scale);penGroup.add(pet);
            // One shadow caster per species keeps the eight-slot pen grounded without limb passes.
            pet.getObjectByName(mars?'mars-creature-torso':'planet-creature-body').castShadow=true;
          }
          pet.name='pen-'+species;Object.assign(pet.userData,{id,rarity,species,slot});
          attach(pet, ownedPet.modifiers??[]);
          record={pet,rarity,species,slot,angle,scale,animate,modifierKey:(ownedPet.modifiers??[]).join()};
          placed.set(id,record);
        }else if(record.slot!==slot){
          record.pet.position.x=x;record.pet.position.z=z;record.pet.userData.slot=slot;
          record.slot=slot;record.angle=angle;
        }
        if(record.label?.pet!==ownedPet||record.label.slot!==slot){
          const root=record.pet,mars=isMarsSpecies(species);
          const head=root.getObjectByName(species==='rabbit'?'lunar-rabbit-head':mars?'mars-creature-head':'planet-creature-head')??null;
          const body=root.getObjectByName(species==='rabbit'?'lunar-rabbit-torso':mars?'mars-creature-torso':'planet-creature-body')??null;
          record.label=Object.freeze({key:id,id,root,rarity,species,slot,pet:ownedPet,head,body});
        }
      }
      const nextLabels=Array.from(placed.values(),record=>record.label);
      if(nextLabels.length!==labelTargets.length||nextLabels.some((entry,i)=>entry!==labelTargets[i])){
        labelTargets=Object.freeze(nextLabels);
      }
    }
  };
  function animateRabbit({pet,angle,animate},age,dt){
    const period=7.8,idle=LUNAR_RABBIT_IDLES[Math.floor(age/period)%LUNAR_RABBIT_IDLES.length];
    pet.rotation.y=angle+.10*Math.sin(age*.5);
    animate(dt,{idle,idleElapsed:age%period});
  }
  return {boxes,pen,shootingStations,setShootingLevel,setTelescopeAim,setTelescopeLevel,update(elapsed,dt,camera){
    for(const station of shootingStations)station.update(dt,elapsed,ornamentMotion?.matches??false);
    pets.forEach((record,i)=>animateRabbit(record,elapsed+i*2.1,dt));
    for(const record of placed.values()){
      updateModifiers(record.pet,elapsed);
      const phase=elapsed*2.7+record.slot*2.1;
      if(record.species==='rabbit')animateRabbit(record,elapsed+record.slot*1.9,dt);
      else if(record.animate){
        const age=elapsed+record.slot*1.9,fox=record.species===MARS_FOX,period=fox?7:8;
        const alternate=Math.floor(age/period)%2;
        const idle=isMarsSpecies(record.species)
          ?(fox?(alternate?'listen':'sniff'):(alternate?'emerge':'breathe'))
          :(alternate?'look':'rest');
        record.pet.rotation.y=record.angle+.14*Math.sin(phase*.30);
        record.animate(dt,{idle,idleElapsed:age%period});
      }
    }
    sky.position.copy(camera.position);

  }};
}






