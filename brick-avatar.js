// Original MOONSHOT astronaut, sculpted from the project's reusable procedural plastic parts.
// Local hero and reduced remote figures maintain the same silhouette and joint pivots.
import {Group,Matrix4,Object3D} from 'three';
import {createBrickBatch,createBrickInstancePool,createBrickMaterial} from './brick-kit.js';

const palette=Object.freeze({
  orange:0xf39025,trim:0xf8bd4e,cream:0xe9dbc8,sole:0x303d57,navy:0x28364c,
  steel:0xb5c6cf,pants:0x62768e,cyan:0x48cbef,glint:0xd9f8ff,
  skin:0xffb98f,cheek:0xf27e75,hair:0x783c28,hairLight:0xa36341,hairShade:0x512d28,
  eye:0x34222e,white:0xfff1de
});
const origin=Object.freeze({
  model:[0,0,0],torso:[0,1.08,0],head:[0,.80,0],
  leftArm:[-.46,.61,0],rightArm:[.46,.61,0],leftLeg:[-.20,1.04,0],rightLeg:[.20,1.04,0]
});
const roles=Object.keys(origin);
const pieces=[];
function part(role,shape,tint,x,y,z,w,h,d,rx=0,ry=0,rz=0,hero=false){
  pieces.push([role,shape,tint,x,y,z,w,h,d,rx,ry,rz,hero]);
}
const B=(...args)=>part(args[0],'block',...args.slice(1));
const S=(...args)=>part(args[0],'stud',...args.slice(1));
const W=(...args)=>part(args[0],'slope',...args.slice(1));
const halfPi=Math.PI/2;

