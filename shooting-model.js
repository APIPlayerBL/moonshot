import * as THREE from 'three';
import { createBrickBatch, createBrickInstancePool } from './brick-kit.js';
import { ALL_PROGRESSION_ORDER, SOLAR_ZONES } from './solar-system.js';
import { EXO_STARS } from './exo-catalog.js';
import { createBrickPlastic } from './brick-surface.js';

export const SHOOTING_GEOMETRY = Object.freeze({
  spotZ: 5.65, targetZ: -3.55, colliderWidth: 2.82, colliderDepth: 1.86, colliderHeight: 3.16, padTop: .055
});
// shell, raised plate, dark joints, accent, roughness, metalness, head size, shoulder span
const TIERS = [
  ['wood',0xbb8549,0xf0cd91,0x68411f,0x95c6d9,.72,.02,1.02,1.90],
  ['reinforced-wood',0x945a30,0xd78b46,0x383840,0xffd987,.67,.10,1.06,2.13],
  ['masonry',0x849391,0xc0c6b5,0x485d58,0x71d2a4,.83,.03,1.11,2.23],
  ['forged-iron',0x5d6d81,0xa7b4bd,0x313947,0xcd925b,.49,.33,1.10,2.12],
  ['green-silver',0x9ab8da,0xc7e6f4,0x4c6a9c,0x79d833,.37,.22,1.12,2.14],
  ['siege-steel',0x536179,0xcad3e4,0x292c3e,0xfa694c,.47,.36,1.15,2.43],
  ['gold',0xc58a24,0xffd66a,0x74531d,0xffedb5,.38,.28,1.12,2.28],
  ['royal-gems',0xd99827,0xffdd70,0x693d39,0xef368d,.34,.26,1.15,2.32],
  ['amethyst',0x8c65c5,0xd0a6f4,0x442f67,0xd5a3ff,.29,.12,1.06,2.42],
  ['glacier',0x63aee1,0xc1f3ff,0x3b72a6,0x9df6ff,.34,.12,1.10,2.31],
  ['ember',0x5e3d3f,0xad6b54,0x312438,0xffa43e,.68,.14,1.08,2.28],
  ['energy',0x557c9c,0xa2d7e8,0x243650,0x79ffcc,.39,.18,1.05,2.37],
  ['sentinel',0x718999,0xbdd9ec,0x35485f,0x49d5ff,.43,.28,1.08,2.28],
  ['plasma',0x6953a4,0xc8ace9,0x3a2a57,0xff87ec,.36,.19,1.10,2.40],
  ['galaxy',0x4654a1,0x9693dc,0x252253,0x85e2ff,.39,.19,1.10,2.45],
  ['astral',0x706ac8,0xffd788,0x312866,0xb8fcff,.37,.24,1.14,2.48],
];
// Distinct fixed anchor silhouettes: stepped wood, slab, grates, raked metal,
// jewel dais, crystal slab, ice shelf, lava tray and orbital launch plates.
const BASES=[
  [2.41,1.58,.15,2.14,1.43],[2.28,1.52,.21,2.46,1.42],
  [2.62,1.56,.19,1.94,1.27],[2.35,1.59,.18,2.54,1.29],
  [2.43,1.63,.13,2.56,1.37],[2.61,1.43,.22,2.12,1.54],
  [2.41,1.59,.12,2.24,1.47],[2.29,1.45,.19,2.60,1.60],
  [2.61,1.48,.13,2.07,1.55],[2.57,1.63,.17,2.12,1.44],
  [2.62,1.62,.21,2.33,1.55],[2.32,1.57,.14,2.48,1.27],
  [2.38,1.53,.20,2.10,1.44],[2.58,1.47,.15,2.28,1.60],
  [2.43,1.39,.16,2.40,1.58],[2.61,1.56,.18,2.18,1.47],
];
export const SHOOTING_MODEL_STAGES=3;
export const SHOOTING_MODEL_COUNT=ALL_PROGRESSION_ORDER.length*SHOOTING_MODEL_STAGES;
const FAMILY_NAMES=['craft','refined','mystic','astral'];
const SOLAR_ARCHETYPES=[
  [1,2,3],[4,5,6],[3,4,6],[4,6,7],[6,7,8],[7,8,9],[8,9,10],[9,10,12],
];
const EXO_ARCHETYPES=[
  [4,6,11],[5,10,12],[4,7,11],[3,9,13],[7,8,14],
  [6,11,14],[8,10,15],[6,12,15],[9,14,16],[13,15,16],
];
const SOLAR_PAINT=[
  [0xc99562,0xefd2a1,0x6f4a32,0xffcb89],      // hand-made lunar wood
  [0xac6648,0xc0d9e3,0x633f3c,0x98e64b],      // Mars: foundry and the familiar green silver
  [0x6b7896,0xc0d5e9,0x414c69,0xffd18a],      // Mercury's sunlit steel
  [0xbc9151,0xf8dba4,0x72583d,0xc5eb7d],      // Venusian gold and green haze
  [0xba7351,0xffdcae,0x884237,0xffa681],      // Jupiter's layered storms
  [0xc5934c,0xffe5a5,0xa17255,0xdffbff],      // Saturn's warm rings
  [0x5ca7a9,0xbee9e9,0x3c7589,0xb5f2ff],      // Uranian ice haze
  [0x5169b7,0xa7bef0,0x303d80,0x8eebff],      // Neptune's deep blue
];
const mix=(from,to,n)=>new THREE.Color(from).lerp(new THREE.Color(to),n).getHex();
const THEMES=Object.freeze(ALL_PROGRESSION_ORDER.map((id,index)=>{
  const world=SOLAR_ZONES[id], solar=SOLAR_PAINT[index];
  const star=solar?null:EXO_STARS[world.starId];
  const variant=solar?index%5:world.ordinal%5;
  const [tile,seam,bevel,sky,zenith]=solar??world.palette;
  const familyIndex=index<4?0:index<15?1:index<37?2:3;
  const paint=solar??[mix(tile,star.palette[0],.30),mix(bevel,0xfff9ef,.43),mix(seam,zenith,.52),mix(star.palette[1],sky,.27)];
  return Object.freeze({id,index,label:world.label,variant,familyIndex,paint:Object.freeze(paint),
    signature:solar?index:star.signature,styles:Object.freeze(solar?SOLAR_ARCHETYPES[index]:EXO_ARCHETYPES[star.signature])});
}));
export function shootingModelLevel(value){
  const n=Math.trunc(value);
  return THREE.MathUtils.clamp(Number.isFinite(n)?n:1,1,SHOOTING_MODEL_COUNT);
}
export function shootingModelSpec(value){
  const rank=shootingModelLevel(value),index=Math.floor((rank-1)/SHOOTING_MODEL_STAGES);
  const stage=(rank-1)%SHOOTING_MODEL_STAGES+1,theme=THEMES[index],style=theme.styles[stage-1];
  const retainReference=rank===1||rank===5;
  const [name,oldBody,oldFace,oldTrim,oldAccent,roughness,metalness,head,shoulders]=TIERS[style-1];
  const [body,face,trim,accent]=retainReference?[oldBody,oldFace,oldTrim,oldAccent]:
    [mix(oldBody,theme.paint[0],.66),mix(oldFace,theme.paint[1],.71),mix(oldTrim,theme.paint[2],.57),mix(oldAccent,theme.paint[3],.66)];
  const motif=Object.freeze({key:name,color:retainReference?(rank===1?0xe5ba7a:0x92e650):accent,
    family:rank===5?'refined':FAMILY_NAMES[theme.familyIndex],stage,worldId:theme.id});
  return {rank,stage,index,theme,style,retainReference,body,face,trim,accent,roughness,metalness,head,shoulders,motif};
}
const octa=new THREE.OctahedronGeometry(.5);
const arc=new THREE.TorusGeometry(.5,.044,5,14,Math.PI*1.25);
const eyeBlack=0x080a12;
const sides=[-1,1];
const palette=[0xac83d5,0x80b6e4,0xf5c46e,0x79ca9d,0xe494b2];
// Each recipe is plain data. Five stations share the most recent recipe but
// own their transform buffers so a single active dummy can recoil independently.
function createMannequinBlueprint(spec){
  const {style:level,body,face,trim,accent,head,shoulders,theme,stage,retainReference}=spec;
  const foot=[], mass=[], detail=[], facets=[], orbits=[];
  const push=(list,kind,tint,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>list.push([kind,tint,x,y,z,w,h,d,rx,ry,rz]);
  const base=(...args)=>push(foot,...args), piece=(...args)=>push(mass,...args);
  const b=(...args)=>piece('block',...args), s=(...args)=>piece('slope',...args);
  const live=(...args)=>push(detail,...args);
  const gem=(tint,x,y,z,w,h,d,rz=0)=>facets.push([tint,x,y,z,w,h,d,0,0,rz]);
  const ring=(tint,x,y,z,w,h,d,rx,ry,rz)=>orbits.push([tint,x,y,z,w,h,d,rx,ry,rz]);
  const pin=(tint,x,y,z,r=.074)=>piece('microStud',tint,x,y,z,r,.026,r,Math.PI/2);
  function emboss(tint,x,y,z,cols,rows,dx=.14,dy=.14){
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
      pin(tint,x+(i-(cols-1)/2)*dx,y+(j-(rows-1)/2)*dy,z,.066);
  }
  const arm=shoulders*.5-.28;
  const hy=level>=12?1.69:level===3?1.63:1.66;
  const headDepth=level>=12?.64:.70, front=headDepth*.5;
  // Visible plinth and pin are fixed. All geometry above the pin shares the hit pivot at y=.44.
  const [plainW,plainD,baseH,plainDeckW,deckD]=BASES[level-1];
  const pitch=retainReference?0:(theme.variant-2)*.025+(theme.signature%3-1)*.025;
  const baseW=plainW+pitch,baseD=plainD-pitch*.34,deckW=plainDeckW-pitch*.56;
  base(level===3?'block':'tile',trim,0,baseH*.5+.001,0,baseW,baseH,baseD);
  base('tile',level===1?0xf5dda4:face,0,(baseH+.268)*.5,0,deckW,.268-baseH,deckD);
  base('tile',body,0,.300,0,deckW*.84,.064,deckD*.82);
  base('block',trim,0,.391,0,level<3?.42:level===6?.63:.51,.189,level===10?.52:.41);
  base('plate',face,0,.457,0,level===11?.70:.53,.065,.47);
  for(const x of sides){
    base('plate',level===1?accent:trim,x*(baseW*.5-.088),baseH*.51,baseD*.5-.027,.16,baseH,.14);
    base('stud',level<5?trim:accent,x*deckW*.312,.342,deckD*.315,.175,.057,.175);
    if(level>1)base('stud',face,x*deckW*.312,.342,-deckD*.315,.175,.057,.175);
  }
  // Common recognizable target silhouette, with tier-dependent shape proportions.
  b(trim,0,.178,0,head*.58,.35,.55);
  b(body,0,.44,0,head*.93,.39,.68);
  b(body,0,.735,0,head*1.25,.39,.70);
  b(trim,0,1.004,0,.54,.25,.49);
  b(body,0,1.055,0,head*1.34,.31,.76);
  b(face,0,hy,0,head,.84,headDepth);
  // A black X is two physical crossing bars per eye, not a decal or color cue.
  for(const side of sides){
    for(const angle of sides)b(eyeBlack,side*head*.207,hy+.046,front+.037,.103,.341,.043,0,0,angle*Math.PI/4);
    emboss(face,side*head*.30,hy-.230,front+.008,2,1,.100);
  }
  // Upper-face studs keep the eyes contrasted, and echo the player / terrain brick system.
  emboss(level<3?0xe1b77a:face,0,hy+.300,front+.01,5,1,head*.151);
  function squareShoulders(){
    for(const side of sides){
      b(body,side*arm,1.01,0,.58,.41,.69);
      b(face,side*arm,1.181,.012,.51,.125,.64);
      emboss(face,side*arm,1.015,.347,level===5&&!retainReference?2:3,2,.13,.115);
    }
  }
  function armorChest(){
    b(trim,0,.75,.325,head*.94,.47,.17);
    b(face,0,.78,.422,head*.83,.39,.18);
  }
  let labelY=2.91, hitZ=.56;
  switch(level){
    case 1:
      squareShoulders();
      b(face,0,.735,.361,.89,.59,.13);b(trim,0,.394,.387,.91,.107,.079);
      // Quilted wooden bib, crossed-looking collar and tiny blue joiners from the reference.
      emboss(0xd0a66f,0,.747,.43,5,4,.146,.119);
      for(const side of sides){
        b(trim,side*.227,1.034,.435,.521,.096,.06,0,0,side*.54);
        b(trim,side*.45,.694,.416,.064,.49,.075,0,0,side*.09);
        b(accent,side*.418,.939,.482,.149,.081,.058);
        base('seam',trim,side*.42,.211,.704,.052,.082,.054);
      }
      b(accent,0,.39,.447,.160,.073,.065);
      b(body,0,hy-.39,.312,head*.91,.15,.13);
      // Wooden shoulder joinery and a leather collar with a large, readable buckle.
      for(const side of sides){
        b(trim,side*.764,.999,.174,.099,.411,.435,0,0,side*.16);
        b(face,side*.449,hy+.333,-.026,.156,.186,.642,0,0,side*.1);
      }
      b(trim,0,.930,.466,.228,.205,.075,0,0,.785);
      b(0xce9b57,0,.930,.502,.123,.123,.06,0,0,.785);
      break;
    case 2:
      squareShoulders();armorChest();
      b(body,0,hy+.387,.027,head*.97,.16,.69);
      b(trim,0,hy+.302,.331,.96,.095,.113);
      for(const side of sides){
        b(trim,side*.42,.74,.40,.121,.55,.125,0,0,side*.29);
        b(accent,side*.345,.68,.519,.080,.080,.064);
        s(face,side*arm,.82,.057,.51,.38,.59,0,Math.PI);
        base('slope',trim,side*.69,.345,.015,.29,.37,.71,0,side*Math.PI/2);
      }
      // A broad forged cross brace, gilt strap studs and wood stays distinguish it instantly.
      b(trim,0,.817,.505,.101,.708,.111,0,0,-.725);
      b(trim,0,.817,.506,.101,.708,.111,0,0,.725);
      b(accent,0,.813,.568,.161,.141,.064,0,0,.785);
      for(const side of sides){
        b(trim,side*.658,1.162,.289,.491,.139,.176,0,0,side*.25);
        base('block',body,side*.93,.142,.671,.39,.21,.27);
        base('stud',accent,side*.93,.266,.671,.18,.057,.18);
      }
      break;
    case 3:
      for(const side of sides){
        b(trim,side*arm,1.006,0,.58,.37,.72);
        for(let row=0;row<3;row++)b(row%2?body:face,side*(arm+row*.039),.865+row*.155,.058,.57-row*.084,.144,.70-row*.09);
        base('block',body,side*.62,.121,.80,.62,.155,.095);
      }
      for(let row=0;row<4;row++)for(let col=0;col<3;col++)
        b((row+col)%3?body:face,(col-1)*.321+(row%2?.019:-.019),.457+row*.144,.374,.306,.132,.179);
      b(trim,0,hy-.322,.37,.98,.068,.071);gem(accent,0,.854,.512,.175,.224,.117);
      for(const side of sides){
        s(trim,side*.507,.891,-.169,.401,.85,.508,0,side*Math.PI/2);
        b(0x5ca36c,side*.86,1.254,.127,.225,.083,.46);
        b(0x77b47a,side*.725,1.254,-.015,.198,.104,.29);
        base('block',face,side*.961,.192,.693,.355,.249,.322);
      }
      base('block',0x5b9c68,-.91,.236,.74,.36,.083,.15);
      break;
    case 4:
      armorChest();
      b(trim,0,hy+.269,.344,head*.96,.115,.118);
      for(const side of sides){
        b(body,side*arm,.998,0,.58,.52,.78);
        b(face,side*arm,1.151,.296,.542,.24,.21);
        for(let j=0;j<3;j++)b(j===1?accent:trim,side*(arm+(j-1)*.139),.915,.438,.067,.261,.053,0,0,side*.21);
        base('plate',trim,side*.942,.274,0,.24,.15,1.47);
      }
      for(let i=0;i<3;i++)b(trim,0,.64+i*.143,.525,.495-i*.088,.060,.062);
      for(const side of sides){
        s(trim,side*.676,1.179,-.15,.42,.49,.647,0,side*Math.PI/2);
        b(accent,side*.581,.755,.374,.10,.41,.13,0,0,side*.09);
        base('plate',face,side*.94,.203,.503,.32,.11,.46);
        base('plate',accent,side*.94,.232,.72,.21,.047,.10);
      }
      b(accent,0,1.065,.461,.483,.064,.11);
      break;
    case 5:
      squareShoulders();
      s(body,0,.563,.043,head*1.18,.49,.77,0,Math.PI);
      b(body,0,.821,.356,head*1.21,.40,.14);b(face,0,1.035,.356,head*1.29,.17,.18);
      emboss(face,0,.824,.44,retainReference?5:4,retainReference?3:2,.176,.124);
      for(let i=0;i<9;i++)
        live('block',i%3===0?0xa4eb4b:accent,-.56+i*.145,1.151-i*.084,.475,.158,.108,.094);
      b(accent,-.28,hy+.395,.188,.508,.139,.452);
      b(accent,-.465,hy+.309,.337,.15,.106,.114);
      for(const side of sides){
        b(accent,side*arm,1.265,.088,.48,.076,.433);
        base('plate',accent,side*.802,.193,.740,.592,.083,.126);
        s(face,side*.866,1.065,.067,.407,.394,.722,0,-side*Math.PI/2);
        b(body,side*.893,.877,.365,.261,.091,.171);
      }
      // The lime step applique stays dominant; the metal foundation gets a
      // second inset ledge that reads as layered silver at the longer distance.
      base('block',body,0,.196,.745,1.32,.100,.119);
      base('plate',face,0,.250,.709,1.40,.041,.201);
      break;
    case 6:
      armorChest();
      for(const side of sides){
        b(body,side*(arm+.058),.983,0,.630,.52,.82);
        s(face,side*(arm+.071),1.195,.017,.665,.31,.715,0,side*Math.PI/2);
        b(trim,side*.55,.621,.33,.198,.46,.231,0,0,side*.18);
        for(const y of [.859,1.057])pin(accent,side*(arm+.124),y,.435,.123);
        base('slope',accent,side*1.04,.255,.329,.32,.11,.73,0,side*Math.PI/2);
      }
      b(face,0,hy+.365,.012,head*.89,.21,.76);
      for(let i=0;i<3;i++)b(trim,0,.55+i*.145,.529,.48+i*.13,.066,.094);
      for(const side of sides){
        b(trim,side*.892,.770,.268,.53,.206,.386,0,0,side*.319);
        b(accent,side*.810,.851,.432,.352,.055,.092,0,0,side*.377);
        base('block',body,side*1.12,.148,0,.395,.235,1.288);
        for(let i=-1;i<=1;i++)base('block',face,side*1.12,.27,i*.338,.34,.06,.122);
      }
      break;
    case 7:
      armorChest();
      for(const side of sides){
        s(face,side*arm,1.128,.041,.65,.424,.759,0,-side*Math.PI/2);
        b(trim,side*arm,.955,.315,.605,.183,.209);
        for(let i=0;i<3;i++)pin(accent,side*(arm+(i-1)*.16),1.006,.442,.128);
        base('plate',accent,side*.977,.258,.709,.25,.129,.15);
      }
      b(face,0,hy+.439,0,head*.89,.190,.63);
      b(accent,0,hy+.537,0,head*.68,.106,.44);
      gem(accent,0,.819,.537,.385,.29,.188);
      for(const side of sides){
        b(accent,side*.548,1.107,.388,.133,.395,.10,0,0,side*.38);
        b(face,side*.859,1.307,.114,.324,.149,.56,0,0,side*.197);
        base('plate',0x936720,side*.732,.184,.707,.611,.162,.126);
        base('plate',accent,side*.732,.237,.738,.444,.046,.09);
      }
      b(face,0,.506,.440,.525,.10,.115);
      break;
    case 8:
      squareShoulders();armorChest();
      for(const side of sides){
        b(trim,side*arm,1.089,.168,.56,.451,.474);
        gem(side===1?0x59ddfa:0xd647b9,side*arm,1.112,.442,.395,.402,.262,side*.23);
        b(face,side*.47,hy+.405,-.006,.165,.244,.671);
        base('block',trim,side*.86,.209,.727,.381,.13,.174);
        base('plate',accent,side*.86,.219,.818,.19,.075,.033);
      }
      b(trim,0,.816,.507,.488,.478,.139,0,0,.785);
      gem(accent,0,.816,.630,.443,.418,.23);
      gem(0xff84ba,0,hy+.332,.356,.286,.289,.20);
      for(const side of sides){
        b(face,side*.73,1.279,-.009,.187,.134,.463,0,0,side*.33);
        gem(side===1?0x9c7cff:0xff7cac,side*.927,1.398,-.037,.28,.324,.298,side*-.191);
        base('block',0x854561,side*.98,.104,.38,.31,.188,.44);
        base('stud',side===1?0xa9d6ff:0xffa5d6,side*.98,.221,.38,.207,.061,.207);
      }
      hitZ=.77;break;
    case 9:
      for(const side of sides){
        s(body,side*arm,.938,0,.6,.476,.72,0,side*Math.PI/2);
        gem(face,side*.95,1.31,-.057,.469,.723,.515,side*-.27);
        gem(accent,side*1.158,1.065,.228,.270,.568,.324,side*-.56);
        gem(0x9d8ffa,side*.53,hy+.274,-.20,.279,.417,.289,side*-.17);
        base('plate',body,side*.83,.317,.52,.323,.127,.352,0,side*.25);
      }
      for(const [x,y,w,h] of [[-.35,.77,.24,.48],[0,.84,.515,.63],[.34,.70,.23,.49]])
        gem(x===0?accent:face,x,y,.438,w,h,.29,x*.7);
      gem(0x9c9bff,0,hy+.436,-.11,.303,.331,.331,.17);
      for(const side of sides){
        base('slope',trim,side*.96,.228,.232,.46,.177,.61,0,side*.2);
        gem(face,side*.962,.313,.641,.132,.401,.195,side*.22);
      }
      hitZ=.62;break;
    case 10:
      for(const side of sides){
        b(face,side*arm,1.079,0,.626,.33,.817,0,0,side*.08);
        for(let j=0;j<3;j++)gem(j===1?accent:face,side*(.66+j*.208),.836-j*.044,.29,.199,.627-j*.10,.281,side*.13);
        b(face,side*.424,hy+.256,.354,.17,.29,.118);
        base('plate',accent,side*.926,.228,.719,.31,.16,.22,0,side*.13);
      }
      b(face,0,hy+.416,-.03,head*1.01,.167,.753);
      s(face,0,.777,.293,.928,.615,.39);gem(accent,0,.662,.523,.357,.615,.17);
      for(const side of sides){
        // Frost pushes past the straight rim in a stepped crest; no translucent overdraw.
        b(face,side*.722,1.252,-.142,.336,.141,.51,0,0,side*.30);
        gem(0xdbfbff,side*.437,hy+.432,-.082,.197,.297,.305,side*.245);
        base('slope',accent,side*.86,.235,.421,.46,.188,.57,0,-side*.12);
      }
      break;
    case 11:
      armorChest();
      for(const side of sides){
        b(body,side*arm,1.040,.04,.62,.55,.80);
        for(let j=0;j<3;j++)gem(j===1?0xff6544:accent,side*(.673+j*.231),1.39-j*.038,-.023+j*.094,.274,.556-j*.072,.43,side*-.25);
        base('plate',0x6a3644,side*.81,.304,.52,.58,.10,.291);
        base('seam',accent,side*.94,.336,.591,.28,.036,.065,0,side*.21);
      }
      for(let j=0;j<6;j++)live('block',j%3===0?0xffe267:accent,-.34+j*.136,.928+Math.sin(j*1.4)*.111,.53,.138,.047,.096,0,0,j%2?.48:-.37);
      b(trim,0,hy+.391,-.06,head*.91,.17,.715);
      for(const side of sides){
        gem(0xff642c,side*.40,hy+.448,-.084,.222,.329,.312,side*.32);
        base('block',trim,side*.896,.186,.682,.433,.214,.205);
        base('seam',0xff8054,side*.902,.245,.793,.310,.046,.066,0,0,side*.12);
      }
      live('slope',0xffa43e,0,.518,.490,.23,.227,.146,0,.30,.13);
      break;
    case 12:
      for(const side of sides){
        b(trim,side*.615,1.05,-.13,.37,.46,.48);
        b(face,side*1.051,1.04,.01,.301,.515,.66);
        live('plate',accent,side*.88,1.05,.075,.31,.10,.40);
        live('plate',accent,side*1.043,1.028,.393,.165,.274,.124);
        b(face,side*.469,.797,.373,.172,.51,.197,0,0,side*.15);
        base('block',trim,side*.935,.291,.465,.355,.141,.49);
        base('plate',accent,side*.903,.366,.49,.191,.043,.345);
      }
      b(trim,0,.756,.415,.576,.564,.222);
      gem(accent,0,.77,.567,.496,.497,.282);gem(0xe4fff4,0,.77,.73,.265,.268,.10);
      for(const side of sides){
        b(trim,side*1.061,1.338,-.097,.105,.387,.125,0,0,-side*.11);
        gem(accent,side*1.074,1.498,-.097,.172,.205,.171);
        base('plate',trim,side*.979,.222,.632,.348,.12,.231);
        base('seam',0x9effe1,side*.989,.274,.646,.247,.043,.19);
      }
      hitZ=.79;break;
    case 13:
      for(const side of sides){
        piece('hinge',trim,side*.719,1.052,-.007,.52,.26,.52,0,0,Math.PI/2);
        b(face,side*.978,.998,.020,.391,.521,.686);
        for(let i=0;i<3;i++)live('block',i===1?accent:body,side*.994,.844+i*.15,.373,.247,.067,.095);
        b(trim,side*.477,.728,.370,.191,.501,.133);
        base('slope',face,side*.975,.276,.196,.38,.22,.74,0,-side*Math.PI/2);
      }
      b(trim,0,.724,.357,.679,.41,.155);
      for(let i=0;i<4;i++)live('block',i<3?accent:0xbaff8c,(i-1.5)*.122,.755,.466,.069,.235-i*.033,.095);
      b(trim,.396,hy+.463,-.064,.095,.357,.11,0,0,-.17);
      live('block',accent,.422,hy+.650,-.064,.159,.124,.159);
      b(face,-.452,hy+.347,-.044,.29,.197,.67);
      b(trim,-.343,hy+.336,.332,.352,.093,.083);
      b(accent,-.36,hy+.336,.366,.221,.045,.053);
      for(const side of sides){
        b(trim,side*1.103,.754,-.034,.261,.287,.466);
        b(accent,side*1.098,.731,.211,.125,.061,.056);
        base('block',trim,side*.825,.146,.589,.431,.171,.245);
        base('plate',face,side*.821,.224,.622,.352,.043,.171);
      }
      labelY=3.10;break;
    case 14:
      armorChest();
      for(const side of sides){
        b(body,side*arm,1.02,0,.637,.362,.666);
        gem(accent,side*.95,1.166,.198,.42,.55,.398,side*.58);
        ring(accent,side*.97,1.06,-.07,.59,.66,.55,-.26,side*.60,side*1.9);
        b(face,side*.446,.58,.389,.15,.435,.124,0,0,side*.19);
        base('slope',0x9b69bf,side*.791,.28,.510,.47,.24,.48,0,side*Math.PI/2);
      }
      gem(accent,0,.76,.56,.449,.50,.258);
      ring(face,0,.766,.586,.63,.63,.5,0,.21,.43);
      for(const side of sides)b(face,side*.412,hy+.418,-.05,.159,.165,.56);
      for(const side of sides){
        s(face,side*.663,1.199,-.141,.430,.549,.493,0,side*Math.PI/2);
        gem(0xffd0fa,side*.738,1.417,-.128,.175,.355,.250,side*-.20);
        base('plate',trim,side*.916,.193,.699,.49,.121,.133);
        base('seam',accent,side*.916,.265,.712,.36,.049,.091);
      }
      hitZ=.73;break;
    case 15:
      for(const side of sides){
        s(body,side*(arm+.059),1.127,-.02,.669,.35,.783,0,side*Math.PI/2);
        gem(face,side*.899,1.15,.326,.56,.50,.247,side*.31);
        gem(accent,side*1.105,1.49,-.082,.193,.283,.218);
        base('slope',face,side*1.005,.268,.06,.36,.20,.64,0,side*Math.PI/2);
      }
      b(trim,0,.805,.391,.904,.573,.163);
      gem(face,0,.819,.515,.392,.48,.251);
      ring(accent,0,.84,.42,2.40,.61,.92,-.77,.05,.201);
      for(const [x,y,z,w] of [[-.343,.94,.523,.15],[.29,.62,.525,.125],[.25,1.04,.509,.105],[-.18,.63,.516,.11]])
        gem(accent,x,y,z,w,w,.075);
      b(face,0,hy+.404,-.09,.77,.171,.57);
      for(const side of sides){
        gem(accent,side*.382,hy+.491,-.138,.19,.272,.241,side*.163);
        base('plate',face,side*.94,.217,.65,.477,.091,.149);
        base('seam',0xaf9aff,side*.938,.272,.656,.283,.045,.125);
      }
      ring(0xb9a1ff,0,1.318,-.187,1.58,.58,1.01,1.13,.13,.454);
      labelY=3.06;break;
    case 16:
      armorChest();
      for(const side of sides){
        b(trim,side*(arm+.033),.964,-.019,.681,.438,.748);
        s(face,side*arm,1.229,.045,.689,.45,.699,0,-side*Math.PI/2);
        b(body,side*1.074,.96,.343,.337,.435,.229,0,0,side*.16);
        gem(accent,side*1.082,1.328,.269,.298,.442,.245,side*.13);
        gem(face,side*.459,hy+.50,-.071,.205,.348,.299,side*-.19);
        base('slope',face,side*1.033,.279,.088,.405,.261,.69,0,side*Math.PI/2);
        base('plate',accent,side*.912,.246,.748,.25,.09,.16);
      }
      b(face,0,hy+.407,-.074,.934,.161,.668);
      gem(accent,0,hy+.593,.042,.316,.451,.36);
      gem(face,0,.811,.542,.513,.625,.238);gem(accent,0,.813,.673,.291,.391,.189);
      ring(accent,0,.85,.568,1.28,.72,.67,.21,-.19,-.281);
      for(const side of sides){
        gem(0xd0a6ff,side*1.047,.798,.418,.196,.49,.176,side*-.39);
        b(face,side*.86,1.388,-.169,.291,.172,.501,0,0,side*.3);
        base('block',0x51417e,side*.971,.164,.637,.427,.183,.32);
        base('plate',face,side*.967,.254,.659,.389,.044,.249);
      }
      ring(0xf7cb83,0,1.187,-.174,1.80,.73,1.01,-1.13,.18,-.34);
      labelY=3.19;hitZ=.812;
      break;
  }
  if(!retainReference){
    // Visible crest: raised studs encode this world's own constellation.
    // Always below the central hit point; both moulded X eyes stay untouched.
    base('plate',trim,0,.139,.722,.796,.116,.168);
    const crest=theme.index+1;
    for(let i=0;i<6;i++)if(crest&(1<<i)){
      const x=(i%3-1)*.184,y=i<3?.163:.111;
      base('plate',i%3===1?face:accent,x,y,.813,.097,.04,.043);
    }
    const size=.201+theme.variant*.025, badge=theme.signature%3;
    if(stage===1){
      for(const side of sides){
        // Upright side plates plus a compact embossed lower collar.
        b(trim,side*.593,.599,-.025,size,.335,.484,0,0,side*.25);
        b(face,side*.619,.658,.217,size*.71,.123,.082,0,0,side*.25);
      }
    }else if(stage===2){
      for(const side of sides){
        s(trim,side*.866,1.089,-.148,.354,.441,.561,0,side*Math.PI/2);
        b(accent,side*.855,1.267,-.159,.318,.098,.286,0,0,side*.19);
        base('block',face,side*.998,.175,-.354,size+.138,.22,.46);
      }
    }else{
      // Open raised armour and a stepped, broader rim, not a larger hitbox.
      for(const side of sides){
        s(face,side*1.002,1.392,-.200,.373,.486,.473,0,side*Math.PI/2);
        b(trim,side*1.097,1.210,-.109,.230,.337,.378,0,0,side*.18);
        b(accent,side*.98,1.554,-.190,.165,.108,.297,0,0,side*.29);
        base('plate',accent,side*.932,.239,.437,size+.28,.068,.489);
      }
    }
    if(badge===0)b(accent,0,.507,.456,.484,.085,.081);
    else if(badge===1)b(accent,0,.500,.444,.228,.187,.113,0,0,Math.PI/4);
    else{
      b(accent,-.157,.517,.465,.156,.118,.100,0,0,.16);
      b(face,.157,.517,.465,.156,.118,.100,0,0,-.16);
    }
  }
  return {foot,mass,detail,facets,orbits,hitY:.78,hitZ,labelY};
}
let latestBlueprint=null;
export function shootingModelBlueprint(value){
  const spec=shootingModelSpec(value);
  return createMannequinBlueprint(spec);
}
function sharedBlueprint(spec){
  if(latestBlueprint?.rank!==spec.rank)latestBlueprint={rank:spec.rank,recipe:createMannequinBlueprint(spec)};
  return latestBlueprint.recipe;
}
function createMannequinRig(stand,pivot){
  const shell=createBrickPlastic(), light=createBrickPlastic({roughness:.36,metalness:.06,emissive:0xffffff});
  const base=createBrickInstancePool(stand,{name:'mannequin-base',dynamic:true,material:shell,receiveShadow:true,
    capacities:{tile:3,block:36,stud:8,slope:4}});
  const body=createBrickInstancePool(pivot,{name:'mannequin-body',dynamic:true,material:shell,castShadow:true,receiveShadow:true,
    capacities:{block:65,slope:15,stud:4,microStud:47}});
  const detail=createBrickInstancePool(pivot,{name:'mannequin-detail',dynamic:true,material:light,
    capacities:{block:12,slope:3}});
  function extra(geometry,name,capacity){
    const mesh=new THREE.InstancedMesh(geometry,light,capacity);
    mesh.name=name;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);pivot.add(mesh);
    return mesh;
  }
  const facets=extra(octa,'mannequin-facets',18), arcs=extra(arc,'mannequin-arcs',4);
  const temp=new THREE.Object3D(),color=new THREE.Color();
  let active=null,phaseTime=null;
  function matrix(x,y,z,w,h,d,rx=0,ry=0,rz=0){
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(rx,ry,rz);temp.updateMatrix();
    return temp.matrix;
  }
  function finish(mesh){
    mesh.visible=mesh.count>0;mesh.frustumCulled=true;
    if(!mesh.visible)return;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingBox();mesh.computeBoundingSphere();
  }
  function fill(pool,list){
    pool.begin();
    for(const [shape,c,...pose] of list)if(!pool.add(shape,c,matrix(...pose)))
      throw new Error('Mannequin brick pool exceeded for '+shape);
    for(const mesh of pool.finish())finish(mesh);
  }
  function fillCustom(mesh,list){
    if(list.length>mesh.instanceMatrix.count)throw new Error('Mannequin accent pool exceeded');
    mesh.count=list.length;
    list.forEach(([tint,...pose],i)=>{
      mesh.setMatrixAt(i,matrix(...pose));mesh.setColorAt(i,color.setHex(tint));
    });
    finish(mesh);
  }
  function install(spec){
    const recipe=sharedBlueprint(spec);
    if(active===recipe)return recipe;
    active=recipe;phaseTime=null;
    shell.roughness=spec.roughness;shell.metalness=spec.metalness;
    light.emissive.setHex(spec.accent);
    light.emissiveIntensity=[.05,.13,.22,.34][spec.theme.familyIndex]+(spec.stage-1)*.025;
    fill(base,recipe.foot);fill(body,recipe.mass);fill(detail,recipe.detail);
    fillCustom(facets,recipe.facets);fillCustom(arcs,recipe.orbits);
    if(arcs.count){arcs.boundingBox.expandByScalar(.095);arcs.boundingSphere.radius+=.13;}
    return recipe;
  }
  function animate(elapsed,phase,reduced){
    if(!arcs.count)return;
    const time=reduced||!Number.isFinite(elapsed)?0:elapsed;
    if(time===phaseTime)return;
    phaseTime=time;
    active.orbits.forEach(([,x,y,z,w,h,d,rx,ry,rz],index)=>{
      const sway=time===0?0:Math.sin(time*(1.21+index*.17)+phase+index*1.24);
      arcs.setMatrixAt(index,matrix(x,y+.023*sway,z,w,h,d,rx,ry+sway*.047,rz+sway*.041));
    });
    arcs.instanceMatrix.needsUpdate=true;
  }
  return {install,animate,dispose(){
    base.dispose();body.dispose();detail.dispose();
    for(const mesh of [facets,arcs]){mesh.removeFromParent();mesh.dispose();}
    shell.dispose();light.dispose();active=null;
  }};
}

