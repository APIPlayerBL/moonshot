// MOONSHOT catch presentation. Owns only the captured, already separate held
// model's local poses during the ceremony. No mesh/asset, simulation or camera work.
import {PET_RARITY_META} from './ranch-economy.js';
import {EXO_SPECIES} from './exo-catalog.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const PI=Math.PI,TAU=PI*2;
const seconds=(s,a,b)=>clamp((s-a)/(b-a),0,1);
function ease(t,a,b){const x=seconds(t,a,b);return x*x*(3-2*x);}
function arc(t,a,b){return t<=a||t>=b?0:Math.sin(PI*(t-a)/(b-a))**2;}

// Rank, not numerical score, modifier count, reveal length or frame count.
// Each tier has its own ascending lift, impulse and articulation envelope.
const profiles=Object.freeze([
  [.078,.57,1.9,.05,.035], [.093,.63,2.1,.09,.037], [.109,.69,2.2,.15,.040],
  [.126,.76,2.35,.20,.044], [.144,.81,2.50,.25,.048], [.160,.86,2.65,.31,.053],
  [.178,.91,2.80,.36,.058], [.194,.96,2.95,.41,.063], [.214,1.0,3.10,.47,.068],
].map(Object.freeze));
const earlyFamilies=Object.freeze({
  rabbit:'hopper','mars-fox':'hound','mars-tortoise':'carapace',
  'mercury-sunskink':'crawler','mercury-craterbeetle':'carapace',
  'venus-mistmoth':'wing','venus-cloudslug':'snail',
  'earth-redpanda':'hound','earth-treefrog':'hopper',
  'jupiter-stormray':'manta','jupiter-jetjelly':'jelly',
  'saturn-ringfin':'puffer','saturn-hazecrab':'crab',
  'uranus-kiteray':'wing','uranus-frostshrimp':'crab',
  'neptune-deepwhale':'manta','neptune-lanternsquid':'jelly',
});
export function catchJoyFamily(species){
  if(Object.hasOwn(EXO_SPECIES,species))return EXO_SPECIES[species].rig;
  return Object.hasOwn(earlyFamilies,species)?earlyFamilies[species]:'crawler';
}
function specimenSide(id){
  // Stable stage blocking, independent of habitat or gameplay seeds.
  let sign=0;for(let i=0;i<id.length;i++)sign+=(i+1)*id.charCodeAt(i);
  return sign%2?-1:1;
}

