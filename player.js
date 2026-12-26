import * as THREE from 'three';
import { isPlatformPaused, subscribePlatformPause } from './platform-pause.js';
import { attach, update as updateModifiers, dispose as disposeModifiers, giantScale } from './pet-modifier-visuals.js';
import { createBrickRabbit } from './brick-rabbit.js';
import { createBrickAvatar } from './brick-avatar.js';
import { createMarsCreature, isMarsSpecies, MARS_FOX } from './mars-visuals.js';
import { createPlanetCreature, isPlanetCreature } from './planet-creatures.js';
import { PLAYER_MOVE_SPEED } from './motion-config.js';
import {createToyStride,sampleToyStep,poseAlpha,TOY_TAU} from './brick-motion.js';

export function createPlayer(scene, camera, canvas, boxes) {
  const telescope=scene.getObjectByName('telescope');
  const telescopeMaterials=[...new Set(telescope?.children.map(mesh=>mesh.material))];
  const root = new THREE.Group();
  scene.add(root);
  const {model,torso,head,arms,legs,wrists}=createBrickAvatar({accent:0xf39025});
  const gait=createToyStride(),legStep=[{},{}],legHome=legs.map(leg=>leg.position.clone());
  const torsoHome=torso.position.clone(),hipRot=[0,0],footHeight=[0,0];
  root.add(model);

  let carriedRabbit=null, carriedScale=1, visualTime=0;
  const cradle=new THREE.Group();
  cradle.position.set(0,.18,-.71);
  torso.add(cradle);
  cradle.rotation.y=Math.PI;
  cradle.scale.setScalar(.78);
  function carry(rarity,species='rabbit',modifiers=[]){
    carriedScale=giantScale(modifiers);
    if(carriedRabbit){
      disposeModifiers(carriedRabbit);
      cradle.remove(carriedRabbit);
      carriedRabbit=null;
    }
    if(!rarity){
      return;
    }
    if(isMarsSpecies(species)){
      carriedRabbit=createMarsCreature(species).root;
      const fox=species===MARS_FOX;
      carriedRabbit.scale.setScalar(fox?.78:.75);
      carriedRabbit.position.set(0,fox?-.04:-.015,fox?.275:.105);
    }else if(isPlanetCreature(species)){
      carriedRabbit=createPlanetCreature(species).root;
      carriedRabbit.scale.setScalar(carriedRabbit.userData.carryScale);
      carriedRabbit.position.set(...carriedRabbit.userData.carryOffset);
    }else carriedRabbit=createBrickRabbit(rarity);
    attach(carriedRabbit, modifiers);
    cradle.add(carriedRabbit);
  }
  let enabled=true;
  let telescopeOpacity=1;
  let portrait=null;
  function setTelescopeOpacity(opacity){
    if(Math.abs(telescopeOpacity-opacity)<.005&&opacity!==1)return;
    if(telescopeOpacity===opacity)return;
    telescopeOpacity=opacity;
    for(const material of telescopeMaterials){
      const fading=opacity<1;
      if(material.transparent!==fading){material.transparent=fading;material.needsUpdate=true;}
      material.opacity=opacity;material.depthWrite=!fading;
    }
  }
  const keys=new Set();
  const touch=new Map();
  const movement=new THREE.Vector2();
  const pointer=new THREE.Vector2();
  const target=new THREE.Vector3();
  const desired=new THREE.Vector3();
  const direction=new THREE.Vector3();
  const cameraRay=new THREE.Ray();
  const hit=new THREE.Vector3();
  const box3=new THREE.Box3();
  const shoulderDirection=new THREE.Vector3(),sweepDirection=new THREE.Vector3();
  const candidatePosition=new THREE.Vector3(),lastCameraAnchor=new THREE.Vector3();
  const cameraLook=new THREE.Vector3(),modelCenter=new THREE.Vector3();
  let defensiveRange=Infinity,sweepPending=false,hasCameraAnchor=false;
  const radius=.39;
  let yaw=0,pitch=.145,distance=11.2,actualDistance=11.2;
  let facing=0,vy=0,jump=false,grounded=true,mouseId=null,mouseButton=-1,mouseX=0,mouseY=0;
  let stickId=null,pinch=0;
  const mobile=document.createElement('div');
  mobile.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:5;display:none;touch-action:none';
  const base=document.createElement('div');
  base.className='touch-joystick';
  base.style.cssText='position:absolute;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(18px + env(safe-area-inset-bottom,0px));width:96px;height:96px;border-radius:50%;border:2px solid #fff9;background:#15284580;touch-action:none;pointer-events:auto;';
  const knob=document.createElement('div');
  knob.className='touch-knob';
  knob.style.cssText='position:absolute;left:50%;top:50%;width:40px;height:40px;transform:translate(-50%,-50%);border-radius:50%;background:#dfebffbb;border:2px solid #ffffffe0;pointer-events:none;';
  base.append(knob);
  const btn=document.createElement('button');
  btn.className='touch-jump';
  btn.textContent='↑';
  btn.setAttribute('aria-label','Прыжок');
  btn.style.cssText='position:absolute;right:calc(20px + env(safe-area-inset-right,0px));bottom:calc(20px + env(safe-area-inset-bottom,0px));width:64px;height:64px;border-radius:50%;border:2px solid #fff9;background:#244486ad;color:#fff;font:bold 29px system-ui;pointer-events:auto;touch-action:none;';
  mobile.append(base,btn);
  const parent=canvas.parentElement;
  if(getComputedStyle(parent).position==='static')parent.style.position='relative';
  parent.append(mobile);
  let inputMode=matchMedia('(pointer:coarse)').matches?'phone':'pc';
  const phoneActive=()=>enabled&&!isPlatformPaused()&&inputMode==='phone';
  const desktopActive=()=>enabled&&!isPlatformPaused()&&inputMode==='pc';
  const directPointer=event=>event.pointerType==='touch'||event.pointerType==='pen';
  function mobileVisibility(){mobile.style.display=phoneActive()?'block':'none';}
  mobileVisibility();
  function capture(element,id){try{element.setPointerCapture?.(id);}catch{/* input can end before capture */}}
  function uncapture(element,id){try{if(element.hasPointerCapture?.(id))element.releasePointerCapture(id);}catch{/* already lost */}}
  function stick(e){
    const r=base.getBoundingClientRect();
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    movement.set(x,y).divideScalar(35);
    if(movement.length()>1)movement.normalize();
    knob.style.transform='translate(calc(-50% + '+(movement.x*29)+'px),calc(-50% + '+(movement.y*29)+'px))';
  }
  base.addEventListener('pointerdown',e=>{
    if(!phoneActive()||!directPointer(e)||stickId!==null)return;
    e.preventDefault();e.stopPropagation();stickId=e.pointerId;capture(base,stickId);stick(e);
  });
  base.addEventListener('pointermove',e=>{if(phoneActive()&&e.pointerId===stickId)stick(e);});
  function endStick(e){if(e.pointerId!==stickId)return;stickId=null;movement.set(0,0);knob.style.transform='translate(-50%,-50%)';}
  base.addEventListener('pointerup',endStick);base.addEventListener('pointercancel',endStick);base.addEventListener('lostpointercapture',endStick);
  btn.addEventListener('pointerdown',e=>{if(!phoneActive()||!directPointer(e))return;e.preventDefault();e.stopPropagation();jump=true;});
  function orbit(dx,dy,desktop){
    if((!dx&&!dy)||!Number.isFinite(dx)||!Number.isFinite(dy))return;

    yaw-=dx*(desktop?.005:.006);
    // The desktop orbit can lower to the horizon without sending the camera below terrain.
    const minPitch=desktop?groundSafePitch()-zoomPitchOffset():Math.min(.10,pitch);
    pitch=THREE.MathUtils.clamp(pitch+dy*.004,minPitch,1.20);
  }
  function pinchGap(){const [a,b]=touch.values();return a.distanceTo(b);}
  function stopMouse(){
    const id=mouseId;
    mouseId=null;mouseButton=-1;
    if(id!==null)uncapture(canvas,id);
  }
  canvas.addEventListener('contextmenu',e=>{if(desktopActive())e.preventDefault();});
  canvas.addEventListener('pointerdown',e=>{
    if(phoneActive()&&directPointer(e)){
      if(touch.size>=2||touch.has(e.pointerId))return;
      touch.set(e.pointerId,new THREE.Vector2(e.clientX,e.clientY));
      capture(canvas,e.pointerId);pinch=touch.size===2?pinchGap():0;
    }else if(desktopActive()&&e.pointerType==='mouse'&&(e.button===0||e.button===2)&&mouseId===null){
      mouseId=e.pointerId;mouseButton=e.button;mouseX=e.clientX;mouseY=e.clientY;
      capture(canvas,e.pointerId);canvas.focus?.({preventScroll:true});e.preventDefault();
    }
  });
  canvas.addEventListener('pointermove',e=>{
    if(desktopActive()&&mouseId!==null&&e.pointerId===mouseId){
      const buttonMask=mouseButton===0?1:2;
      if(!(e.buttons&buttonMask)){stopMouse();return;}
      orbit(e.clientX-mouseX,e.clientY-mouseY,true);mouseX=e.clientX;mouseY=e.clientY;
      return;
    }
    if(!phoneActive())return;
    const p=touch.get(e.pointerId);
    if(!p)return;
    pointer.set(e.clientX,e.clientY);
    if(touch.size===1){orbit(pointer.x-p.x,pointer.y-p.y,false);pinch=0;}
    p.copy(pointer);
    if(touch.size===2){
      const gap=pinchGap();
      if(pinch>0&&gap!==pinch){
        distance=THREE.MathUtils.clamp(distance*pinch/Math.max(1,gap),3.1,27);
      }
      pinch=gap;
    }
  });
  function release(e){if(touch.delete(e.pointerId))pinch=0;if(e.pointerId===mouseId)stopMouse();}
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
  window.addEventListener('mouseup',e=>{if(mouseId!==null&&e.button===mouseButton)stopMouse();});
  window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
  canvas.addEventListener('wheel',e=>{
    if(!desktopActive()||e.ctrlKey||!Number.isFinite(e.deltaY)||e.deltaY===0)return;
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?(canvas.clientHeight||720):1;
    distance=THREE.MathUtils.clamp(distance*Math.exp(e.deltaY*unit*.0012),3.1,27);
    pitch=Math.max(pitch,groundSafePitch()-zoomPitchOffset());
  },{passive:false});
  const controls=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'];
  window.addEventListener('keydown',e=>{
    if(!desktopActive()||!controls.includes(e.code)||e.target?.closest?.('input,textarea,select,button,summary,[contenteditable]'))return;
    e.preventDefault();keys.add(e.code);if(e.code==='Space'&&!e.repeat)jump=true;
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  function clearInput(){
    keys.clear();movement.set(0,0);jump=false;pinch=0;
    const touches=[...touch.keys()],oldStick=stickId;
    touch.clear();stickId=null;stopMouse();
    for(const id of touches)uncapture(canvas,id);
    if(oldStick!==null)uncapture(base,oldStick);
    knob.style.transform='translate(-50%,-50%)';
  }
  function setInputMode(mode){
    if((mode!=='pc'&&mode!=='phone')||mode===inputMode)return;
    clearInput();inputMode=mode;mobileVisibility();
  }
  function setEnabled(value){
    const next=Boolean(value);
    if(enabled!==next)clearInput();
    if(!next){sweepPending=false;defensiveRange=Infinity;}
    enabled=next;
    mobileVisibility();
  }
  subscribePlatformPause(paused=>{if(paused)clearInput();mobileVisibility();});
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
  function collides(x,z,y){
    return boxes.some(b=> y<b.height-.025&&x+radius>b.minX&&x-radius<b.maxX&&z+radius>b.minZ&&z-radius<b.maxZ);
  }
  function floorAt(x,z,prevY){
    let h=0;
    for(const b of boxes){
      if(prevY>=b.height-.04&&x+radius>b.minX&&x-radius<b.maxX&&z+radius>b.minZ&&z-radius<b.maxZ)h=Math.max(h,b.height);
    }
    return h;
  }
  function cameraPadding(){
    const near=camera.near,halfY=near*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)/camera.zoom;
    // The corner of the near plane plus tolerance for visible posts larger than gameplay boxes.
    return Math.max(.18,Math.hypot(near,halfY,halfY*camera.aspect)+.065);
  }
  function setCameraBox(b,pad){
    box3.min.set(b.minX-pad,-pad,b.minZ-pad);
    box3.max.set(b.maxX+pad,b.height+pad,b.maxZ+pad);
  }
  function insideCameraBox(position,pad){
    return boxes.some(b=>(setCameraBox(b,pad),box3.containsPoint(position)));
  }
  function traceCameraArm(origin,heading,range,pad){
    if(range<=0)return 0;
    cameraRay.set(origin,heading);
    let safe=range;
    for(const b of boxes){
      setCameraBox(b,pad);
      if(box3.containsPoint(origin))return 0;
      if(cameraRay.intersectBox(box3,hit)){
        const first=origin.distanceTo(hit);
        if(first<=range)safe=Math.min(safe,Math.max(0,first-.012));
      }
    }
    return safe;
  }
  function cameraClearance(origin,angle,elevation,range,pad){
    const c=Math.cos(elevation);
    direction.set(Math.sin(angle)*c,Math.sin(elevation),Math.cos(angle)*c).normalize();
    if(direction.y<0)range=Math.min(range,Math.max(0,(origin.y-.34)/(-direction.y)));
    return traceCameraArm(origin,direction,range,pad);
  }
  function clearCameraSegment(from,to,pad){
    sweepDirection.subVectors(to,from);
    const length=sweepDirection.length();
    return length<1e-6||traceCameraArm(from,sweepDirection.multiplyScalar(1/length),length,pad)>=length-1e-7;
  }
  function orbitYaw(){
    const range=Math.hypot(root.position.x,root.position.z-16);
    const approach=1-THREE.MathUtils.smoothstep(range,2.5,6.5);
    return yaw+.50*approach*Math.max(0,Math.cos(yaw-Math.PI))**4;
  }
  function zoomPitchOffset(){return Math.max(0,distance-11.2)*.035;}
  function groundSafePitch(){
    return Math.asin(THREE.MathUtils.clamp((.34-(root.position.y+1.6))/distance,-1,0));
  }
  function orbitPitch(){return THREE.MathUtils.clamp(pitch+zoomPitchOffset(),groundSafePitch(),1.30);}
  function orbitShoulder(){return Math.min(1.42,distance*.13);}
  function viewClearance(angle,elevation,range,shoulder,pad){
    target.set(root.position.x,root.position.y+1.6,root.position.z);
    // Keep an unobstructed pivot even in the small margin outside the movement collider.
    for(const b of boxes){
      setCameraBox(b,pad);
      if(box3.containsPoint(target))target.y=box3.max.y+.014;
    }
    shoulderDirection.set(Math.cos(angle),0,-Math.sin(angle));
    const offset=traceCameraArm(target,shoulderDirection,shoulder,pad);
    target.addScaledVector(shoulderDirection,offset);
    return cameraClearance(target,angle,elevation,range,pad);
  }

  // Neutral, real solid bounds only: the tracked cradle keeps the same actor
  // (and existing carry offsets), with its underside resting on the open glove.
  const catchLocal=new THREE.Matrix4(),catchMatrix=new THREE.Matrix4();
  const catchPart=new THREE.Box3();
  const palmLocal=new THREE.Vector3(0,-.116,-.153);
  const palmTorso=new THREE.Vector3(),palmOffset=new THREE.Vector3(),catchFrame=new THREE.Vector3();
  const flatWrist=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI*.5);
  function catchPresentation(){
    if(!carriedRabbit||!wrists?.[0])return null;
    const actor=carriedRabbit,bounds=new THREE.Box3();
    actor.updateWorldMatrix(true,true);
    catchLocal.copy(actor.matrixWorld).invert();
    actor.traverse(part=>{
      if(!part.isMesh||part.isInstancedMesh||!part.visible||!part.geometry)return;
      if(!part.geometry.boundingBox)part.geometry.computeBoundingBox();
      catchMatrix.multiplyMatrices(catchLocal,part.matrixWorld);
      catchPart.copy(part.geometry.boundingBox).applyMatrix4(catchMatrix);
      bounds.union(catchPart);
    });
    if(bounds.isEmpty())return null;
    const center=bounds.getCenter(new THREE.Vector3());
    // Tail/wing length affects framing, not the physical point supported.
    const marks=actor.userData.revealPoints;
    const z=Array.isArray(marks?.[1])&&Number.isFinite(marks[1][2])?marks[1][2]:0;
    const contact=new THREE.Vector3(0,bounds.min.y,z);
    return {scene,camera,actor,palm:wrists[0],support:new THREE.Vector3(),bounds,center,contact,ready:false};
  }
  function framePalm(presentation,seat){
    const arm=arms[0],wrist=presentation.palm;
    // The existing wrist goes palm-up under the pet. Its -Z flat surface
    // faces up in torso space; -Y (the fingers) still points forward.
    wrist.quaternion.copy(arm.quaternion).invert().multiply(flatWrist);
    palmTorso.copy(palmLocal).applyQuaternion(flatWrist)
      .add(palmOffset.copy(wrist.position).applyQuaternion(arm.quaternion)).add(arm.position);
    // Convert the held model's actual neutral bottom to the cradle's local pivot.
    const actor=presentation.actor;
    palmOffset.copy(presentation.contact).multiply(actor.scale).applyQuaternion(actor.quaternion)
      .add(actor.position).multiply(cradle.scale).applyQuaternion(cradle.quaternion);
    cradle.position.lerp(palmTorso.sub(palmOffset),seat);
  }
  function frameCatchLens(presentation,seat,mix){
    const {actor,palm,center,bounds,support}=presentation;
    presentation.ready=false;
    if(actor!==carriedRabbit||seat<=0)return;
    palm.localToWorld(support.copy(palmLocal));
    actor.localToWorld(catchFrame.copy(center));
    const strength=THREE.MathUtils.smoothstep(seat,.24,.98)*THREE.MathUtils.smoothstep(mix,.32,.88);
    cameraLook.lerp(catchFrame,strength);
    camera.lookAt(cameraLook);
    camera.updateMatrixWorld(true);
    // Project the whole rigid specimen into the current viewport, including
    // oversized coats/wings; never move the collision-checked camera position.
    let extentX=0,extentY=0,insideDepth=true;
    for(let i=0;i<8;i++){
      palmOffset.set(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z);
      actor.localToWorld(palmOffset).project(camera);
      extentX=Math.max(extentX,Math.abs(palmOffset.x));
      extentY=Math.max(extentY,Math.abs(palmOffset.y));insideDepth&&=palmOffset.z>-1&&palmOffset.z<1;
    }
    const fit=Math.min(1,.79/Math.max(extentX,.01),.72/Math.max(extentY,.01));
    let frameScale=1;
    if(fit<1&&strength>0){
      frameScale=1+(Math.max(.57,fit)-1)*strength;
      camera.zoom*=frameScale;
      camera.updateProjectionMatrix();
    }
    catchFrame.project(camera);
    palmOffset.copy(support).project(camera);
    const inLens=p=>p.z>-1&&p.z<1&&Math.abs(p.x)<.80&&Math.abs(p.y)<.82;
    presentation.ready=seat>=.99999&&mix>=.97&&insideDepth&&Math.max(extentX,extentY)*frameScale<.96&&
      model.visible&&inLens(catchFrame)&&inLens(palmOffset)&&
      clearCameraSegment(camera.position,support,.015);
  }
  let halo;
  function showCatch(colors,{reducedMotion=false}={}){
    if(colors.length && !halo){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=128;
      const ctx=canvas.getContext('2d');
      const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
      gradient.addColorStop(0,'white');
      gradient.addColorStop(.4,'rgba(255,255,255,.55)');
      gradient.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,128,128);
      halo=new THREE.Sprite(new THREE.SpriteMaterial({
        map:new THREE.CanvasTexture(canvas),blending:THREE.AdditiveBlending,depthWrite:false
      }));
      halo.scale.setScalar(1.65);
      halo.position.set(0,.42,-.34);
      cradle.add(halo);
    }
    setEnabled(false);
    const base=orbitYaw(),pad=cameraPadding();
    let cost=Infinity,angle=base;
    // Rotate the astronaut into the lens so the shot can stay on the clear side of the telescope.
    for(let i=-12;i<=12;i++){
      const candidate=base+i*Math.PI/12;
      const portraitRange=3.8+(carriedScale-1)*2;
      const clearance=viewClearance(candidate,-.12,portraitRange,.4,pad);
      const score=10*(portraitRange-clearance)+Math.abs(i-2)*.1;
      if(score<cost){angle=candidate;cost=score;}
    }
    const turn=angle+Math.PI-facing;
    portrait={colors:colors.map(color=>new THREE.Color(color)),angle,turn:Math.atan2(Math.sin(turn),Math.cos(turn)),mix:0,reducedMotion,presentation:catchPresentation()};
  }
  function frameCatch(dt,time,mix,lift,pulse,seat=0){
    portrait.mix=mix;
    visualTime += dt;
    if(carriedRabbit)updateModifiers(carriedRabbit,visualTime);
    if(halo){
      const colors=portrait.colors;
      halo.visible=colors.length>0 && lift>0;
      if(halo.visible){
        const index=Math.floor(time);
        halo.material.color.copy(colors[index%colors.length]).lerp(colors[(index+1)%colors.length],time-index);
        halo.material.opacity=.8*lift;
      }
    }
    const narrow=1-THREE.MathUtils.smoothstep(camera.aspect,.48,.86);
    portrait.narrow=narrow;
    camera.zoom=1+.27*mix*narrow;
    camera.updateProjectionMatrix();
    poseAvatar(dt,time,0,true);
    model.rotation.y=facing+portrait.turn*mix;
    head.rotation.y=.27*lift;
    head.rotation.z=-.09*lift;
    const presentation=portrait.presentation;
    const seated=presentation?.actor===carriedRabbit&&mix>0?seat:0;
    arms[0].rotation.set(1.3+.28*seated,0,.37-.18*seated);
    arms[1].rotation.set(1.3-.94*lift,0,-.37+.53*lift);
    cradle.position.set(0,.18,-.71);
    cradle.rotation.set(0,Math.PI-.12*seated,0);
    cradle.scale.setScalar(.78+.12*seated+pulse*(1-seated));
    if(seated>0)framePalm(presentation,seated);
    placeCamera(dt,portrait.reducedMotion);
    if(presentation)frameCatchLens(presentation,seated,mix);
    if(!mix){
      portrait=null;
      setEnabled(true);
    }
  }
  function placeCamera(dt,immediate=false){
    const pad=cameraPadding();
    const baseYaw=orbitYaw(),basePitch=orbitPitch(),baseShoulder=orbitShoulder();
    const safe=viewClearance(baseYaw,basePitch,distance,baseShoulder,pad);
    // Pull in right away; ease back out without changing the user-selected zoom.
    actualDistance=immediate||safe<actualDistance?safe:THREE.MathUtils.lerp(actualDistance,safe,1-Math.exp(-dt*7));
    const mix=portrait?.mix??0,transitioning=mix>0;
    const angle=THREE.MathUtils.lerp(baseYaw,portrait?.angle??baseYaw,mix);
    const elevation=THREE.MathUtils.lerp(basePitch,-.12,mix);
    const shoulder=THREE.MathUtils.lerp(baseShoulder,.26+.15*(portrait?.narrow??0),mix);
    const requested=THREE.MathUtils.lerp(actualDistance,2.77+(carriedScale-1)*2.6,mix);
    const armSafe=viewClearance(angle,elevation,requested,shoulder,pad);
    if(immediate)defensiveRange=Infinity;
    else if(transitioning&&armSafe<requested-.015)defensiveRange=Math.min(defensiveRange,armSafe);
    let range=armSafe;
    if(Number.isFinite(defensiveRange)){
      defensiveRange=THREE.MathUtils.lerp(defensiveRange,requested,1-Math.exp(-dt*10));
      range=Math.min(range,defensiveRange);
      if(requested-range<.015)defensiveRange=Infinity;
    }
    // Place the faces below the odds, even with a tall portrait projection.
    target.y+=mix*(1.16-.375*(portrait?.narrow??0));
    desired.copy(target).addScaledVector(direction,range);
    let hasDesired=true;
    if(!immediate&&(transitioning||sweepPending)&&!insideCameraBox(camera.position,pad)&&!clearCameraSegment(camera.position,desired,pad)){
      // Arc endpoints alone do not guarantee that the camera can sweep past a post.
      // Prefer a nearer pose on the safe arm, then recover distance on clear frames.
      hasDesired=false;
      for(const fraction of [.74,.49,.25,.08,0]){
        const inward=range*fraction;
        candidatePosition.copy(target).addScaledVector(direction,inward);
        if(!clearCameraSegment(camera.position,candidatePosition,pad))continue;
        range=inward;desired.copy(candidatePosition);defensiveRange=Math.min(defensiveRange,inward);
        hasDesired=true;break;
      }
      if(!hasDesired&&hasCameraAnchor){
        // Retreat along the last verified sightline rather than crossing the obstacle.
        candidatePosition.copy(camera.position).lerp(lastCameraAnchor,1-Math.exp(-dt*13));
        if(clearCameraSegment(camera.position,candidatePosition,pad))camera.position.copy(candidatePosition);
      }
    }
    sweepPending=!hasDesired;
    if(hasDesired){camera.position.copy(desired);lastCameraAnchor.copy(target);hasCameraAnchor=true;}
    setTelescopeOpacity(1-THREE.MathUtils.smoothstep(mix,0,.55));
    cameraLook.copy(target);
    if(camera.position.distanceToSquared(cameraLook)<1e-8)cameraLook.addScaledVector(direction,-1);
    camera.lookAt(cameraLook);
    modelCenter.set(root.position.x,root.position.y+1.52,root.position.z);
    const bodyDistance=camera.position.distanceToSquared(modelCenter);
    const bodyClearance=model.visible ? .66 : .80;
    model.visible=bodyDistance>bodyClearance*bodyClearance;
  }
  function reset(x,z,startYaw=0){
    clearInput();
    root.position.set(x,0,z);vy=0;grounded=true;jump=false;sweepPending=false;hasCameraAnchor=false;
    yaw=startYaw;facing=startYaw;model.rotation.y=facing;pitch=.145;distance=11.2;
    gait.reset();poseAvatar(0,0,0,true);placeCamera(0,true);
  }
  function poseAvatar(dt,elapsed,requested,resetPose=false){
    const air=!grounded,rate=resetPose?1:poseAlpha(dt,air?20:17);
    gait.step(dt,requested,1.08,1.35);
    const drive=gait.drive*(air?0:1),phase=gait.cycle*TOY_TAU;
    const weight=Math.cos(phase)*drive;
    model.position.y=0;
    torso.position.x=torsoHome.x+weight*.055;
    torso.position.y=torsoHome.y+(1-Math.cos(phase*2))*.021*drive;
    torso.rotation.x=air?-.084:drive*.15;
    torso.rotation.y=Math.sin(phase)*drive*.060;
    torso.rotation.z=weight*.071;
    head.rotation.z=-weight*.047;
    head.rotation.y=-torso.rotation.y*.51;
    head.rotation.x=(.017*Math.sin(elapsed*2.35)-torso.rotation.x*.38)*(air?.55:1);
    const rock=resetPose?0:Math.sin(phase*2)*drive*.019+Math.sin(elapsed*3)*.016;
    for(let i=0;i<2;i++){
      const side=i===0?1:-1,step=sampleToyStep(legStep[i],gait.cycle+i*.5,.57);
      const targetAngle=air?-.34*side+.15:step.reach*.64*drive;
      hipRot[i]+=(targetAngle-hipRot[i])*rate;
      const leg=legs[i],c=Math.cos(hipRot[i]),sn=Math.sin(hipRot[i]);
      // Preserve the rigid boot sole plane: rock about the lower heel/toe edge, not its center.
      const support=air?0:Math.max(0,1.037*(c-1)+(sn>=0?.179:-.355)*sn);
      footHeight[i]+=((air?0:.146*step.lift*drive)-footHeight[i])*rate;
      leg.position.set(legHome[i].x,legHome[i].y+support+footHeight[i],
        legHome[i].z+(air?0:step.reach*drive*.074));
      leg.rotation.set(hipRot[i],0,0);
      const arm=arms[i],wrist=wrists?.[i];
      const pull=sampleToyStep(legStep[i],gait.cycle+.5+i*.5-.045,.57).reach*drive;
      const armX=carriedRabbit?1.30+rock:air?-.73:pull*.58+.033*Math.sin(elapsed*2.4+i);
      const armZ=carriedRabbit?side*.37:side*(.10+drive*.08+(air?.30:0));
      arm.rotation.x+=(armX-arm.rotation.x)*(carriedRabbit||resetPose?1:rate);
      arm.rotation.y=carriedRabbit?0:side*.015-pull*.055;
      arm.rotation.z=armZ;
      if(wrist)wrist.rotation.set(carriedRabbit?0:-pull*.22,carriedRabbit?0:side*.073*drive,0);
    }
    cradle.position.y=.18+(carriedRabbit?rock*.40:0);
    cradle.rotation.x=carriedRabbit?rock*.66:0;
  }
  // A local pose only: the multiplayer bridge continues to read the real movement root.
  let trainingTool=null, trainingMuzzle=null;
  function beginTraining(spot,angle){
    const previousPosition=model.position.clone(), visible=model.visible, oldAngle=model.rotation.y;
    const cradleVisible=cradle.visible, wasGrounded=grounded;
    if(!trainingTool){
      trainingTool=new THREE.Group();
      trainingTool.name='training-light-emitter';
      trainingTool.position.set(0,-.10,.10);
      wrists[0].add(trainingTool);
      const shell=new THREE.BoxGeometry(1,1,1);
      const frame=new THREE.MeshStandardMaterial({color:0x294555,roughness:.48});
      const trim=new THREE.MeshStandardMaterial({color:0xffae42,roughness:.48});
      const light=new THREE.MeshBasicMaterial({color:0xffe6a3});
      for(const [material,y,z,w,h,d] of [[frame,-.08,0,.24,.31,.23],[trim,-.18,.014,.252,.093,.238],[light,-.235,.014,.102,.018,.095]]){
        const part=new THREE.Mesh(shell,material);
        part.position.set(0,y,z);part.scale.set(w,h,d);trainingTool.add(part);
      }
      trainingMuzzle=new THREE.Object3D();
      trainingMuzzle.position.set(0,-.253,.014);trainingTool.add(trainingMuzzle);
    }
    model.visible=true;model.rotation.y=angle;cradle.visible=false;trainingTool.visible=true;
    grounded=true;
    gait.reset();poseAvatar(0,0,0,true);
    let active=true;
    return {
      pose(kick){
        if(!active)return;
        // Room correction can adjust root while active; leave the figure on the pad.
        model.position.copy(spot).sub(root.position);
        torso.rotation.x=.095-.12*kick;
        torso.rotation.y=.035*kick;
        head.rotation.x=-.075+.05*kick;
        arms[0].rotation.set(1.42+.20*kick,.25,.24);
        arms[1].rotation.set(.93+.12*kick,-.29,-.37);
      },
      muzzle(point){return trainingMuzzle.getWorldPosition(point);},
      finish(){
        if(!active)return;
        active=false;grounded=wasGrounded;
        model.visible=visible;model.rotation.y=oldAngle;
        cradle.visible=cradleVisible;trainingTool.visible=false;
        poseAvatar(0,0,0,true);model.position.copy(previousPosition);
      }
    };
  }
  function update(dt,elapsed){
    if(!enabled)return;
    visualTime += dt;
    if(carriedRabbit)updateModifiers(carriedRabbit,visualTime);
    dt=Math.min(.06,Math.max(0,dt));
    let x=movement.x+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    let z=movement.y+(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0);
    const length=Math.hypot(x,z);
    if(length>1){x/=length;z/=length;}
    const walk=length>.08;
    const dx=Math.cos(yaw)*x+Math.sin(yaw)*z,dz=-Math.sin(yaw)*x+Math.cos(yaw)*z;
    if(jump&&grounded){vy=5.8;grounded=false;}jump=false;
    const prevY=root.position.y,previousX=root.position.x,previousZ=root.position.z;
    vy-=12.5*dt;root.position.y+=vy*dt;
    const floor=floorAt(root.position.x,root.position.z,prevY);
    if(vy<=0&&root.position.y<=floor){root.position.y=floor;vy=0;grounded=true;}else grounded=false;
    const speed=PLAYER_MOVE_SPEED;
    const nx=THREE.MathUtils.clamp(root.position.x+dx*speed*dt,-39+radius,39-radius);
    if(!collides(nx,root.position.z,root.position.y))root.position.x=nx;
    else if(grounded&&!collides(nx,root.position.z,root.position.y+.26)){
      root.position.x=nx;root.position.y=floorAt(nx,root.position.z,root.position.y+.26);
    }
    const nz=THREE.MathUtils.clamp(root.position.z+dz*speed*dt,-20+radius,17-radius);
    if(!collides(root.position.x,nz,root.position.y))root.position.z=nz;
    else if(grounded&&!collides(root.position.x,nz,root.position.y+.26)){
      root.position.z=nz;root.position.y=floorAt(root.position.x,nz,root.position.y+.26);
    }
    if(walk){
      const wanted=Math.atan2(-dx,-dz);
      facing+=Math.atan2(Math.sin(wanted-facing),Math.cos(wanted-facing))*(1-Math.exp(-dt*13));
    }
    model.rotation.y=facing;
    // Pose follows collision-resolved travel rather than walking against a solid fence.
    const forwardSpeed=dt>0?Math.hypot(root.position.x-previousX,root.position.z-previousZ)/dt:0;
    poseAvatar(dt,elapsed,walk&&grounded?Math.min(1,forwardSpeed/speed):0);
    placeCamera(dt);
  }
  return {root,update,reset,carry,setEnabled,setInputMode,beginTraining,showCatch,frameCatch,getCatchPresentation:()=>portrait?.presentation??null};
}
