export function createShootingStation(parent,station){
  const {id,x,z,rotation}=station, G=SHOOTING_GEOMETRY;
  const root=new THREE.Group();root.name='shooting-station-'+id;
  root.position.set(x,0,z);root.rotation.y=rotation;parent.add(root);
  const spot=new THREE.Vector3(x,G.padTop,z);
  const mat=createBrickBatch(root,{name:'training-pad-'+id,receiveShadow:true});
  const band=palette[id-1]??palette[2];
  // Flat, open and walkable on all sides. Colored bolts echo the adjoining pen's rail.
  mat.add('tile',0x4b5148,0,.017,.027,2.87,.054,2.13);
  for(const x of [-.934,0,.934]){
    mat.add('tile',0xc8aa72,x,.039,.005,.914,.032,1.77);
    mat.add('plate',0x9a784f,x,.041,-.532,.903,.029,.045);
  }
  for(const side of sides){
    mat.add('plate',band,side*1.224,.043,.029,.188,.026,1.96);
    for(const dz of [-.65,.69])mat.add('microStud',0xffeac3,side*1.224,.056,dz,.125,.025,.125);
  }
  for(let i=-1;i<=1;i++)mat.add('block',band,i*.186,.051,.837,.135,.009,.093,0,0,0);
  mat.finish();
  const stand=new THREE.Group();stand.name='mannequin-stand';stand.position.z=G.targetZ;root.add(stand);
  const pivot=new THREE.Group();pivot.name='mannequin-hit-pivot';pivot.position.y=.44;stand.add(pivot);
  const hitTarget=new THREE.Object3D();hitTarget.name='mannequin-torso-anchor';pivot.add(hitTarget);
  const labelTarget=new THREE.Object3D();labelTarget.name='mannequin-label-anchor';stand.add(labelTarget);
  const model=createMannequinRig(stand,pivot);
  let current=null,impulse=0,recoilAge=Infinity,disposed=false;
  function setLevel(value){
    const level=shootingModelLevel(value);
    if(level===current?.rank||disposed)return;
    const next=shootingModelSpec(level);
    const design=model.install(next);current=next;
    hitTarget.position.set(0,design.hitY,design.hitZ);
    labelTarget.position.set(0,design.labelY,.19);
    Object.assign(root.userData,{level,rank:level,model:next.motif.key,stage:next.stage,
      zoneId:next.theme.id,worldIndex:next.index});
  }
  function resetHit(){impulse=0;recoilAge=Infinity;pivot.rotation.set(0,0,0);}
  function hit(strength=1){
    if(!Number.isFinite(strength)||strength<=0)return;
    impulse=Math.min(strength,1.35);recoilAge=0;
  }
  function update(dt,elapsed=0,reduced=false){
    if(disposed)return;
    model.animate(elapsed,id*.64,reduced);
    if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(recoilAge))return;
    recoilAge+=dt;
    if(recoilAge>=.43){resetHit();return;}
    const progress=recoilAge/.43;
    pivot.rotation.x=-impulse*.145*Math.sin(Math.PI*progress)*(1-progress)**1.85;
    pivot.rotation.z=impulse*.035*Math.sin(progress*Math.PI*2)*(1-progress)**2;
  }
  setLevel(1);
  return {id,x,z,rotation,root,spot,position:spot,playerPosition:spot,hitTarget,labelTarget,pivot,
    target:hitTarget,label:labelTarget,setLevel,resetHit,hit,update,
    get level(){return current.rank;},
    get motif(){return current.motif;},
    dispose(){if(disposed)return;disposed=true;model.dispose();mat.dispose();root.removeFromParent();}
  };
}
