import * as THREE from 'three';
import { createShootingClock } from './shooting-clock.js';
import { isPlatformPaused, platformGameplayNow, subscribePlatformPause } from './platform-pause.js';
import { MAX_SHOOTING_LEVEL, SHOOTING_RANKS_PER_WORLD } from './ranch-economy.js';

const NEAR_STATION = 1.48;
const FLIGHT_MS = 142;
const IMPACT_MS = 390;
const POP_MS = 840;
const SPARK_CAP = 18;
const TRACE_CAP = 9;
const VISUAL_FAMILIES = [
  {tone:0xffba70,trail:.034,scatter:.76,count:7,radius:.35}, // splinters
  {tone:0xd9fb95,trail:.033,scatter:.90,count:11,radius:.48}, // metallic flares
  {tone:0xa9d9ff,trail:.032,scatter:1.04,count:13,radius:.55}, // crystals
  {tone:0x9fe5ff,trail:.028,scatter:1.12,count:18,radius:.66}, // orbital sparks
];
const MOTIF_FAMILIES = Object.freeze({craft:0,refined:1,mystic:2,mystical:2,astral:3});
const number = value => value.toLocaleString('ru-RU');
function effectFamily(motif,level){
  return Object.hasOwn(MOTIF_FAMILIES,motif?.family) ? MOTIF_FAMILIES[motif.family]
    : Math.min(VISUAL_FAMILIES.length-1,Math.floor((level-1)*VISUAL_FAMILIES.length/MAX_SHOOTING_LEVEL));
}
function effectStage(motif,level){
  const stage=motif?.stage;
  return Number.isInteger(stage)&&stage>=1&&stage<=SHOOTING_RANKS_PER_WORLD
    ? stage : (level-1)%SHOOTING_RANKS_PER_WORLD+1;
}

function makeElement(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}

