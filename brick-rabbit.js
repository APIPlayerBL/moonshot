import * as T from 'three';
import { buildFaunaBatch, faunaMaterial } from './brick-fauna.js';
import { PET_RARITY_META } from './ranch-economy.js';

const palettes=Object.freeze({
  common:[0xfff4e9,0xf195a5,0xcac0d3,0xe4cccb],
  rare:[0x63c7e9,0xb6ebf0,0x2a719c,0x76aebd],
  epic:[0xbf94e2,0xf6c0df,0x6949a0,0x917abd],
  legendary:[0xf6bd55,0xffe6a3,0xa86629,0xd18c3e],
});
const cache=new Map();
const charcoal=0x2b2034,cheekTint=0xf08da2,nose=0x8b3951;
const tau=Math.PI*.5;

function makeTemplate(rarity){
  const old=palettes[rarity];
  const meta=PET_RARITY_META[rarity];
  const color=old?null:new T.Color(meta.color),link=old?null:new T.Color(meta.glow);
  const [main,inset,shadow,join]=old??[color.getHex(), color.clone().lerp(new T.Color(0xfff1de),.53).getHex(),
    link.clone().lerp(new T.Color(0x30264b),.54).getHex(),color.clone().lerp(link,.43).getHex()];
  const face=[
    ['smooth',main,0,0,0,.543,.408,.407],
    ['slope',main,0,.143,.073,.425,.133,.255,.12],
    ['tile',inset,0,.177,.058,.251,.051,.172,.12],
    ['keel',main,0,-.153,.125,.451,.114,.234,.10],
    ['slope',inset,0,-.074,.211,.256,.124,.090,.13],
    ['keel',nose,0,-.043,.252,.089,.057,.058],
    ['tile',shadow,0,-.110,.239,.119,.024,.021],
    ['tile',0xfff5e1,0,-.117,.250,.060,.038,.019],
  ];
  for(const s of [-1,1]){
    face.push(
      ['slope',join,s*.189,-.009,.105,.173,.252,.197,0,s*.14,-s*.13],
      ['slope',main,s*.183,-.074,.174,.171,.129,.125,0,-s*.22,-s*.19],
      ['eye',cheekTint,s*.170,-.080,.237,.088,.037,.020,0,s*.15],
      ['eye',shadow,s*.123,.045,.205,.090,.106,.048,0,s*.09],
    );
    if(rarity==='epic'||rarity==='legendary'){
      face.push(
        ['eye',charcoal,s*.123,.049,.230,.072,.076,.033],
        ['tile',main,s*.123,.041,.242,.077,.025,.026,s*.12,0,-s*.13],
        ['eye',0xfff4dc,s*.128-.012,.067,.250,.023,.020,.013],
      );
    }else{
      face.push(
        ['eye',charcoal,s*.123,.047,.232,.063,.078,.034],
        ['eye',0xfff8ec,s*.123-.011,.065,.252,.023,.028,.012],
      );
    }
    face.push(['pin',join,s*.258,.019,-.041,.083,.045,.082,0,0,tau]);
  }
  const body=[
    ['smooth',main,0,0,0,.474,.38,.536],
    ['slope',join,0,.125,-.072,.360,.101,.390,.06,Math.PI],
    ['tile',main,0,.171,-.101,.287,.057,.320,.02],
    ['stud',inset,.102,.205,-.149,.074,.029,.074],
    ['slope',inset,0,-.063,.192,.343,.142,.197,.20],
    ...[-1,1].flatMap(s=>[
      ['slope',main,s*.155,.008,-.064,.135,.220,.392,.03,s*.06,-s*.26],
      ['pin',shadow,s*.183,-.069,-.182,.105,.047,.105,0,0,tau],
    ]),
  ];
  const ears=[-1,1].map(s=>buildFaunaBatch([
    ['smooth',join,0,-.103,-.026,.117,.157,.109],
    ['fin',main,0,.040,-.016,.134,.277,.106,-.035],
    ['slope',main,-s*.003,.112,-.018,.113,.139,.108,-.07,Math.PI],
    ['slope',inset,0,.019,.035,.075,.250,.030,-.035],
    ['tile',inset,0,.103,.044,.057,.063,.015],
    ['pin',shadow,0,-.111,.044,.061,.034,.061,tau],
    ['stud',join,0,-.111,.062,.041,.019,.041,tau],
  ]));
  const front=buildFaunaBatch([
    ['brick',join,0,-.004,-.025,.123,.123,.149],
    ['slope',main,0,-.029,.025,.153,.104,.163,0,Math.PI],
    ['tile',inset,0,-.039,.091,.092,.041,.055],
  ]);
  const rear=buildFaunaBatch([
    ['smooth',main,0,.010,-.041,.166,.224,.182],
    ['pin',join,0,.036,-.018,.126,.151,.126,0,0,tau],
    ['slope',main,0,-.060,.047,.163,.095,.160,0,Math.PI],
  ]);
  const tail=buildFaunaBatch([
    ['pin',join,0,0,.019,.108,.122,.110,tau],
    ['keel',inset,0,0,-.039,.163,.151,.135,.035,0,.14],
    ['tile',main,.016,.047,-.050,.111,.063,.094,-.30,0,-.17],
  ]);
  return {face:buildFaunaBatch(face),body:buildFaunaBatch(body),ears,front,rear,tail};
}

function add(parent,name,geometry,x,y,z,rz=0){
  const mesh=new T.Mesh(geometry,faunaMaterial());
  mesh.name=name;mesh.position.set(x,y,z);mesh.rotation.z=rz;mesh.castShadow=true;parent.add(mesh);
  return mesh;
}

// Neutral pivots intentionally match the lunar animation's body, tail, ear and paw anchors.
export function createBrickRabbit(rarity='common'){
  if(!Object.hasOwn(PET_RARITY_META,rarity))rarity='common';
  if(!cache.has(rarity))cache.set(rarity,makeTemplate(rarity));
  const parts=cache.get(rarity),root=new T.Group(),face=new T.Group();
  root.name='brick-rabbit';root.userData.rarity=rarity;root.userData.species='rabbit';
  face.name='brick-rabbit-head';face.position.set(0,.451,.154);root.add(face);
  add(face,'rabbit-face-shell',parts.face,0,0,0);
  add(root,'brick-rabbit-body',parts.body,0,.266,-.102);
  add(root,'brick-rabbit-tail',parts.tail,0,.216,-.401);
  for(const [i,s] of [-1,1].entries()){
    const side=s<0?'left':'right';
    add(face,'ear-'+side,parts.ears[i],s*.143,.363,-.048,-s*.245);
    add(root,'front-'+side,parts.front,s*.163,.079,.218);
    add(root,'hind-'+side,parts.rear,s*.193,.115,-.203);
  }
  const bounds=new T.Box3().setFromObject(root);
  face.position.y+=1-bounds.max.y;
  return root;
}