// Main shell, separate skid lip, molded badge and recessed surface joints.
B('torso','navy',0,.352,.015,.738,.666,.471);
B('torso','accent',0,.382,-.055,.726,.601,.418);
B('torso','navy',0,.091,.005,.754,.123,.493);
B('torso','trim',0,.095,-.276,.216,.13,.073);
B('torso','cream',0,.684,-.004,.532,.11,.46);
B('torso','steel',0,.754,0,.252,.073,.265);
B('torso','cream',0,.433,-.283,.344,.262,.064);
B('torso','navy',0,.443,-.324,.257,.152,.036);
B('torso','cyan',0,.465,-.346,.142,.051,.021);
S('torso','trim',0,.380,-.345,.068,.024,.068,halfPi,0,0,true);
for(const s of [-1,1]){
  B('torso','steel',s*.249,.425,-.257,.082,.397,.077,0,0,-s*.12,true);
  B('torso','trim',s*.254,.277,-.294,.10,.079,.049,0,0,0,true);
  B('torso','navy',s*.347,.353,.142,.096,.399,.164,0,0,0,true);
  S('torso','navy',s*.384,.508,.024,.192,.067,.192,0,0,halfPi);
}
// Rear snap-on life support, independently layered in depth; two clipped resin cylinders.
B('torso','navy',0,.349,.329,.674,.655,.302);
B('torso','cream',0,.373,.487,.562,.508,.122);
B('torso','accent',0,.385,.555,.437,.412,.092);
B('torso','steel',0,.572,.500,.523,.104,.173);
B('torso','navy',0,.349,.61,.266,.174,.059);
B('torso','cyan',0,.363,.647,.157,.073,.019);
B('torso','glint',-.034,.377,.659,.040,.026,.008,0,0,0,true);
for(const s of [-1,1]){
  S('torso','trim',s*.235,.638,.503,.133,.067,.133,0,0,0,true);
  B('torso','navy',s*.299,.321,.468,.092,.40,.134,0,0,0,true);
  B('torso','steel',s*.245,.174,.555,.105,.069,.10,0,0,0,true);
}
// Separated trousers, rotate the original joints rather than baked transformed parts.
B('model','navy',0,.992,.005,.587,.146,.405);
for(const s of [-1,1]){
  const arm=s<0?'leftArm':'rightArm',leg=s<0?'leftLeg':'rightLeg';
  B(arm,'accent',s*.004,-.128,0,.283,.264,.321);
  W(arm,'accent',s*.003,-.073,-.112,.294,.158,.15);
  S(arm,'trim',s*.162,-.124,.016,.147,.033,.147,0,0,halfPi);
  B(arm,'cream',0,-.268,0,.274,.097,.309);
  B(arm,'steel',0,-.392,.014,.235,.212,.252);
  B(arm,'navy',0,-.488,.006,.267,.119,.285);
  B(arm,'navy',0,-.597,-.036,.227,.162,.232);
  B(arm,'skin',0,-.665,-.082,.175,.064,.165,0,0,0,true);
  B(arm,'navy',-s*.108,-.577,-.093,.079,.104,.135,0,0,0,true);
  B(leg,'pants',0,-.285,.003,.349,.509,.377);
  B(leg,'navy',s*.164,-.272,.012,.047,.385,.274,0,0,0,true);
  B(leg,'cream',0,-.510,-.084,.326,.124,.296);
  S(leg,'trim',s*.145,-.537,-.023,.139,.043,.139,0,0,halfPi, true);
  B(leg,'navy',0,-.735,-.037,.344,.321,.421);
  W(leg,'navy',0,-.873,-.163,.375,.182,.293);
  B(leg,'sole',0,-.933,-.089,.392,.161,.524);
  B(leg,'steel',0,-.998,-.087,.391,.078,.532);
  B(leg,'cream',0,-.893,-.323,.310,.080,.052,0,0,0,true);
  S(leg,'navy',0,-.836,-.239,.095,.031,.095,0,0,0,true);
}
// Exposed expressive face beneath lifted twin goggles; original asymmetrical waxed ponytail.
B('head','skin',0,.393,-.016,.751,.653,.622);
B('head','skin',0,.134,-.022,.647,.143,.562);
B('head','hairShade',0,.420,.283,.722,.608,.215);
B('head','hair',0,.730,.028,.808,.240,.688);
W('head','hairLight',-.101,.823,.055,.541,.134,.474,0,0,-.12);
B('head','navy',0,.701,.015,.831,.106,.756);
B('head','hairShade',0,.568,.440,.325,.278,.269);
B('head','trim',0,.513,.548,.316,.102,.136);
B('head','hair',0,.386,.664,.385,.262,.357,0,0,.16);
B('head','hairLight',-.122,.176,.755,.320,.251,.315,0,0,.32);
B('head','hairShade',-.221,.024,.762,.227,.208,.229,0,0,.45,true);
for(const s of [-1,1]){
  B('head','skin',s*.383,.342,-.013,.167,.208,.227);
  S('head','cream',s*.420,.405,.100,.168,.042,.168,0,0,halfPi,true);
  B('head','hair',s*.335,.459,.171,.171,.510,.374,0,0,s*.14);
  W('head','hairLight',s*.294,.591,-.267,.236,.234,.125,0,0,s*.26,true);
  B('head','white',s*.177,.370,-.330,.198,.208,.041);
  B('head','eye',s*.164,.371,-.356,.130,.166,.024);
  B('head','glint',s*.164-.022,.412,-.372,.047,.047,.011);
  B('head','hairShade',s*.176,.495,-.344,.180,.041,.039,0,0,-s*.10,true);
  B('head','cheek',s*.273,.253,-.333,.128,.081,.028,0,0,0,true);
  B('head','navy',s*.216,.770,-.347,.403,.266,.139,-.18,0,s*.11);
  B('head','trim',s*.216,.775,-.414,.390,.242,.086,-.18,0,s*.11);
  B('head','cream',s*.216,.779,-.449,.331,.200,.072,-.18,0,s*.11, true);
  B('head','cyan',s*.216,.783,-.490,.267,.133,.037,-.18,0,s*.11);
  B('head','glint',s*.216-.043,.804,-.512,.050,.072,.014,-.18,0,s*.27);
}
B('head','skin',0,.301,-.349,.100,.074,.050,0,0,0,true);
B('head','eye',0,.196,-.351,.195,.065,.028);
B('head','white',0,.215,-.368,.130,.024,.013,0,0,0,true);
B('head','navy',0,.773,-.396,.118,.100,.160);

const localScale=.95,remotePieces=pieces.filter(p=>!p.at(-1));
function color(tint,accent){return tint==='accent'?accent:palette[tint];}