// Shared across all five stations. Nothing is allocated per hit, and even the
// last tier uses at most four simultaneous VFX draws; reduced motion uses one.
function makeEffects(scene){
  const root = new THREE.Group();
  root.name = 'training-effects';
  const cube = new THREE.BoxGeometry(1,1,1), sparkGeo = new THREE.OctahedronGeometry(1);
  const flashGeo = new THREE.SphereGeometry(1,10,7);
  const ringGeos = [4,6,36].map(sides=>new THREE.RingGeometry(.84,1,sides));
  const traceMat = new THREE.MeshBasicMaterial({transparent:true,opacity:.91,depthWrite:false,vertexColors:false});
  const tipMat = new THREE.MeshBasicMaterial({color:0xfff1bf,transparent:true,depthWrite:false});
  const flashMat = new THREE.MeshBasicMaterial({transparent:true,depthWrite:false});
  const ringMat = new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const echoMat = ringMat.clone();
  const sparkMat = new THREE.MeshBasicMaterial({transparent:true,depthWrite:false});
  const trace = new THREE.InstancedMesh(cube,traceMat,TRACE_CAP);
  const sparkBlock = new THREE.InstancedMesh(cube,sparkMat,SPARK_CAP);
  const sparkShard = new THREE.InstancedMesh(sparkGeo,sparkMat,SPARK_CAP);
  const tip = new THREE.Mesh(sparkGeo,tipMat);
  const flash = new THREE.Mesh(flashGeo,flashMat);
  const ring = new THREE.Mesh(ringGeos[2],ringMat),echo = new THREE.Mesh(ringGeos[2],echoMat);
  const objects=[trace,sparkBlock,sparkShard,tip,flash,ring,echo];
  for(const instance of [trace,sparkBlock,sparkShard])instance.frustumCulled=false;
  root.add(...objects);
  scene.add(root);
  const start = new THREE.Vector3(),end = new THREE.Vector3(),from = new THREE.Vector3(),to = new THREE.Vector3(),dir = new THREE.Vector3();
  const origin = new THREE.Vector3(),unitZ = new THREE.Vector3(0,0,1),unitY = new THREE.Vector3(0,1,0),temp = new THREE.Object3D();
  const right = new THREE.Vector3(),front = new THREE.Vector3(),flightUp = new THREE.Vector3(),flightSide = new THREE.Vector3();
  const tone = new THREE.Color(),glint = new THREE.Color(),bright = new THREE.Color(0xfff7df);
  let launched = null, impacted = null, count = 0, family = 0, stage = 1, angle = 0, quiet = false;
  let style = VISUAL_FAMILIES[0];

  function launch(time, muzzle, target, level, motif, facing, reduced){
    start.copy(muzzle);end.copy(target);launched=time;
    stage=effectStage(motif,level);
    family=effectFamily(motif,level);style=VISUAL_FAMILIES[family];
    angle=facing;quiet=reduced;
    tone.setHex(motif?.color??style.tone);
    glint.copy(tone).lerp(bright,.58);
    tipMat.color.copy(glint);
    right.set(Math.cos(angle),0,-Math.sin(angle));
    front.set(Math.sin(angle),0,Math.cos(angle));
    dir.subVectors(end,start).normalize();
    flightSide.crossVectors(dir,unitY).normalize();
    flightUp.crossVectors(flightSide,dir).normalize();
  }
  function flightPoint(point,t,amplitude,phase){
    point.lerpVectors(start,end,t);
    if(!amplitude)return;
    const wave=amplitude*Math.sin(Math.PI*t);
    point.addScaledVector(flightSide,wave*Math.cos(t*9+phase));
    point.addScaledVector(flightUp,wave*Math.sin(t*9+phase));
  }
  function frameFlight(time){
    if(launched===null)return false;
    const t=THREE.MathUtils.clamp((time-launched)/FLIGHT_MS,0,1);
    if(t>=1){launched=null;trace.visible=tip.visible=false;return true;}
    const width=quiet?.029:style.trail;
    let active=0;
    function segment(begin,finish,amplitude,phase,scale,color){
      if(finish-begin<.002)return;
      flightPoint(from,begin,amplitude,phase);
      flightPoint(to,finish,amplitude,phase);
      dir.subVectors(to,from);
      const length=dir.length();
      if(length<.002)return;
      temp.position.copy(from).lerp(to,.5);
      temp.quaternion.setFromUnitVectors(unitZ,dir.multiplyScalar(1/length));
      temp.scale.set(width*scale,width*scale,length+.012);
      temp.updateMatrix();trace.setMatrixAt(active,temp.matrix);trace.setColorAt(active++,color);
    }
    const tail=Math.max(0,t-(quiet?.32:.43+family*.04));
    segment(tail,t,0,0,quiet?.74:1.08,glint);
    if(!quiet&&family>0){
      const strands=family===1?1:2,steps=family===3?4:3;
      for(let index=0;index<strands;index++)for(let part=0;part<steps;part++){
        const a=THREE.MathUtils.lerp(tail,t,part/steps),b=THREE.MathUtils.lerp(tail,t,(part+1)/steps);
        const amplitude=family===1?.07:family===2?.11:.154;
        segment(a,b,amplitude,index*Math.PI, .58+part*.084,index?glint:tone);
      }
    }
    trace.count=active;trace.visible=active>0;
    if(active){trace.instanceMatrix.needsUpdate=true;trace.instanceColor.needsUpdate=true;}
    tip.visible=!quiet;
    if(tip.visible){
      tip.position.lerpVectors(start,end,t);
      tip.scale.set(width*(1.55+family*.22),width*(1.55+family*.22),width*(2.35+family*.27));
      tip.quaternion.setFromUnitVectors(unitZ,dir.subVectors(end,start).normalize());
      tip.rotateZ(t*(2+family*3));
    }
    return false;
  }
  function impact(time, point){
    origin.copy(point).addScaledVector(front,.12);
    impacted=time;
    flashMat.color.copy(glint);ringMat.color.copy(tone);echoMat.color.copy(glint);
    count=quiet?0:Math.min(SPARK_CAP,style.count);
    (family===0?sparkBlock:sparkShard).count=count;
    // A crisp polygon for mystical ranks; higher ranks get an interference echo.
    ring.geometry=ringGeos[family===2?(stage===1?0:1):2];
  }
  function frameImpact(time){
    const t=impacted===null?1:THREE.MathUtils.clamp((time-impacted)/IMPACT_MS,0,1);
    flash.visible=t<.51;
    if(flash.visible){
      flash.position.copy(origin);
      flash.scale.setScalar((quiet?.13:.173+family*.032)*(.68+t*1.17));
      flashMat.opacity=(quiet?.43:.87)*(1-t/.51);
    }
    ring.visible=!quiet&&family>0&&t<.87;
    if(ring.visible){
      ring.position.copy(origin).addScaledVector(front,t*.18);
      ring.rotation.set(0,angle+.1,(family===2?t*1.45:.32));
      ring.scale.setScalar(style.radius*(.42+.96*(1-(1-t)**3)));
      ringMat.opacity=(.54+family*.045)*(1-t/.87);
    }
    echo.visible=!quiet&&family===3&&t>.09&&t<.95;
    if(echo.visible){
      const q=(t-.09)/.86;
      echo.position.copy(origin).addScaledVector(front,q*.21);
      echo.rotation.set(-.35*q,angle-.34,.22);echo.scale.setScalar(style.radius*(.21+1.24*q));
      echoMat.opacity=.52*(1-q)*(1-q);
    }
    const sparks=family===0?sparkBlock:sparkShard;
    sparkBlock.visible=sparkShard.visible=false;
    sparks.visible=t<1&&count>0;
    if(!sparks.visible)return;
    for(let i=0;i<count;i++){
      const direction=i*2.399963+(family===3?t*1.08:0);
      const speed=(.58+(i%5)*.11)*style.scatter;
      const reach=speed*(1-(1-t)**2);
      const lift=family===0?.37*t-.64*t*t:.26*t-.16*t*t;
      temp.position.copy(origin).addScaledVector(right,Math.cos(direction)*reach)
        .addScaledVector(front,(.33+(i%4)*.06)*t);
      temp.position.y+=Math.sin(direction)*reach*(family===0?.58:.76)+lift;
      temp.rotation.set(direction+t*4,angle+direction*.32+t*4,t*5);
      const size=(.063+(i%3)*.016+family*.007)*(1-.66*t);
      if(family===0)temp.scale.set(size,size*.74,size*.67);
      else if(family===1)temp.scale.set(size*.65,size*2.20,size*.66);
      else if(family===2)temp.scale.set(size*.86,size*1.95,size*.72);
      else temp.scale.set(size*(i%2?.61:1.29),size*(i%2?1.85:.86),size*.69);
      temp.updateMatrix();sparks.setMatrixAt(i,temp.matrix);
      sparks.setColorAt(i,i%3===0?glint:tone);
    }
    sparks.instanceMatrix.needsUpdate=true;sparks.instanceColor.needsUpdate=true;
    sparkMat.opacity=1-t*t;
  }
  function clear(){
    launched=impacted=null;
    for(const object of objects)object.visible=false;
  }
  clear();
  return {launch,frameFlight,impact,frameImpact,clear,dispose(){
    root.removeFromParent();
    for(const instance of [trace,sparkBlock,sparkShard])instance.dispose();
    for(const resource of [cube,sparkGeo,flashGeo,...ringGeos,traceMat,tipMat,flashMat,ringMat,echoMat,sparkMat])resource.dispose();
  }};
}


