import { EXO_SPECIES } from './exo-catalog.js';

const PI=Math.PI,TAU=PI*2,sides=[-1,1];
const shellInk=0x203045,eyeInk=0x161b2c,eyeSpark=0xfff6df;
const archetypeColors=[
  [0xc75a41,0xffd095,0x443354],[0x3e9ba8,0xe7dcb0,0x354374],
  [0x9b7ac4,0xffe6c6,0x53668f],[0xe2a843,0xffe9ad,0x814740],
  [0x4ca998,0xc3ebbe,0x3a537d],[0x668cd1,0xf5c9e8,0x433d76],
  [0xce735a,0xffd58f,0x435477],[0xa374b8,0xb7e2ee,0x4b426e],
  [0x758c49,0xeeebb5,0x3b675f],[0xc8869b,0xf3d9ac,0x725b92],
  [0xd17846,0xffeac4,0x64527a],[0x49a0bd,0xffd7a4,0x354683],
];
const part=(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>[shape,color,x,y,z,w,h,d,rx,ry,rz];
const tile=(...a)=>part('tile',...a),mold=(...a)=>part('smooth',...a),keel=(...a)=>part('keel',...a);
const slope=(...a)=>part('slope',...a),shell=(...a)=>part('shell',...a),fin=(...a)=>part('fin',...a);
const pin=(...a)=>part('pin',...a),peg=(...a)=>part('stud',...a),eye=(...a)=>part('eye',...a);
const joint=(name,at,parts,kind='still',side=0,phase=0)=>({name,at,parts,kind,side,phase});
const body=(at,parts)=>joint('body',at,parts);
const head=(at,parts)=>joint('head',at,parts,'head');

function hashId(id){
  let h=2166136261;
  for(const char of id)h=Math.imul(h^char.charCodeAt(0),16777619);
  return h>>>0;
}
function profile(species){
  let h=hashId(species.id);
  const next=()=>((h=Math.imul(h,1664525)+1013904223>>>0)/4294967296);
  const colors=Array.isArray(species.palette)&&species.palette.length>=3&&
    species.palette.slice(0,3).every(c=>Number.isSafeInteger(c)&&c>=0&&c<=0xffffff)
    ?species.palette:archetypeColors[Math.floor(next()*archetypeColors.length)];
  const [ink,light,trim]=colors;
  return {ink,light,trim,shape:.87+next()*.31,stretch:.88+next()*.32,flair:.73+next()*.49,
    ribs:2+Math.floor(next()*4),tips:2+Math.floor(next()*3),asym:next()<.5?-1:1,pace:.85+next()*.31,
    flap:.9+next()*.33};
}
function visage(x,y,z,scale,p,odd=false){
  const marks=sides.flatMap(s=>[
    eye(p.trim,s*x,y,z,.097*scale,.114*scale,.036*scale,0,s*.14),
    eye(eyeInk,s*x,y,z+.016*scale,.073*scale,.086*scale,.027*scale,0,s*.14),
    eye(eyeSpark,s*x-.017*scale,y+.022*scale,z+.032*scale,.025*scale,.025*scale,.014*scale),
  ]);
  if(odd)marks.push(eye(p.light,0,y+.105*scale,z-.012*scale,.061*scale,.050*scale,.031*scale));
  return marks;
}
function feet(xs,zs,y,p,{width=.16,height=.25,reach=.28,spread=.08}={}){
  return sides.flatMap(s=>zs.map((z,i)=>joint('foot-'+s+'-'+i,[s*xs,y,z],[
    mold(p.trim,s*spread*.30,-height*.30,.008,width,height*.74,reach*.69,0,0,s*.16),
    keel(p.ink,s*spread*.67,-height*.57,.040,width*.97,height*.46,reach*.91,0,-s*.10),
    tile(p.light,s*spread*.70,-height*.63,.108,width*.73,height*.19,reach*.38),
    pin(shellInk,s*width*.36,-height*.12,.008,width*.39,width*.27,width*.41,0,0,PI/2),
  ],'foot',s,(i+s*.5)*PI)));
}
function horns(x,y,z,p,len,width=.084){
  return sides.map(s=>joint('whisker-'+s,[s*x,y,z],[
    fin(p.trim,s*width*.18,len*.39,0,width,len,.10,-.31,0,-s*.22),
    mold(p.light,s*width*.30,len*.78,.024,width*.72,len*.30,.09),
  ],'stalk',s,s*.38));
}
function wings(x,y,z,p,span,depth,height=.14){
  return sides.map(s=>joint('wing-'+s,[s*x,y,z],[
    pin(p.trim,s*.03,0,0,.19,.075,.19),
    fin(p.ink,s*span*.40,0,-.013,depth,span,height,0,s*.11,-s*PI/2),
    keel(p.light,s*span*.67,.056,-depth*.12,span*.50,height*.60,depth*.34,0,s*.27),
    tile(p.trim,s*span*.36,.063,depth*.12,span*.37,height*.55,depth*.36,0,-s*.29),
    ...(p.ribs>3?[tile(p.light,s*span*.53,.072,-depth*.19,span*.20,.042,depth*.17,0,s*.16)]:[]),
  ],'wing',s,s*.37));
}
function plating(w,d,y,p){
  return Array.from({length:p.ribs},(_,i)=>{
    const z=(i-(p.ribs-1)/2)*d/(p.ribs+1);
    return slope(i%2?p.trim:p.light,p.asym*(i%2?.055:-.043),y,z,w*(i%2?.34:.24),.076,d*.19,.07,(i%2?PI:0),p.asym*.095);
  });
}
function tail(at,p,span,kind='tail'){
  return joint('tail',at,[
    keel(p.ink,0,-.015,-span*.22,.24,.21,span*.62,.12),
    mold(p.trim,p.asym*.075,-.028,-span*.53,.19,.17,span*.57,0,-p.asym*.23),
    fin(p.light,p.asym*.123,-.034,-span*.84,.16,.18,span*.34,PI/4,-p.asym*.15),
  ],kind);
}
function crawler(p){
  const x=p.shape,z=p.stretch;
  return ['crawl',1.06,.75,1.30,1.7,0,[
    body([0,.33,-.105],[keel(p.ink,0,0,0,.48*x,.37,.87*z),mold(p.light,0,-.104,.126,.42*x,.16,.53),...plating(.52*x,.66*z,.177,p)]),
    head([0,.34,.421*z],[keel(p.trim,0,0,0,.47*x,.30,.34),slope(p.ink,0,.105,-.051,.34,.14,.29),
      mold(p.light,0,-.083,.165,.31,.16,.23),tile(shellInk,0,-.041,.275,.11,.050,.036),...visage(.113,.041,.163,.85,p)]),
    ...feet(.207*x,[.229,-.36*z],.225,p,{width:.147,height:.235,reach:.287,spread:.13}),
    tail([0,.306,-.49*z],p,.69*p.flair),
  ]];
}
function carapace(p){
  const z=p.stretch,x=p.shape,width=.82*x;
  return ['scuttle',1.08,.72,1.57,1.47,0,[
    body([0,.413,-.07],[mold(p.ink,0,0,0,width,.47,.86*z),shell(p.trim,0,.093,-.061,width*1.10,.60,.92*z),
      tile(p.light,0,.372,-.087,.064,.043,.56*z),
      ...sides.flatMap(s=>plating(width*.72,.76*z,.305,p).map((part,i)=>{const a=part.slice();a[2]=s*width*(.23+(i%2)*.041);a[10]=s*.24;return a;}))]),
    head([0,.312,.432*z],[mold(p.trim,0,0,0,.325,.28,.29),keel(p.ink,0,.047,.107,.24,.13,.20),...visage(.113,.036,.128,.85,p,true)]),
    ...horns(.106,.438,.459*z,p,.34*p.flair),
    ...feet(.278*x,[.29,.032,-.30*z],.24,p,{width:.137,height:.255,reach:.245,spread:.12}),
  ]];
}
function hound(p){
  const x=p.shape,z=p.stretch;
  return ['groom',.96,.69,1.13,1.65,0,[
    body([0,.57,-.109],[mold(p.ink,0,0,0,.52*x,.53,.73*z),keel(p.trim,0,.154,-.089,.53*x,.29,.69*z),
      slope(p.light,0,-.068,.212,.43*x,.24,.336,.13),...plating(.45*x,.60,.25,p)]),
    head([0,.808,.349*z],[keel(p.ink,0,0,0,.49*x,.42,.415),mold(p.light,0,-.099,.192,.33,.195,.30),
      eye(eyeInk,0,-.061,.333,.105,.068,.061),...visage(.121,.047,.197,.96,p)]),
    ...horns(.169,.949,.314*z,p,.47*p.flair,.156),
    ...feet(.174*x,[.253,-.331*z],.38,p,{width:.186,height:.43,reach:.292,spread:.069}),
    tail([0,.55,-.447*z],p,.62*p.flair),
  ]];
}
function hopper(p){
  const w=p.shape,z=p.stretch;
  return ['croak',1.09,.73,1.49,1.83,0,[
    body([0,.425,-.15],[mold(p.ink,0,0,0,.75*w,.54,.67*z),shell(p.trim,0,.107,-.118,.71*w,.37,.65*z),
      slope(p.light,0,-.043,.219,.55,.215,.255,.17),...plating(.51,.54,.282,p)]),
    head([0,.596,.276*z],[mold(p.ink,0,0,0,.67*w,.36,.43),
      ...sides.map(s=>mold(p.trim,s*.227*w,.124,.050,.24,.22,.21)),
      tile(p.light,0,-.089,.198,.39,.100,.18),...visage(.207*w,.086,.165,1.09,p)]),
    ...feet(.22,[.254],.22,p,{width:.205,height:.228,reach:.33,spread:.091}),
    ...feet(.245,[-.37*z],.30,p,{width:.252,height:.337,reach:.441,spread:.132}),
  ]];
}
function manta(p){
  const w=p.shape,z=p.stretch;
  return ['glide',1,.67,.95,1.98,.17,[
    body([0,.56,-.11],[keel(p.ink,0,0,0,.56*w,.38,.77*z),slope(p.light,0,-.091,.127,.48,.19,.56),
      ...plating(.45,.58,.174,p)]),
    head([0,.612,.321*z],[keel(p.trim,0,0,0,.52,.265,.36),mold(p.light,0,-.066,.146,.41,.13,.18),
      ...visage(.159,.033,.157,.84,p)]),
    ...wings(.206,.517,-.077,p,.81*w,.75*z,.155),
    tail([0,.534,-.446*z],p,.83*p.flair,'ribbon'),
  ]];
}
function puffer(p){
  const w=p.shape,z=p.stretch;
  const fins=Array.from({length:p.ribs+3},(_,i)=>{
    const a=TAU*i/(p.ribs+3);
    return fin(i%2?p.light:p.trim,Math.cos(a)*.37*w,Math.sin(a)*.36,.018,.112,.265*p.flair,.130,0,0,a-PI*.5);
  });
  return ['pulsate',.92,.68,.78,1.62,.12,[
    body([0,.571,-.068],[mold(p.ink,0,0,0,.80*w,.72,.74*z),shell(p.trim,0,.083,-.048,.76*w,.56,.67*z),...fins]),
    head([0,.576,.322*z],[mold(p.trim,0,0,0,.46,.39,.35),mold(p.light,0,-.057,.162,.29,.15,.19),
      pin(shellInk,0,-.067,.229,.101,.060,.094,PI/2),...visage(.127,.049,.150,.95,p,p.asym<0)]),
    ...wings(.323*w,.482,-.15,p,.37,.39,.121),
    tail([0,.515,-.42*z],p,.39,'fish-tail'),
  ]];
}
function wing(p){
  const w=p.shape,z=p.stretch;
  return ['flutter',.94,.67,.88,2.95,.21,[
    body([0,.606,-.108],[mold(p.ink,0,0,0,.43,.48,.67*z),keel(p.trim,0,-.075,-.16,.33,.30,.51),
      ...plating(.56,.53,.204,p)]),
    head([0,.751,.263*z],[mold(p.light,0,0,0,.35,.30,.32),keel(p.trim,0,-.054,.143,.27,.15,.19),
      ...visage(.108,.047,.145,.92,p,p.asym>0)]),
    ...horns(.086,.851,.235*z,p,.327*p.flair,.073),
    ...wings(.169,.642,-.023,p,.91*w,.76*z,.127),
    ...feet(.122,[.138,-.239*z],.413,p,{width:.073,height:.19,reach:.124,spread:.037}),
  ]];
}
function jelly(p){
  const w=p.shape,z=p.stretch;
  const tether=Array.from({length:p.ribs+4},(_,i)=>{
    const a=i*TAU/(p.ribs+4),x=Math.cos(a),q=Math.sin(a),l=(i%2?.44:.55)*p.flair;
    return joint('strand-'+i,[x*.263*w,.516,q*.249*z-.069],[
      pin(p.trim,0,-.053,0,.126,.104,.118),mold(p.ink,x*.034,-l*.34,q*.037,.088,l*.49,.090),
      keel(p.light,x*.055,-l*.67,q*.062,.104,l*.36,.109),peg(p.light,x*.073,-l*.84,q*.068,.083,.061,.084),
    ],'tentacle',x,a);
  });
  return ['pulsate',.93,.67,.74,2.02,.16,[
    body([0,.76,-.069],[mold(p.ink,0,-.026,0,.68*w,.43,.66*z),shell(p.trim,0,.055,0,.88*w,.55,.79*z),
      pin(p.light,0,-.151,0,.75*w,.076,.72*z),...plating(.66,.62,.244,p)]),
    head([0,.65,.31*z],[mold(p.trim,0,0,0,.42,.272,.27),tile(p.light,0,-.084,.119,.289,.085,.12),
      ...visage(.129,.034,.108,.97,p,true)]),
    ...tether,
  ]];
}
function crab(p){
  const w=p.shape,z=p.stretch;
  return ['side',1,.66,1.23,1.84,0,[
    body([0,.414,-.115],[mold(p.ink,0,0,0,.79*w,.47,.62*z),shell(p.trim,0,.164,-.055,.83*w,.31,.62*z),
      ...plating(.77,.51,.306,p)]),
    head([0,.45,.269*z],[keel(p.trim,0,0,0,.552,.28,.29),tile(p.light,0,-.071,.121,.38,.10,.176),
      ...visage(.171,.060,.140,1.07,p)]),
    ...sides.map(s=>joint('claw-'+s,[s*.384*w,.395,.185],[
      keel(p.ink,s*.155,.04,.12,.329,.21,.23,0,-s*.33),
      mold(p.trim,s*.252,.054,.292,.29,.245,.31,0,-s*.19),
      fin(p.light,s*.315,.106,.445,.146,.249,.12,PI/3,0,-s*.85),
      fin(p.light,s*.174,.009,.434,.132,.220,.125,-PI/3,0,s*.73),
    ],'claw',s,s*.43)),
    ...feet(.305*w,[.177,-.078,-.313*z],.225,p,{width:.132,height:.239,reach:.26,spread:.174}),
  ]];
}
function snail(p){
  const w=p.shape,z=p.stretch;
  const coil=Array.from({length:p.ribs+2},(_,i)=>{
    const a=(i+1)*1.01,rr=.080+i*.025;
    return tile(i%2?p.light:p.trim,.248*w,Math.sin(a)*rr+.132,Math.cos(a)*rr-.02,.090,.123,.123,a*.73,PI/2,a);
  });
  return ['ooze',.97,.71,.64,1.53,0,[
    body([0,.49,-.179],[mold(p.ink,0,-.05,0,.58*w,.52,.65*z),shell(p.trim,0,.124,-.082,.66*w,.61,.71*z),
      ...coil,keel(p.light,0,-.291,.145,.58*w,.366,1.12*z),...plating(.73,.55,.335,p)]),
    head([0,.326,.398*z],[mold(p.ink,0,0,0,.46,.36,.37),slope(p.light,0,-.067,.16,.34,.12,.17),
      ...visage(.126,.066,.147,.74,p)]),
    ...sides.map(s=>joint('eye-stalk-'+s,[s*.151,.463,.402*z],[
      pin(p.trim,s*.052,.13,.014,.077,.29,.075,-.21,0,-s*.24),
      mold(p.light,s*.091,.252,.037,.14,.13,.14),
      eye(eyeInk,s*.092,.255,.097,.076,.074,.031),
    ],'stalk',s,s*.4)),
  ]];
}
function stalker(p){
  const z=p.stretch;
  return ['croak',.88,.60,1.08,1.87,0,[
    body([0,.70,-.06],[keel(p.ink,0,0,0,.49,.59,.429*z),slope(p.trim,0,.093,-.077,.54,.46,.408),
      tile(p.light,0,-.03,.206,.36,.205,.157),...plating(.48,.35,.285,p)]),
    head([0,1.010,.267*z],[mold(p.ink,0,0,0,.399,.36,.352),keel(p.light,0,-.068,.163,.31,.145,.245),
      ...visage(.110,.053,.161,.87,p,p.asym>0)]),
    ...horns(.114,1.15,.202*z,p,.30*p.flair),
    ...feet(.153,[.073],.493,p,{width:.201,height:.56,reach:.426,spread:.094}),
    ...sides.map(s=>joint('arm-'+s,[s*.211,.737,.04],[
      fin(p.trim,s*.13,-.055,.025,.242,.274,.14,-.27,0,s*.52),
      pin(p.light,s*.20,-.103,.073,.13,.054,.12,0,0,s*.64),
    ],'claw',s,s*.24)),
    tail([0,.663,-.256*z],p,.46),
  ]];
}
function ribbon(p){
  const w=p.shape,z=p.stretch;
  const bands=Array.from({length:p.ribs+1},(_,i)=>joint('ribbon-segment-'+i,
    [(i%2?1:-1)*.056*p.asym,.486+Math.sin(i*.45)*.059,-.39*z-i*.164*p.flair],[
      keel(i%2?p.ink:p.trim,0,0,-.061,.34*w/(1+i*.12),.23/(1+i*.055),.283),
      fin(p.light,p.asym*(.096+i*.009),.091,-.083,.103,.155,.191,0,0,p.asym*.46),
    ],'ribbon',p.asym,i*.47));
  return ['dart',.94,.65,.92,2.31,.15,[
    body([0,.536,-.105],[keel(p.ink,0,0,0,.52*w,.40,.65*z),keel(p.trim,0,-.052,.128,.40,.22,.52),
      ...plating(.46,.51,.193,p)]),
    head([0,.573,.297*z],[keel(p.trim,0,0,0,.47,.337,.37),tile(p.light,0,-.059,.172,.31,.121,.190),
      ...visage(.125,.057,.168,.93,p,true)]),
    ...wings(.218,.503,-.14,p,.40,.51,.106),...bands,
  ]];
}

// A stable catalogue entry selects a silhouette family. The individual id controls
// the shape, attachment pattern and materials, not only a hue variation.
const rigs=Object.freeze({crawler,carapace,hopper,hound,manta,puffer,wing,jelly,crab,snail,stalker,ribbon});
export const EXO_CREATURE_IDS=Object.freeze(Object.keys(EXO_SPECIES));
export const isExoCreature=id=>typeof id==='string'&&Object.hasOwn(EXO_SPECIES,id);
export function createExoCreatureRecipe(id){
  if(!isExoCreature(id))throw new RangeError('Unknown exoplanet creature '+id);
  const species=EXO_SPECIES[id];
  if(!Object.hasOwn(rigs,species.rig))throw new RangeError('Unknown exoplanet rig '+species.rig+' for '+id);
  const factory=rigs[species.rig];
  const p=profile(species),[style,pen,carry,pace,flap,float,pieces]=factory(p);
  return {style,pen,carry,pace:pace*p.pace,flap:flap*p.flap,float,pieces};
}