export function sampleCatchJoy({time=0,rarity='common',species='rabbit',reducedMotion=false,lowEffects=false}={}){
  time=clamp(finite(time),0,10);
  species=typeof species==='string'?species:'rabbit';
  const family=catchJoyFamily(species),value=PET_RARITY_META[rarity]?.rank;
  const rank=Number.isInteger(value)?clamp(value,0,profiles.length-1):0;
  if(reducedMotion)return {
    family,rank,phase:'still',x:0,y:0,z:0,pitch:0,yaw:0,roll:0,
    crest:0,anticipation:0,gesture:0,beat:0,second:0,accent:0,display:0,
    body:0,head:0,ear:0,paw:0,tail:0,wing:0,claw:0,strand:0,ribbon:0,
  };
  const [height,energy,tempo,echo,sideReach]=profiles[rank];
  const quiet=lowEffects ? .64 : 1, e=energy*quiet, s=specimenSide(species);
  const a=arc(time,.025,.220),spring=arc(time,.161,.496),land=arc(time,.438,.625);
  const second=arc(time,.530,.913),last=arc(time,.808,1.20);
  const proud=ease(time,.617,1.026),lead=ease(time,.145,.32);
  const live=ease(time,.07,.25)*(1-ease(time,1.18,1.52));
  const beat=Math.sin((time-.189)*tempo*TAU),echoBeat=Math.sin((time-.245)*tempo*TAU);
  const flutter=Math.sin((time-.112)*(tempo+.42)*TAU);
  let y=height*(spring+echo*second+Math.max(0,echo-.26)*last*.62)-(.022+.012*energy)*a-.016*land;
  let x=s*sideReach*(.28*spring-.40*second+.23*last),z=-.019*a+.028*spring+.022*proud;
  let pitch=.095*a-.135*spring+.036*land-.049*proud;
  let yaw=s*(.11*spring-.094*second+.106*proud),roll=s*(.069*spring-.065*second);
  let body=.30*spring-.19*land+.20*proud,head=.22*a-.25*spring-.17*proud+.07*land;
  let ear=.12*lead+.34*spring+.12*echoBeat*live+.16*proud;
  let paw=.54*spring+.28*second+.10*proud,tail=.32*spring+.38*beat*live+.12*proud;
  let wing=.31*spring+.38*flutter*live+.16*proud,claw=.36*spring+.32*second+.22*proud;
  let strand=.23*spring+.33*second+.13*flutter*live;
  let ribbon=.16*spring+.42*echoBeat*live+.09*proud;
  // A plastic hinge is the articulation. Distinct kernels preserve each
  // silhouette; there is never a rubber-body scale/squash.
  switch(family){
    case 'hopper':
      pitch-=.055*spring;paw+=.15*spring;ear+=.15*spring;y+=.010*spring;break;
    case 'hound':
      y*=.88;x+=s*.019*(spring-second);tail+=.18*live*beat;head-=.055*proud;break;
    case 'carapace':
      y*=.53;pitch*=.55;roll*=.72;z+=.032*proud;
      head-=.15*lead;body*=.25;paw*=.65;tail*=.50;break;
    case 'wing':
      y=height*(.73*spring+.65*second+.22*last)+.025*proud-.010*a;
      roll=s*(.108*spring-.156*second+.052*last);pitch=-.093*spring+.077*land-.04*proud;
      wing+=.26*flutter*live+.17*proud;head-=.054*spring;paw*=.48;break;
    case 'manta':
      y=height*(.67*spring+.61*second+.31*last)+.020*proud-.010*a;
      x+=s*.019*(spring-second);roll=s*(.108*spring-.108*second);
      pitch=-.081*spring+.074*land;wing=.35*spring+.42*flutter*live+.20*proud;tail+=.23*live*echoBeat;break;
    case 'jelly':
      y=height*(.67*spring+.56*second+.28*last)+.015*proud;
      yaw=s*(.077*spring+.14*proud);roll*=.44;pitch*=.47;
      strand+=.25*spring+.08*proud;body+=.17*second;break;
    case 'snail':
      y*=.25;x=s*sideReach*(spring-.74*second+.40*last);z+=.027*lead;
      yaw=s*(.18*spring-.130*second+.08*proud);roll*=.68;paw*=.30;
      head-=.126*lead;tail+=.16*echoBeat*live;ear+=.11*second;break;
    case 'ribbon':
      y*=.51;x=s*sideReach*(.91*spring-.76*second+.31*last);
      yaw=s*(.17*spring-.15*second+.087*proud);roll=s*.078*(spring-second);
      pitch*=.71;wing*=.83;ribbon+=.13*echoBeat*live;tail+=.14*beat*live;break;
    case 'crab':
      y*=.59;x=s*sideReach*(spring-.72*second+.31*last);
      z*=.67;yaw=s*(.13*spring-.16*second+.067*proud);roll=s*(.055*spring-.037*second);
      claw=.61*spring+.46*second+.30*proud;paw=.47*spring+.38*second;break;
    case 'stalker':
      y*=.62;x*=.84;roll*=.68;pitch*=.87;head-=.09*proud;paw+=.10*spring;claw+=.18*proud;break;
    case 'puffer':
      y*=.77;pitch*=.70;wing+=.25*flutter*live;tail+=.16*second;break;
    default:
      y*=.75;x+=s*.014*(spring-second);tail+=.10*live*echoBeat;paw*=.97;break;
  }
  return {
    family,rank,phase:time<.161?'anticipate':time<.496?'lift':time<.913?'bounce':'present',
    x:clamp(x*quiet,-.086,.086),y:clamp(y*quiet,-.039,.227),z:clamp(z*quiet,-.028,.062),
    pitch:clamp(pitch*e,-.205,.18),yaw:clamp(yaw*e,-.24,.24),roll:clamp(roll*e,-.18,.18),
    crest:spring,anticipation:a,gesture:spring+second*.55,beat,second,accent:live,display:proud,
    body:body*e,head:head*e,ear:ear*e,paw:paw*e,tail:tail*e,wing:wing*e,claw:claw*e,strand:strand*e,ribbon:ribbon*e,
  };
}

