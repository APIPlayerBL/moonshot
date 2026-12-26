import * as T from 'three';
import {createToyStride,sampleToyStep,poseAlpha,visualTime,latentPulse} from './brick-motion.js';

export const LUNAR_RABBIT_IDLES=Object.freeze(['sniff','look','ear-flick','groom']);
const tau=Math.PI*2;
const sides=[-1,1];
const near=(a,b)=>Math.abs(a-b)<.001;
const usable=(value,fallback=0)=>Number.isFinite(value)?value:fallback;

function phaseFromSeed(seed){
  let hash=2166136261;
  for(const char of String(seed??0))hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return (hash>>>0)/4294967296*tau;
}

function track(node){return {node,home:node.position.clone()};}

function pivot(parent,name,x,y,z,parts){
  const node=new T.Group();
  node.name=name;node.position.set(x,y,z);
  parent.add(node);
  for(const part of parts){
    // All parts already share the pivot's parent, so their unposed transforms stay the same.
    part.position.sub(node.position);
    node.add(part);
  }
  return track(node);
}

function ease(track,mix,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const {node,home}=track;
  node.position.x+=(home.x+x-node.position.x)*mix;
  node.position.y+=(home.y+y-node.position.y)*mix;
  node.position.z+=(home.z+z-node.position.z)*mix;
  node.rotation.x+=(rx-node.rotation.x)*mix;
  node.rotation.y+=(ry-node.rotation.y)*mix;
  node.rotation.z+=(rz-node.rotation.z)*mix;
}

export function createLunarRabbitAnimation(root,seed=0){
  const parts=root.children.filter(child=>child.isMesh);
  const face=root.children.find(child=>child.isGroup);
  if(!face)throw new Error('Lunar rabbit model is missing its head group');
  face.name='lunar-rabbit-head';
  const head=track(face),faceParts=face.children.filter(child=>child.isMesh);
  // Identify the anatomy by the neutral local coordinates declared in rabbit.js.
  // Eye/cheek details differ by rarity and do not enter these moving ear/paw groups.
  const body=pivot(root,'lunar-rabbit-torso',0,.266,-.102,
    parts.filter(part=>near(part.position.x,0)&&near(part.position.y,.266)));
  const tail=pivot(root,'lunar-rabbit-tail',0,.216,-.401,
    parts.filter(part=>near(part.position.x,0)&&near(part.position.y,.216)));
  const ears=sides.map(side=>pivot(face,side<0?'lunar-ear-left':'lunar-ear-right',side*.102,.187,-.045,
    faceParts.filter(part=>near(part.position.x,side*.143)&&part.position.y>.36)));
  const fronts=sides.map(side=>pivot(root,side<0?'lunar-front-left':'lunar-front-right',side*.163,.151,.218,
    parts.filter(part=>near(part.position.x,side*.163))));
  const rears=sides.map(side=>pivot(root,side<0?'lunar-rear-left':'lunar-rear-right',side*.193,.212,-.203,
    parts.filter(part=>near(part.position.x,side*.193))));
  const phase=phaseFromSeed(seed),groomSide=phase<Math.PI?0:1;
  let time=0;
  const gait=createToyStride(phase/tau),step={};

  function update(dt,{moving=false,speed=0,idle='breathe',idleElapsed=0}={}){
    dt=visualTime(dt);time+=dt;
    const mix=poseAlpha(dt,13);
    gait.step(dt,moving?T.MathUtils.clamp(usable(speed)/.80,.24,1):0,1.20,.85);
    const pace=gait.drive,stride=gait.cycle*tau;
    const beat=Math.sin(stride),bounce=(1-Math.cos(2*stride))*.021*pace;
    const breath=Math.sin(time*2.7+phase);
    const t=Math.max(0,usable(idleElapsed)),fade=moving?0:T.MathUtils.smoothstep(t,0,.60);
    let hx=0,hy=bounce,hz=0,nod=beat*.080*pace,look=0,tilt=0;
    let earLX=beat*.13*pace,earRX=-beat*.13*pace,earLZ=0,earRZ=0,pawUp=0;
    if(idle==='sniff'&&fade){
      const sniff=(.5-.5*Math.cos(t*tau*2.13))*fade;
      const sniffEcho=(.5-.5*Math.cos((t-.085)*tau*2.13))*fade;
      hy-=.032*fade+.025*sniff;hz=.026*sniff;nod+=.28*fade+.12*sniff;
      earLX+=.12*fade+.12*sniff;earRX+=.17*fade+.095*sniffEcho;
    }else if(idle==='look'&&fade){
      const scan=Math.sin(t*tau*.43+phase)*fade;
      hy+=.019*fade;look=.35*scan;tilt=.080*scan;
      earLZ=.16*scan;earRZ=.16*scan;
    }else if(idle==='ear-flick'&&fade){
      const moment=(t+(phase/tau)*.3)%1.46;
      const left=latentPulse(moment,.30,.15)*fade,right=latentPulse(moment,.83,.17)*fade;
      hy+=.018*fade;nod-=.078*fade;tilt=.067*(left-right);
      earLX+=.66*left-.16*right;earRX+=.66*right-.16*left;
      earLZ=.34*left;earRZ=-.34*right;
    }else if(idle==='groom'&&fade){
      const wash=(.5-.5*Math.cos(t*tau*1.85+phase))*fade;
      const side=sides[groomSide];
      pawUp=.22*fade+.072*wash;
      hx=.026*side*fade;hy-=.055*fade;nod+=.18*fade;look=.16*side*fade;
      tilt=.08*side*fade;earLX+=.065*fade;earRX+=.14*fade;
    }
    ease(head,mix,hx,hy,hz,nod,look,tilt);
    // Rigid center: body pose sells weight without stretching or moving the sightline.
    ease(body,mix,0,0,0,beat*.035*pace,0,.011*breath);
    ease(tail,mix,0,bounce*.4,0,.16*beat*pace,0,.05*breath);
    ease(ears[0],mix,0,0,0,earLX,0,earLZ);
    ease(ears[1],mix,0,0,0,earRX,0,earRZ);
    for(let i=0;i<2;i++){
      const side=sides[i],lift=i===groomSide?pawUp:0;
      sampleToyStep(step,gait.cycle+i*.5,.60);
      ease(fronts[i],mix,-side*lift*.12,.092*step.lift*pace+lift,step.reach*.045*pace+lift*.28,
        -step.roll*.41*pace-lift*2.1,0,side*lift*.30);
      sampleToyStep(step,gait.cycle+i*.5+.42,.62);
      ease(rears[i],mix,0,.087*step.lift*pace,step.reach*.052*pace,-step.roll*.39*pace);
    }
  }

  return {update};
}