export function createShootingRange({scene,renderer,stations=[]}){
  const camera = new THREE.PerspectiveCamera(49,1,.1,420);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fx = makeEffects(scene);
  const ui = makeElement('div','shooting-overlay');ui.hidden=true;ui.setAttribute('role','dialog');ui.setAttribute('aria-modal','true');
  const training = document.getElementById('shootingTrainingTemplate')?.content.firstElementChild?.cloneNode(true);
  const rolling=makeElement('section','shooting-roll');rolling.innerHTML=`<div class="shooting-roll-glow"></div><h2>БРОСОК УДАЧИ</h2><div class="shooting-dice"></div><div class="shooting-roll-result" aria-live="polite"><span class="shooting-equation"></span><strong></strong></div><div class="shooting-burst" aria-hidden="true"></div><button class="shooting-skip" type="button">Продолжить</button>`;
  if(training)ui.append(training);
  ui.append(rolling);document.body.append(ui);
  const q = selector => ui.querySelector(selector);
  const exit=q('.shooting-exit'),hit=q('.shooting-hit'),hitValue=q('.shooting-hit-value');
  const heading=q('[data-level]'),distanceValue=q('[data-distance]'),destination=q('[data-dest]'),complete=q('[data-dest-complete]');
  const destinationName=q('[data-dest-name]'),destinationProgress=q('[data-dest-progress]'),progress=q('progress.shooting-progress');
  const dice=q('.shooting-dice'),skip=q('.shooting-skip');
  const worldTarget=new THREE.Vector3(),muzzle=new THREE.Vector3(),labelScreen=new THREE.Vector3();
  const behind=new THREE.Vector3(),shoulder=new THREE.Vector3(),look=new THREE.Vector3();
  let session=null,mode=null,rollTimer=null,level=1,lastFocus=null,currentRoll=null,disposed=false;
  const timers=new Set();
  function suspendTimer(timer){if(timer&&timer.handle!==null){clearTimeout(timer.handle);timer.handle=null;}}
  function cancelTimer(timer){suspendTimer(timer);timers.delete(timer);}
  function armTimer(timer){
    if(isPlatformPaused()||timer.handle!==null)return;
    timer.handle=setTimeout(()=>{
      timer.handle=null;
      if(isPlatformPaused()||!timers.delete(timer))return;
      timer.callback();
    },Math.max(0,timer.deadline-platformGameplayNow()));
  }
  function later(callback,delay){
    const timer={callback,deadline:platformGameplayNow()+delay,handle:null};
    timers.add(timer);armTimer(timer);return timer;
  }
  function clearTimers(){for(const timer of timers)cancelTimer(timer);}
  function open(which){
    lastFocus=document.activeElement;mode=which;ui.hidden=false;ui.dataset.mode=which;
    if(training)training.hidden=which!=='train';
    rolling.hidden=which!=='roll';
    ui.setAttribute('aria-label',which==='train'?'Тренировка дальности':'Бросок удачи');
    document.documentElement.classList.toggle('shooting-in-training',which==='train');
  }
  function clearTraining(active){
    active.inFlight=false;active.lastLaunch=null;active.lastImpact=null;
    active.avatar.pose(0);active.station.resetHit?.();
    hit.classList.remove('pop');fx.clear();
  }
  function finish(cancelled=false){
    if(!mode)return;
    const finishedMode=mode,finishedSession=session,finishedRoll=currentRoll;
    // Invalidate before any callbacks: no timer or queued frame can credit a late hit.
    clearTimers();mode=null;session=null;currentRoll=null;ui.hidden=true;
    document.documentElement.classList.remove('shooting-in-training');
    if(finishedMode==='train'){
      clearTraining(finishedSession);
      finishedSession.avatar.finish();
    }
    if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;
    const callback=cancelled?finishedSession.onCancel:finishedSession.onFinish;
    if(finishedMode==='roll'){callback?.(finishedRoll);return;}
    callback?.({shots:finishedSession.shots,hits:finishedSession.hits});
  }
  function setLevel(value){
    const next=THREE.MathUtils.clamp(Math.trunc(value)||1,1,MAX_SHOOTING_LEVEL);
    if(next===level)return;
    level=next;
    if(mode==='train')refresh();
  }
  function refresh(){
    const {distance,next}=session;
    heading.textContent=`Ур. ${level}`;
    distanceValue.textContent=`${number(distance)} м`;
    destination.hidden=!next;
    if(complete)complete.hidden=Boolean(next);
    if(next){
      destinationName.textContent=`Следующая планета · ${next.label}`;
      destinationProgress.textContent=`${number(distance)} / ${number(next.distance)} м`;
      progress.max=next.distance;
      progress.value=Math.min(next.distance,distance);
    }
  }
  function nearest(position){
    if(!training||disposed)return null;
    let closest=null,best=NEAR_STATION*NEAR_STATION;
    for(const station of stations){
      const spot=station.playerPosition;
      if(!spot||Math.abs(spot.y-position.y)>.82)continue;
      const dx=spot.x-position.x,dz=spot.z-position.z,dist=dx*dx+dz*dz;
      if(dist<=best){closest=station;best=dist;}
    }
    return closest;
  }
  function frameCamera(active,now){
    const canvas=renderer.domElement;
    const height=canvas.clientHeight,aspect=Math.max(.18,canvas.clientWidth/Math.max(1,height));
    const still=reducedMotion.matches;
    if(still&&active.aspect===aspect&&active.height===height&&active.still)return;
    const narrow=1-THREE.MathUtils.smoothstep(aspect,.40,1.30);
    const short=THREE.MathUtils.clamp((720-height)/430,0,1)*(1-narrow);
    if(active.aspect!==aspect||active.height!==height){
      const extra=Math.max(0,.462-aspect);
      camera.aspect=aspect;
      camera.fov=THREE.MathUtils.lerp(49,69,narrow)+Math.min(18,extra*120)+short*8;
      camera.updateProjectionMatrix();active.aspect=aspect;active.height=height;
    }
    active.still=still;
    const time=Math.max(0,(now-active.openedAt)*.001);
    const sinceLaunch=active.lastLaunch===null?Infinity:Math.max(0,(now-active.lastLaunch)*.001);
    const kick=still||sinceLaunch>=.27?0:(1-sinceLaunch/.27)**2;
    const drift=still?0:Math.sin(time*1.35)*.044;
    behind.set(Math.sin(active.angle),0,Math.cos(active.angle));
    shoulder.set(Math.cos(active.angle),0,-Math.sin(active.angle));
    const spot=active.station.playerPosition;
    // Show a real shoulder silhouette on the right, with a separate sightline
    // to both of the target's eyes. Portrait and compact landscape use a wider lens.
    camera.position.copy(spot).addScaledVector(behind,THREE.MathUtils.lerp(4.86,5.25,narrow)+.047*kick)
      .addScaledVector(shoulder,THREE.MathUtils.lerp(-3.23,-3.16,narrow)-.034*kick+drift);
    camera.position.y+=THREE.MathUtils.lerp(2.42,2.7,narrow)+(still?0:Math.sin(time*1.14)*.027+.018*kick);
    look.copy(spot).addScaledVector(behind,-.96-.46*THREE.MathUtils.clamp((active.span-2.2)/1.16,0,1.32))
      .addScaledVector(shoulder,THREE.MathUtils.lerp(-.04,.10,narrow));
    look.y+=THREE.MathUtils.lerp(1.70,1.61,narrow);
    camera.lookAt(look);camera.updateMatrixWorld(true);
  }
  function placePop(active){
    (active.station.labelTarget??active.station.hitTarget).getWorldPosition(labelScreen);
    labelScreen.project(camera);
    const bounds=renderer.domElement.getBoundingClientRect();
    hit.style.left=`${bounds.left+(.5+.5*labelScreen.x)*bounds.width}px`;
    hit.style.top=`${bounds.top+(.5-.5*labelScreen.y)*bounds.height}px`;
  }
  function train({station,player,onShots,onFinish,onCancel,distance=0,next=null}={}){
    if(mode||disposed||!training||!stations.includes(station)||!station.playerPosition||!station.hitTarget)return false;
    station.hitTarget.getWorldPosition(worldTarget);
    const spot=station.playerPosition;
    const angle=Math.atan2(spot.x-worldTarget.x,spot.z-worldTarget.z);
    const avatar=player.beginTraining(spot,angle);
    (station.labelTarget??station.hitTarget).getWorldPosition(worldTarget);
    const span=Math.hypot(spot.x-worldTarget.x,spot.z-worldTarget.z);
    const now=platformGameplayNow();
    const clock=createShootingClock(document.hidden||isPlatformPaused()?null:now,{maxFrameGapMs:460});
    session={station,avatar,angle,span,openedAt:now,clock,onShots,onFinish,onCancel,distance,next,shots:0,hits:0,aspect:null,height:null,still:false,inFlight:false,lastLaunch:null,lastImpact:null};
    clearTraining(session);
    frameCamera(session,now);
    open('train');refresh();exit.focus({preventScroll:true});
    return true;
  }
  function confirmHit(active,now){
    if(mode!=='train'||session!==active||!active.inFlight)return;
    // End the flight first; re-entrant effects/cleanup cannot award this hit twice.
    active.inFlight=false;active.hits++;
    const result=active.onShots?.(1);
    if(mode!=='train'||session!==active)return;
    const motif=active.station.motif;
    const strength=.55+.11*effectFamily(motif,level)+.024*(effectStage(motif,level)-1);
    active.station.hit?.(reducedMotion.matches?0:strength);
    active.station.hitTarget.getWorldPosition(worldTarget);
    fx.impact(now,worldTarget);
    if(!result)return;
    const {distanceGain,distance,next}=result;
    if(active.distance!==distance||active.next?.id!==next?.id){
      active.distance=distance;active.next=next;refresh();
    }
    if(distanceGain>0){
      active.lastImpact=now;placePop(active);
      hitValue.textContent=`+${number(distanceGain)}`;
      hit.classList.remove('pop');void hit.offsetWidth;hit.classList.add('pop');
    }
  }
  function makeDie({type,value},index){
    const lift=makeElement('div','shooting-die-lift');lift.style.setProperty('--delay',`${index*65}ms`);lift.setAttribute('aria-label',`${type==='gold'?'Золотой':'Обычный'} кубик, ${value}`);
    const cube=makeElement('div',`shooting-die ${type==='gold'?'gold':''}`);
    const pipPositions=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
    const rotations=[[0,0],[0,0],[0,-90],[-90,0],[90,0],[0,90],[0,180]];
    const [rx,ry]=rotations[value]??[0,0];cube.style.setProperty('--end-x',`${rx+720}deg`);cube.style.setProperty('--end-y',`${ry+720+(index%2)*360}deg`);
    for(let i=1;i<=6;i++){
      const face=makeElement('div',`shooting-face face-${i}`);face.setAttribute('aria-hidden','true');
      for(let j=0;j<9;j++)face.append(makeElement('i',pipPositions[i].includes(j)?'pip active':'pip'));
      cube.append(face);
    }
    lift.append(cube);return lift;
  }
  function revealRoll(){
    if(mode!=='roll')return;
    rolling.dataset.revealed='true';const {product,dice:values}=currentRoll;
    q('.shooting-equation').textContent=values.map(entry=>entry.value).join(' × ');
    q('.shooting-roll-result strong').textContent=`×${number(product)}`;
    const tier=Math.min(5,Math.floor(Math.log(Math.max(1,product))/Math.log(3)));
    rolling.style.setProperty('--power',tier);rolling.dataset.power=tier;
    const burst=q('.shooting-burst');burst.replaceChildren();
    if(!reducedMotion.matches)for(let i=0;i<6+tier*8;i++){
      const particle=makeElement('i');const angle=i*2.399963;const radius=74+((i*37)%140)+tier*20;
      particle.style.setProperty('--px',`${Math.cos(angle)*radius}px`);particle.style.setProperty('--py',`${Math.sin(angle)*radius*.72}px`);particle.style.setProperty('--pr',`${i*97}deg`);particle.style.setProperty('--ph',`${36+(i%5)*19}`);particle.style.setProperty('--pd',`${(i%8)*36}ms`);burst.append(particle);
    }
    skip.textContent='Продолжить';skip.focus({preventScroll:true});
    later(()=>finish(),reducedMotion.matches?750:Math.min(1550,850+tier*132));
  }
  function roll({roll,onFinish,onCancel}){
    if(mode||disposed)return false;
    if(!roll?.dice?.length){onFinish?.(roll);return true;}
    session={onFinish,onCancel};currentRoll=roll;rolling.dataset.revealed='false';rolling.dataset.power='0';delete rolling.dataset.skip;q('.shooting-roll-result strong').textContent='';q('.shooting-equation').textContent='';q('.shooting-burst').replaceChildren();
    dice.replaceChildren(...roll.dice.map(makeDie));dice.style.setProperty('--columns',Math.min(4,roll.dice.length));
    skip.textContent='Пропустить';open('roll');skip.focus({preventScroll:true});
    rollTimer=later(revealRoll,reducedMotion.matches?120:1100+(roll.dice.length-1)*65);return true;
  }
  function onKey(event){
    if(isPlatformPaused())return;
    if(!mode)return;
    if(event.key==='Escape'&&mode==='roll'){
      event.preventDefault();event.stopPropagation();finish(true);return;
    }
    if(event.key==='Tab'){
      const button=mode==='roll'?skip:exit;
      event.preventDefault();button.focus({preventScroll:true});
    }
  }
  exit?.addEventListener('click',()=>{if(!isPlatformPaused())finish();});
  skip.addEventListener('click',()=>{
    if(isPlatformPaused())return;
    if(rolling.dataset.revealed==='true')finish();else{rolling.dataset.skip='true';cancelTimer(rollTimer);revealRoll();}
  });
  document.addEventListener('keydown',onKey,true);
  function onVisibility(){
    if(mode!=='train')return;
    const visible=!document.hidden&&!isPlatformPaused();
    session.clock.setVisible(visible,platformGameplayNow());
    if(!visible)clearTraining(session);
  }
  document.addEventListener('visibilitychange',onVisibility);
  const unsubscribePause=subscribePlatformPause(paused=>{
    for(const timer of timers)if(paused)suspendTimer(timer);else armTimer(timer);
    onVisibility();
  });
  function update(now){
    if(mode!=='train'||document.hidden||isPlatformPaused())return;
    const active=session;
    frameCamera(active,now);
    if(active.inFlight&&fx.frameFlight(now))confirmHit(active,now);
    if(mode!=='train'||session!==active)return;
    const due=active.clock.step(now);
    if(due&&!active.inFlight){
      active.shots++;active.inFlight=true;active.lastLaunch=now;
      active.avatar.muzzle(muzzle);
      active.station.hitTarget.getWorldPosition(worldTarget);
      fx.launch(now,muzzle,worldTarget,level,active.station.motif,active.angle,reducedMotion.matches);
      fx.frameFlight(now);
    }
    const age=active.lastLaunch===null?Infinity:Math.max(0,(now-active.lastLaunch)/1000);
    const kick=age>=.29?0:Math.pow(1-age/.29,2.1);
    active.avatar.pose((reducedMotion.matches?.46:1)*kick);
    fx.frameImpact(now);
    if(active.lastImpact!==null){
      if(now-active.lastImpact>=POP_MS){active.lastImpact=null;hit.classList.remove('pop');}
      else placePop(active);
    }
  }
  return {nearest,get view(){return mode==='train'?camera:null;},get active(){return mode!==null;},train,roll,update,setLevel,cancel:()=>finish(true),
    dispose(){
      if(disposed)return;
      finish(true);disposed=true;clearTimers();unsubscribePause();ui.remove();fx.dispose();
      document.removeEventListener('keydown',onKey,true);document.removeEventListener('visibilitychange',onVisibility);
    }
  };
}