function jointRole(node){
  const n=node.name;
  if(typeof n!=='string'||!n)return null;
  if(/(?:^|-)head$/.test(n))return 'head';
  if(/(?:^ear-(?:left|right)|-ear$|whisker-)/.test(n))return 'ear';
  if(/(?:^|-)tail$/.test(n))return 'tail';
  if(/ribbon-segment-/.test(n))return 'ribbon';
  if(/strand-/.test(n))return 'strand';
  if(/(?:^|-)(?:wing|fin)-/.test(n))return 'wing';
  if(/(?:^|-)(?:claw|arm)-/.test(n))return 'claw';
  if(/(?:^|-)(?:foot-|front-|hind-|rear-foot|front-foot)/.test(n))return 'paw';
  // If a species lacks a head pivot, its torso can still acknowledge the pose.
  if(/(?:^|-)body$/.test(n)||n==='mars-creature-torso')return 'body';
  return null;
}
function sideOf(node){
  if(node.name.includes('left'))return -1;if(node.name.includes('right'))return 1;
  return node.position.x<-.001?-1:node.position.x>.001?1:0;
}
function bind(node,kind,index){
  return {node,kind,index,side:sideOf(node),forward:node.position.z>=.012,
    px:node.position.x,py:node.position.y,pz:node.position.z,
    q:node.quaternion.clone(), angle:node.rotation.clone(), delta:node.quaternion.clone()};
}
function restore(slot){
  slot.node.position.set(slot.px,slot.py,slot.pz);slot.node.quaternion.copy(slot.q);
}
function setJoint(slot,pose,w,seated){
  const {kind,side,forward,index}=slot,{family,display}=pose;
  const s=side||1;let y=0,z=0,rx=0,ry=0,rz=0;
  switch(kind){
    case 'head':
      rx=pose.head;ry=pose.yaw*.43;rz=-pose.roll*.35;
      z=(family==='snail'||family==='carapace' ? .015 : .008)*display;
      y=.012*pose.gesture;break;
    case 'body':
      rx=(family==='jelly'?-.09:-.075)*pose.body;ry=pose.yaw*.154;
      y=.016*pose.body;break;
    case 'ear':
      rx=-pose.ear*.60;rz=s*pose.ear*.34;ry=s*pose.ear*.10;break;
    case 'tail':
      rx=.12*pose.tail+.068*display;ry=pose.tail*.70;rz=-pose.roll*.52;break;
    case 'paw': {
      const asym=family==='crab' ? .18 : (family==='hound'||family==='stalker' ? .14 : .05);
      const alternation=s*asym*pose.beat*pose.accent;
      rx=(forward?-.70:.47)*(pose.paw+alternation);y=(forward?.049:.031)*Math.max(0,pose.paw+alternation);
      rz=s*(.12*pose.paw+alternation*.54);break;
    }
    case 'wing':
      rz=s*clamp(pose.wing*.91,-.64,.72);ry=s*.21*pose.wing;rx=-pose.wing*.13;break;
    case 'claw': {
      const alt=s*.13*pose.beat*pose.accent;
      rx=-.83*(pose.claw+alt);ry=s*.25*pose.claw;
      rz=s*(.31*pose.claw+alt*.43);y=.055*pose.claw;break;
    }
    case 'strand': {
      const front=forward?1:-1;const bounce=Math.sin(index*1.41+pose.beat*.85)*.12*pose.accent;
      rx=-(front*.49)*(pose.strand+bounce);rz=s*.52*(pose.strand+bounce);
      ry=s*.15*pose.strand;y=.024*pose.strand;break;
    }
    case 'ribbon': {
      const phase=index*1.11;
      const wave=pose.ribbon*Math.cos(phase)+.10*pose.beat*Math.sin(phase)*pose.accent;
      ry=.52*wave;rx=.23*wave;rz=.20*wave;y=.023*wave;break;
    }
  }
  if(seated){
    // Leave the mold's body and rear supports planted. Some swimmers have
    // no feet, so keep alternating low strands at their neutral contact.
    if(kind==='body'||(kind==='paw'&&!forward)||(kind==='strand'&&index%2===0))return;
    if(kind==='paw'){rx*=.54;rz*=.54;y+=.044*Math.abs(rx);}
  }
  slot.node.position.set(slot.px,slot.py+y*w,slot.pz+z*w);
  slot.angle.set(rx*w,ry*w,rz*w,'XYZ');slot.delta.setFromEuler(slot.angle);
  slot.node.quaternion.copy(slot.q).multiply(slot.delta);
}

/** One binding per catch. Absolute home transforms; nothing outside root is touched. */
export function createCatchJoyPose(root,{species=root?.userData?.species??'rabbit',rarity='common',reducedMotion=false,lowEffects=false,seated=false}={}){
  if(!root?.isObject3D)return {update:()=>null,reset:()=>{},pivotCount:0};
  const home=bind(root,'root',0),joints=[];
  root.traverse(node=>{if(node===root)return;const role=jointRole(node);if(role)joints.push(bind(node,role,joints.length));});
  let applied=false;
  function reset(){
    if(!applied)return;
    for(const slot of joints)restore(slot);restore(home);applied=false;
  }
  return {
    pivotCount:joints.length,
    update(time,{weight=1}={}){
      const pose=sampleCatchJoy({time,rarity,species,reducedMotion,lowEffects});
      const w=clamp(finite(weight),0,1);
      if(reducedMotion||w<=0){reset();return pose;}
      if(!seated){
        root.position.set(home.px+pose.x*w,home.py+pose.y*w,home.pz+pose.z*w);
        home.angle.set(pose.pitch*w,pose.yaw*w,pose.roll*w,'XYZ');home.delta.setFromEuler(home.angle);
        root.quaternion.copy(home.q).multiply(home.delta);
      }
      for(const slot of joints)setJoint(slot,pose,w,seated);
      applied=true;
      return pose;
    },
    reset,
  };
}
