import * as T from 'three';
import { buildFaunaBatch, faunaMaterial } from './brick-fauna.js';
import {createToyStride,sampleToyStep,poseAlpha,visualTime,latentPulse} from './brick-motion.js';
import {EXO_CREATURE_IDS,isExoCreature,createExoCreatureRecipe} from './exo-creatures.js';

const PI=Math.PI,TAU=PI*2,sides=[-1,1],eyes=0x20243d,shine=0xfff6df;
const plate=(...a)=>['tile',...a],ramp=(...a)=>['slope',...a],peg=(...a)=>['stud',...a];
const soft=(...a)=>['soft',...a],round=(...a)=>['round',...a],rock=(...a)=>['rock',...a],
  cone=(...a)=>['cone',...a],dome=(...a)=>['dome',...a],rod=(...a)=>['rod',...a];
const piece=(name,at,parts,kind='still',side=0,phase=0)=>({name,at,parts,kind,side,phase});
const body=(at,parts)=>piece('body',at,parts);
const head=(at,parts)=>piece('head',at,parts,'head');
const tail=(at,parts,kind='tail')=>piece('tail',at,parts,kind);
const faceEyes=(x,y,z,scale=1,tint=eyes)=>sides.flatMap(s=>[
  round(tint,s*x,y,z,.073*scale,.087*scale,.039*scale),
  round(shine,s*x-.018*scale,y+.019*scale,z+.019*scale,.025*scale,.031*scale,.015*scale)
]);
function feet(x,zs,y,tint,tip,{width=.17,height=.24,length=.26,spread=0}={}){
  return sides.flatMap(s=>zs.map((z,i)=>piece('foot-'+s+'-'+i,[s*x,y,z],[
    soft(tint,s*spread*.46,-height*.35,.015,width,height*.8,length*.76,0,0,s*.14),
    soft(tip,s*spread,-height*.65,.063,width*1.08,height*.53,length)
  ],'foot',s,(i+s*.5)*PI)));
}
function wings(x,y,z,tint,trim,width,depth,kind='wing',height=.13){
  return sides.map(s=>piece('fin-'+s,[s*x,y,z],[
    cone(tint,s*width*.43,0,0,depth,width,height,0,PI/6,-s*PI/2),
    rock(trim,s*width*.57,.034,-depth*.065,width*.52,height*.54,depth*.29,0,0,-s*.13)
  ],kind,s,s*.3));
}
function strands(count,x,y,z,tint,tip,length,shape='tentacle'){
  return Array.from({length:count},(_,i)=>{
    const a=TAU*i/count,s=Math.cos(a),q=Math.sin(a),l=length*(i%2?.83:1);
    return piece('strand-'+i,[x*s,y,z*q],[
      soft(tint,0,-l*.17,0,.074,l*.43,.078),
      soft(tint,s*.037,-l*.47,q*.023,.069,l*.33,.064,0,0,s*.22),
      round(tip,s*.079,-l*.68,q*.045,.095,l*.26,.087,0,0,s*.29)
    ],shape,s,a);
  });
}
function sunskink(){
  const fur=0xf0a656,rust=0xa84333,dark=0x63302c;
  return {pen:1.04,carry:.75,pace:1.35,flap:1.9,style:'crawl',pieces:[
    head([0,.315,.47],[rock(fur,0,0,0,.43,.27,.39),soft(0xffcf82,0,-.071,.188,.31,.112,.23),
      soft(dark,0,-.023,.294,.10,.045,.054),...faceEyes(.109,.041,.163,.82)]),
    body([0,.285,-.092],[soft(rust,0,0,0,.43,.28,.84),rock(fur,0,.098,-.04,.45,.18,.77),
      soft(0xffc475,0,-.073,.155,.34,.12,.43),
      ...[-.27,-.11,.05,.22].map((z,i)=>ramp(i%2?dark:0xf4cb77,0,.184,z,.14,.13,.145,0,i%2?Math.PI:0))]),
    tail([0,.275,-.48],[rock(rust,0,-.024,-.183,.25,.195,.49),
      rock(fur,.07,-.046,-.39,.19,.15,.45,0,-.25),cone(dark,.144,-.056,-.59,.115,.22,.104,-PI/2)]),
    ...feet(.205,[.26,-.37],.21,rust,dark,{width:.155,height:.185,length:.25,spread:.095})
  ]};
}
function craterbeetle(){
  const shell=0x354968,metal=0xa45843,trim=0xebad5b,dark=0x292639;
  return {pen:1.15,carry:.76,pace:1.52,flap:1.5,style:'scuttle',pieces:[
    head([0,.27,.395],[rock(dark,0,0,0,.36,.25,.29),...faceEyes(.12,.052,.13,.85,0xf6b551),
      ...sides.map(s=>cone(metal,s*.102,.235,.047,.09,.33,.109,.42,0,-s*.36))]),
    body([0,.352,-.05],[soft(dark,0,-.102,0,.66,.29,.80),dome(shell,0,-.026,0,.77,.71,.99),
      rock(metal,0,.18,.24,.63,.24,.30),soft(trim,0,.303,-.014,.055,.043,.66),
      ...sides.flatMap(s=>[-.23,.02].map(z=>plate(0x677c99,s*.23,.247,z,.175,.094,.21,0,0,-s*.28)))]),
    ...feet(.269,[.29,-.01,-.33],.20,metal,dark,{width:.13,height:.19,length:.23,spread:.12})
  ]};
}
function mistmoth(){
  const cream=0xf0efcc,mint=0x91cfbd,pink=0xb36a87,dark=0x4d464d;
  return {pen:1.03,carry:.71,pace:.87,flap:3.26,style:'flit',pieces:[
    head([0,.672,.24],[round(cream,0,0,0,.30,.286,.28),...faceEyes(.082,.010,.12,.80),
      ...sides.map(s=>cone(dark,s*.075,.247,0,.063,.34,.062,-.35,0,-s*.24))]),
    body([0,.499,-.09],[round(pink,0,0,0,.325,.45,.65),round(cream,0,.065,.028,.28,.34,.48),
      rock(mint,0,-.067,-.283,.21,.23,.43)]),
    ...sides.map(s=>piece('wing-'+s,[s*.125,.555,0],[
      rock(cream,s*.39,.091,.022,.91,.20,.72,0,s*.25,-s*.10),
      cone(mint,s*.54,.047,-.224,.47,.79,.147,0,0,-s*PI/2),
      plate(pink,s*.35,.19,.127,.258,.056,.26,0,s*.14,-s*.12),peg(mint,s*.537,.164,.05,.10,.043,.10)
    ],'wing',s,s*.22)),
    ...feet(.109,[.14,-.27],.315,pink,dark,{width:.060,height:.13,length:.12})
  ]};
}
function cloudslug(){
  const lilac=0xc58ec3,skirt=0xf1bdc6,cap=0x8c6398,pearl=0xffe6c6;
  return {pen:1.14,carry:.75,pace:.56,flap:1.2,style:'ooze',pieces:[
    head([0,.42,.413],[soft(lilac,0,-.06,0,.53,.42,.48),round(pearl,0,-.137,.202,.36,.18,.15),...faceEyes(.136,-.013,.191,.72)]),
    body([0,.32,-.135],[soft(skirt,0,-.17,0,.67,.24,1.05),round(lilac,0,0,0,.61,.51,1.10),
      round(cap,0,.153,-.18,.54,.35,.72),...[-.26,-.03,.22].map((z,i)=>ramp(pearl,(i-1)*.142,.278,z,.13,.12,.15,0,(i-1)*.12))]),
    ...sides.map(s=>piece('stalk-'+s,[s*.172,.55,.47],[
      rod(skirt,s*.023,.12,.018,.081,.29,.094,.1,0,-s*.24),round(pearl,s*.05,.267,.035,.133,.127,.13),
      round(eyes,s*.05,.267,.095,.075,.075,.035)
    ],'stalk',s)),
    tail([0,.156,-.46],[round(lilac,0,0,-.173,.40,.22,.45)])
  ]};
}
function redpanda(){
  const rust=0xba542f,red=0xe18552,cream=0xffe1b5,dark=0x44333a;
  return {pen:1.03,carry:.72,pace:1.12,flap:1.6,style:'groom',pieces:[
    head([0,.756,.294],[soft(red,0,0,0,.56,.47,.423),
      ...sides.flatMap(s=>[round(rust,s*.229,.193,-.018,.229,.256,.19),round(cream,s*.241,.228,.045,.126,.14,.071),
        ramp(cream,s*.191,-.052,.168,.276,.218,.193,.18,0,-s*.16)]),
      round(cream,0,-.137,.205,.315,.175,.21),soft(dark,0,-.090,.294,.091,.051,.056),...faceEyes(.126,.04,.203,.9)]),
    body([0,.455,-.108],[soft(dark,0,0,0,.58,.54,.70),rock(rust,0,.139,-.086,.57,.324,.79),
      soft(red,0,-.025,.199,.47,.34,.341)]),
    tail([0,.408,-.404],[round(rust,0,.003,-.216,.308,.304,.63),
      plate(cream,.019,.005,-.289,.322,.316,.145,.05),round(dark,-.014,.029,-.445,.300,.289,.218),
      round(red,-.035,.059,-.547,.23,.256,.25),round(cream,-.040,.071,-.64,.173,.181,.14)]),
    ...feet(.185,[.252,-.33],.287,dark,dark,{width:.185,height:.25,length:.24})
  ]};
}
function treefrog(){
  const lime=0x8bd56b,green=0x3eaa64,belly=0xd6e894,iris=0xffcf56;
  return {pen:1.24,carry:.77,pace:1.57,flap:2.1,style:'croak',pieces:[
    head([0,.451,.329],[round(lime,0,0,0,.69,.32,.49),round(belly,0,-.105,.161,.51,.183,.22),
      ...sides.flatMap(s=>[round(green,s*.233,.122,.11,.247,.25,.22),plate(0x2d844e,s*.233,.129,.179,.172,.177,.084),round(iris,s*.233,.146,.217,.149,.174,.102),
        soft(eyes,s*.233,.150,.264,.052,.120,.034)])]),
    body([0,.345,-.15],[round(green,0,0,0,.57,.47,.77),rock(lime,0,.162,-.06,.48,.203,.55),
      ...sides.map(s=>rock(0x227062,s*.178,.196,-.07,.145,.096,.21))]),
    ...sides.map(s=>piece('knee-'+s,[s*.26,.233,-.286],[
      round(lime,s*.143,.047,-.013,.431,.32,.385),soft(green,s*.229,-.105,.131,.28,.17,.265),
      ...[-.075,0,.075].map(dx=>round(belly,s*.279+dx,-.175,.240,.094,.070,.139))
    ],'foot',s,s*PI*.5)),
    ...feet(.219,[.262],.213,green,belly,{width:.121,height:.178,length:.23,spread:.027})
  ]};
}
function stormray(){
  const navy=0x404c78,steel=0x809ed2,sunset=0xf09a69,dark=0x273253;
  return {pen:.96,carry:.65,pace:1.1,flap:1.69,style:'glide',pieces:[
    head([0,.629,.329],[rock(navy,0,0,0,.49,.224,.44),rock(steel,0,-.053,.17,.43,.117,.23),
      ...faceEyes(.166,.025,.181,.74,0xeca857)]),
    body([0,.552,-.038],[round(navy,0,0,0,.71,.309,.95),rock(steel,0,.071,-.052,.49,.20,.73),
      rock(dark,0,-.119,-.093,.326,.126,.58)]),
    ...wings(.226,.557,-.036,navy,sunset,.91,.69,'wing',.19),
    tail([0,.504,-.443],[rock(steel,0,.023,-.213,.217,.132,.57),
      cone(dark,0,.051,-.545,.112,.34,.102,-PI/2),rock(sunset,0,.039,-.547,.117,.083,.194)])
  ]};
}
function jetjelly(){
  const plum=0xab79d0,pink=0xe1b2e2,cyan=0x9de7ef,deep=0x655994;
  return {pen:1.12,carry:.73,pace:.86,flap:1.55,style:'pulsate',pieces:[
    body([0,.644,0],[round(deep,0,-.051,0,.65,.41,.69),dome(plum,0,-.044,0,.83,.62,.85),
      round(pink,0,.20,.013,.47,.164,.49),round(cyan,0,-.183,0,.61,.102,.63),
      ...faceEyes(.129,-.045,.316,.82)]),
    ...strands(6,.241,.494,.243,pink,cyan,.53)
  ]};
}
function ringfin(){
  const gold=0xe29d49,honey=0xf5c985,copper=0x9e5149,ivory=0xffe7ac;
  return {pen:1.06,carry:.70,pace:1.19,flap:2.63,style:'dart',pieces:[
    head([0,.65,.394],[round(honey,0,0,0,.376,.39,.39),round(ivory,0,-.07,.151,.30,.167,.20),
      ...faceEyes(.126,.044,.181,.84,0x664240)]),
    body([0,.593,-.042],[round(gold,0,0,0,.48,.56,.80),round(ivory,0,-.157,.056,.355,.270,.64),
      plate(copper,0,.015,-.214,.494,.570,.191),round(honey,0,.017,-.282,.432,.471,.106),
      cone(copper,0,.316,-.071,.13,.31,.40,0,PI/6,-.13)]),
    ...wings(.14,.46,.045,copper,honey,.35,.38,'wing',.10),
    tail([0,.611,-.389],[round(copper,0,.005,-.12,.267,.263,.43),
      cone(gold,0,.141,-.334,.16,.34,.38,-.50),cone(gold,0,-.136,-.328,.16,.31,.37,-2.62),
      round(honey,0,.017,-.370,.154,.413,.18)],'fish-tail')
  ]};
}
function hazecrab(){
  const sand=0xd6a675,cream=0xf4ce9d,red=0xbd6e55,dark=0x6a483d;
  return {pen:1.02,carry:.68,pace:1.50,flap:1.7,style:'side',pieces:[
    head([0,.371,.342],[round(red,0,-.004,0,.39,.23,.255),
      ...sides.flatMap(s=>[rod(cream,s*.135,.157,.048,.077,.28,.080,0,0,-s*.15),
        round(dark,s*.156,.285,.054,.15,.139,.135),round(shine,s*.157,.304,.109,.058,.068,.035)])]),
    body([0,.339,-.068],[soft(dark,0,-.105,0,.76,.222,.57),rock(sand,0,.01,0,1.0,.48,.72),
      dome(cream,0,.035,-.054,.899,.54,.7),rock(red,0,.225,.124,.43,.144,.23)]),
    ...sides.map(s=>piece('claw-'+s,[s*.37,.299,.195],[
      soft(red,s*.114,-.013,.116,.216,.13,.31,0,s*.32),
      rock(sand,s*.239,.02,.254,.32,.24,.28),cone(red,s*.308,.049,.35,.117,.257,.144,1.11,0,-s*.44),
      cone(cream,s*.185,.058,.365,.105,.214,.137,1.33,0,s*.37)
    ],'claw',s,s*.65)),
    ...feet(.359,[.219,-.049,-.282],.202,red,dark,{width:.13,height:.175,length:.21,spread:.113})
  ]};
}
function kiteray(){
  const aqua=0x76bdbe,white=0xe3f5da,blue=0x5280a8,bold=0x8cdabb;
  return {pen:.98,carry:.65,pace:.96,flap:2.44,style:'flutter',pieces:[
    head([0,.674,.229],[rock(aqua,0,0,0,.398,.36,.37),round(white,0,-.076,.12,.302,.23,.16),
      ...faceEyes(.112,.034,.176,.77,blue)]),
    body([0,.602,-.08],[rock(blue,0,0,0,.41,.439,.66),round(aqua,0,.033,.026,.29,.467,.49),
      rock(white,0,-.091,.02,.205,.287,.44),cone(bold,0,.241,-.145,.147,.31,.23,0,PI/6)]),
    ...sides.map(s=>piece('kite-sail-'+s,[s*.153,.638,-.019],[
      rock(aqua,s*.392,.186,-.045,.89,.55,.45,0,.16*s,-.30*s),
      cone(white,s*.338,.206,.139,.287,.752,.115,.32,0,-s*1.22),
      rock(blue,s*.582,.27,-.155,.259,.126,.212,0,0,-s*.45)
    ],'wing',s,s*.51)),
    ...sides.map(s=>piece('ribbon-'+s,[s*.087,.583,-.341],[
      soft(blue,s*.013,0,-.145,.079,.077,.346,0,s*.10),
      rock(aqua,s*.041,.053,-.416,.137,.087,.421,0,-s*.18),
      cone(white,s*.087,.065,-.584,.094,.239,.088,-PI/2,0,s*.18)
    ],'ribbon',s,s*1.1))
  ]};
}
function frostshrimp(){
  const aqua=0x78b5c5,ice=0xd2f6ec,royal=0x4e789f,dark=0x354467;
  return {pen:1.15,carry:.74,pace:1.24,flap:2.35,style:'curl',pieces:[
    head([0,.522,.363],[rock(ice,0,0,0,.353,.296,.36),cone(royal,0,-.014,.198,.164,.27,.123,1.59),
      ...faceEyes(.124,.032,.148,.91,dark)]),
    body([0,.498,-.035],[round(aqua,0,0,0,.431,.432,.62),rock(ice,0,.158,-.074,.44,.261,.465),
      round(royal,0,-.095,-.074,.424,.211,.427)]),
    tail([0,.462,-.29],[round(aqua,0,-.033,-.131,.327,.313,.39),
      round(royal,0,-.132,-.286,.285,.27,.303),round(ice,0,-.237,-.328,.261,.205,.262),
      ...sides.map(s=>cone(ice,s*.112,-.222,-.373,.144,.245,.19,-.68,0,-s*.74))],'shrimp-tail'),
    ...sides.map(s=>piece('antenna-'+s,[s*.12,.653,.395],[
      rod(ice,s*.12,.104,.09,.043,.333,.053,.33,0,-s*.64),
      rod(aqua,s*.205,.226,.183,.035,.28,.046,.73,0,-s*.75)
    ],'stalk',s,s*.6)),
    ...feet(.178,[.22,-.027,-.224],.322,royal,ice,{width:.078,height:.34,length:.14,spread:.044})
  ]};
}
function deepwhale(){
  const hide=0x4267a4,light=0x8cbdc3,ink=0x273757,cream=0xd5e5e3;
  return {pen:.98,carry:.70,pace:.72,flap:1.22,style:'glide',pieces:[
    head([0,.625,.323],[round(hide,0,0,.075,.69,.463,.607),
      round(light,0,-.152,.152,.592,.243,.439),...faceEyes(.228,.015,.32,.74,ink),
      soft(ink,0,-.098,.361,.247,.024,.024)]),
    body([0,.603,-.075],[round(hide,0,0,0,.71,.55,.90),round(light,0,-.156,-.055,.622,.292,.731),
      rock(ink,0,.291,-.223,.235,.282,.263)]),
    ...wings(.24,.509,.131,hide,cream,.46,.37,'wing',.12),
    tail([0,.582,-.443],[round(hide,0,.027,-.183,.30,.277,.53),
      ...sides.map(s=>round(hide,s*.23,.035,-.439,.49,.107,.342,0,-s*.30,-s*.14)),
      round(light,0,.084,-.472,.256,.058,.19)],'whale-tail')
  ]};
}
function lanternsquid(){
  const indigo=0x526fa6,sea=0x92c0c9,flare=0xffb76a,blue=0x2d3e6e;
  return {pen:1.04,carry:.72,pace:1.07,flap:1.91,style:'pulsate',pieces:[
    head([0,.497,.13],[round(sea,0,0,0,.456,.312,.418),
      ...faceEyes(.132,.01,.183,1.1,blue),soft(flare,0,-.081,.208,.107,.074,.071)]),
    body([0,.684,-.142],[round(indigo,0,0,0,.505,.61,.69),
      cone(blue,0,.267,-.14,.49,.44,.562,-.30),
      rock(sea,0,.14,.136,.284,.37,.229),...sides.map(s=>rock(flare,s*.188,.112,.128,.097,.119,.105))]),
    ...strands(8,.214,.451,.223,indigo,flare,.54),
    ...wings(.197,.698,-.185,indigo,sea,.392,.302,'wing',.09)
  ]};
}