export function createBrickAvatar({accent=palette.orange,detail='hero',castShadow=true,receiveShadow=true}={}){
  const groups={},batches={};
  const wristY=-.489,movableHands=['leftWrist','rightWrist'];
  const material=createBrickMaterial({roughness:.40});
  for(const role of [...roles,...movableHands]){
    const group=new Group();group.name=role==='model'?'brick-astronaut':'brick-astronaut-'+role;
    group.position.set(...(origin[role]??[0,wristY,0]));groups[role]=group;
    batches[role]=createBrickBatch(group,{name:group.name,castShadow,receiveShadow,material});
  }
  const {model,torso,head,leftArm,rightArm,leftLeg,rightLeg,leftWrist,rightWrist}=groups;
  model.scale.setScalar(localScale);
  model.add(torso,leftLeg,rightLeg);torso.add(head,leftArm,rightArm);
  leftArm.add(leftWrist);rightArm.add(rightWrist);
  for(const [role,shape,tint,x,y,z,w,h,d,rx,ry,rz] of detail==='remote'?remotePieces:pieces){
    // Keep the cuff on its original forearm. Move only the loose palm/thumb molds, with
    // exact compensation so the wrist's neutral world transform matches the prior model.
    const hand=role.endsWith('Arm')&&y<-.5;
    const batchRole=hand?role.replace('Arm','Wrist'):role;
    batches[batchRole].add(shape,color(tint,accent),x,hand?y-wristY:y,z,w,h,d,rx,ry,rz);
  }
  for(const batch of Object.values(batches))batch.finish();
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const batch of Object.values(batches))batch.dispose();
    material.dispose();
    model.removeFromParent();
  }
  return {model,torso,head,arms:[leftArm,rightArm],legs:[leftLeg,rightLeg],wrists:[leftWrist,rightWrist],dispose};
}

export function createBrickAvatarCrowd(parent,{maxAvatars=4}={}){
  if(!Number.isSafeInteger(maxAvatars)||maxAvatars<1||maxAvatars>8)throw new RangeError('Invalid avatar capacity');
  const capacities={block:0,slope:0,stud:0};
  const transforms=remotePieces.map(([role,shape,tint,x,y,z,w,h,d,rx,ry,rz])=>{
    capacities[shape]+=maxAvatars;
    const temp=new Object3D();
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(rx,ry,rz);temp.updateMatrix();
    return {role:role==='torso'&&z>=.315?'pack':role,shape,tint,matrix:temp.matrix};
  });
  const pool=createBrickInstancePool(parent,{name:'remote-avatar-bodies',capacities,receiveShadow:false});
  const base=new Object3D(),joints={},matrices={},world=new Matrix4();
  const pack=new Object3D(),packUndo=new Matrix4().makeTranslation(0,-.35,-.34);
  const articulatedRoles=roles.slice(1);
  pack.position.set(0,.35,.34);
  matrices.pack=new Matrix4();
  base.scale.setScalar(localScale);
  for(const role of roles){
    const group=new Object3D();
    group.position.set(...origin[role]);group.updateMatrix();
    joints[role]=group;matrices[role]=new Matrix4();
  }
  function paint(entries,accentFor,withColor=true){
    pool.begin();
    let count=0;
    for(const entry of entries){
      if(count++>=maxAvatars)break;
      const {x,y,z,yaw,slot,step,amp}=entry;
      const stride=Math.sin(step)*amp,hipEase=Math.sin(step+.21)*amp;
      const armEase=Math.sin(step+.34)*amp,packEase=Math.sin(step-.34)*amp;
      const heel=Math.abs(stride);
      base.position.set(x,y+heel*.037,z);base.rotation.y=yaw;base.updateMatrix();
      const colors=accentFor(slot);
      joints.torso.rotation.set(-.04*amp,-.043*hipEase,.033*hipEase);
      joints.head.rotation.set(.022*amp,.018*hipEase,-.029*hipEase);
      joints.leftArm.rotation.x=-armEase*.48;joints.rightArm.rotation.x=armEase*.48;
      joints.leftLeg.rotation.x=stride*.56;joints.rightLeg.rotation.x=-stride*.56;
      matrices.model.copy(base.matrix);
      for(const role of articulatedRoles){
        const root=role.endsWith('Arm')||role==='head'?'torso':'model';
        const joint=joints[role];joint.updateMatrix();
        matrices[role].multiplyMatrices(matrices[root],joint.matrix);
      }
      // Pack pivots against the torso on a shallow delayed arc. No position/yaw authority
      // changes, no extra geometry streams, and all offsets are exactly zero in idle.
      pack.rotation.set(packEase*.053,packEase*.028,-packEase*.033);
      pack.updateMatrix();
      matrices.pack.multiplyMatrices(matrices.torso,pack.matrix).multiply(packUndo);
      for(const {role,shape,tint,matrix} of transforms){
        world.multiplyMatrices(matrices[role],matrix);
        pool.add(shape,color(tint,colors),world,withColor);
      }
    }
    pool.finish(withColor);
  }
  return {paint,meshes:pool.meshes,dispose:pool.dispose};
}