const recipes=Object.freeze({
  'mercury-sunskink':sunskink,'mercury-craterbeetle':craterbeetle,
  'venus-mistmoth':mistmoth,'venus-cloudslug':cloudslug,
  'earth-redpanda':redpanda,'earth-treefrog':treefrog,
  'jupiter-stormray':stormray,'jupiter-jetjelly':jetjelly,
  'saturn-ringfin':ringfin,'saturn-hazecrab':hazecrab,
  'uranus-kiteray':kiteray,'uranus-frostshrimp':frostshrimp,
  'neptune-deepwhale':deepwhale,'neptune-lanternsquid':lanternsquid
});
export const PLANET_CREATURE_IDS=Object.freeze([...Object.keys(recipes),...EXO_CREATURE_IDS]);
export const isPlanetCreature=species=>typeof species==='string'&&(Object.hasOwn(recipes,species)||isExoCreature(species));
const cache=new Map();
function template(species){
  if(!cache.has(species)){
    const exo=isExoCreature(species);
    const definition=exo?createExoCreatureRecipe(species):recipes[species]();
    definition.pieces=definition.pieces.map(({parts,...joint})=>({...joint,geo:buildFaunaBatch(parts,joint.name,species)}));
    if(exo){
      // Bake actual support height, not the recipe's approximate leg length.
      // The unscaled neutral pose and all view contexts share the same root.
      const below=Math.min(...definition.pieces.map(joint=>joint.at[1]+joint.geo.boundingBox.min.y));
      for(const joint of definition.pieces)joint.at=[joint.at[0],joint.at[1]-below,joint.at[2]];
    }
    cache.set(species,definition);
  }
  return cache.get(species);
}
function seedPhase(seed){
  let h=2166136261;
  for(const char of String(seed??0))h=Math.imul(h^char.charCodeAt(0),16777619);
  return (h>>>0)/4294967296*TAU;
}
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
function ease(node,home,k,x,y,z,rx,ry,rz){
  node.position.x+=(home.x+x-node.position.x)*k;
  node.position.y+=(home.y+y-node.position.y)*k;
  node.position.z+=(home.z+z-node.position.z)*k;
  node.rotation.x+=(rx-node.rotation.x)*k;
  node.rotation.y+=(ry-node.rotation.y)*k;
  node.rotation.z+=(rz-node.rotation.z)*k;
}

export function createPlanetCreature(species,seed=0){
  if(!isPlanetCreature(species))throw new Error('Unknown planet creature');
  const definition=template(species),{style,pen,carry,pace,flap}=definition;
  const skin=faunaMaterial();
  const root=new T.Group();root.name=species;
  const joints=definition.pieces.map(({name,at,kind,side,phase,geo})=>{
    const mesh=new T.Mesh(geo,skin);
    mesh.name='planet-creature-'+name;mesh.position.set(...at);root.add(mesh);
    return {mesh,home:mesh.position.clone(),kind,side,phase};
  });
  const torso=joints.find(joint=>joint.mesh.name==='planet-creature-body');
  const anchor=torso.home.clone(),face=joints.find(joint=>joint.kind==='head')?.home??anchor;
  const xWidth=['glide','flit','flutter'].includes(style) ? .33 : style==='side' ? .40 : .22;
  root.userData={
    species,penScale:pen,carryScale:carry,
    carryOffset:[0,.29-anchor.y*carry,.19-anchor.z*carry],
    revealRoot:true,
    revealPoints:[[face.x,face.y,face.z+.12],[anchor.x-xWidth,anchor.y+.07,anchor.z],
      [anchor.x+xWidth,anchor.y+.07,anchor.z],[anchor.x,anchor.y+.23,anchor.z],[anchor.x,anchor.y-.13,anchor.z+.16]]
  };
  if(definition.float!==undefined)root.userData.habitatFloat=definition.float;
  const variation=seedPhase(seed);
  let clock=0;
  const gait=createToyStride(variation/TAU),foot={};
  function update(dt,{moving=false,speed=0,idle='rest',idleElapsed=0}={}){
    dt=visualTime(dt);clock+=dt;
    const gain=poseAlpha(dt,12);
    gait.step(dt,moving?T.MathUtils.clamp(finite(speed)/.86,.23,1):0,pace,.62);
    const drive=gait.drive,stride=gait.cycle*TAU;
    const t=Math.max(0,finite(idleElapsed)),fade=moving?0:T.MathUtils.smoothstep(t,0,.55);
    const wave=Math.sin(clock*2.35+variation),slow=Math.sin(t*1.34+variation)*fade;
    const flick=Math.sin(t*4.4+variation)*fade;
    const accentCycle=(t+(variation/TAU)*.43)%2.06;
    const accent=latentPulse(accentCycle,.73,.41)*fade;
    const poseBias=idle==='look'||idle==='listen'?1.15:idle==='sniff'||idle==='groom'?1.26:1;
    const airborne=style==='glide'||style==='flit'||style==='flutter'||style==='dart'||style==='pulsate';
    for(const {mesh,home,kind,side,phase} of joints){
      const step=Math.sin(stride+phase)*drive;
      let x=0,y=0,z=0,rx=0,ry=0,rz=0;
      if(mesh===torso.mesh){
        // Molded torso stays centered and rigid; fins, throat and tail sell the effort.
        rz=step*.042+wave*(style==='glide'?.027:.012);
        rx=step*.035+(style==='pulsate'?.025*wave:0);
      }else if(kind==='head'){
        y=airborne?.014*wave:Math.abs(step)*.031;
        if(style==='crawl'){rx=.18*Math.max(0,flick)*poseBias;z=.036*flick;}
        else if(style==='ooze'){z=.103*slow;y=.034*slow;ry=.17*slow;}
        else if(style==='croak'){y+=.053*accent;rx=-.15*accent+.042*slow;ry=.15*slow;}
        else if(style==='groom'){rx=.17*Math.max(0,flick);ry=.23*slow;}
        else if(style==='side'||style==='scuttle'){ry=.18*slow;rx=.09*flick;}
        else{rx=.066*flick;ry=.10*slow;}
      }else if(kind==='foot'){
        const row=home.z>.12?0:home.z<-.12?2:1,delay=style==='scuttle'?row*.18:style==='side'?row*.12:row*.025;
        sampleToyStep(foot,gait.cycle+phase/TAU+delay,style==='side'?.73:style==='croak'?.52:.64);
        y=foot.lift*drive*(style==='croak'?.135:style==='scuttle'?.073:.086);
        z=foot.reach*drive*(style==='side'?.036:.082);
        rx=-foot.roll*drive*.51;rz=style==='side'?side*foot.roll*drive*.39:side*step*.084;
        if(style==='side')x=foot.reach*drive*.091;
        if(style==='groom'&&side<0&&home.z>0){
          const grooming=.14*Math.max(0,flick)*poseBias;
          y+=grooming;z+=.42*grooming;rx-=grooming*2.3;
        }
      }else if(kind==='wing'){
        const angle=clock*TAU*flap+phase+variation+side*.11;
        const wing=Math.sin(angle)+.14*Math.sin(angle*2-.65);
        const amplitude=(style==='flit'?.36:style==='flutter'?.31:style==='dart'?.22:.18)*(.69+.31*drive);
        rz=side*wing*amplitude;ry=side*Math.sin(angle-.39)*.105;rx=Math.sin(angle-.27)*.11;
      }else if(kind==='claw'){
        const claw=Math.max(0,Math.sin(clock*3.3+phase+variation))*(moving?.90:fade);
        ry=side*claw*.44;rx=-claw*.31;y=claw*.078;
      }else if(kind==='stalk'){
        rx=flick*.18;rz=side*slow*.24;y=flick*.027;
      }else if(kind==='tentacle'){
        const angle=clock*TAU*flap*.66+phase+variation;
        const curl=Math.sin(angle),recovery=Math.sin(angle-.49);
        rx=.29*curl;rz=.21*side*recovery;y=.025*recovery;z=.018*curl;
      }else if(kind==='ribbon'){
        ry=.32*Math.sin(clock*4.9+phase+variation);rx=.19*Math.cos(clock*3.6+phase);
      }else if(kind==='whale-tail'){
        rx=.34*Math.sin(clock*TAU*.69+variation)*(moving?1:.63);ry=.06*slow;
      }else if(kind==='fish-tail'){
        ry=.40*Math.sin(clock*TAU*1.22+variation)*(moving?1:.69);rx=.065*flick;
      }else if(kind==='shrimp-tail'){
        rx=.33*Math.max(0,flick)+.27*Math.max(0,step);y=.052*Math.max(0,flick+step);
      }else if(kind==='tail'){
        ry=.27*Math.sin(stride-.51)*drive+.19*slow;rx=.10*wave;rz=.06*Math.sin(clock*2.35+variation-.34);
      }
      ease(mesh,home,gain,x,y,z,rx,ry,rz);
    }
  }
  return {root,anchor,update};
}
