import * as T from 'three';
import { buildFaunaBatch as batch, faunaMaterial } from './brick-fauna.js';
import { ORB_MOLD_GLSL } from './brick-environment.js';
import {createToyStride,sampleToyStep,poseAlpha,visualTime,latentPulse} from './brick-motion.js';

export const MARS_FOX='mars-fox';
export const MARS_TORTOISE='mars-tortoise';
export const isMarsSpecies=species=>species===MARS_FOX||species===MARS_TORTOISE;
const tau=Math.PI*2;
const catalog=new Map();
let creatureMaterial,orbGeometry,skyGeometry;

const terrainNoiseShader=[
  'float hash(vec3 p){p=fract(p*.3183099+vec3(.11,.37,.73));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
  'float marsNoise(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),u.x),u.y),u.z);}'
].join('\n');

export function createMarsOrb(){
  orbGeometry??=new T.SphereGeometry(1,40,28);
  const orbit=new T.Mesh(orbGeometry,new T.ShaderMaterial({
    fog:false,toneMapped:false,
    vertexShader:'varying vec3 surface; void main(){surface=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 surface;',
      terrainNoiseShader,ORB_MOLD_GLSL,
      'void main(){',
      'vec3 p=normalize(surface);',
      'float continent=.66*marsNoise(p*3.1+vec3(9,3,8))+.24*marsNoise(p*6.4)+.10*marsNoise(p*19.);',
      'float redDust=marsNoise(p*32.)*.28+marsNoise(p*8.)*.72;',
      'float scar=(1.-smoothstep(0.,.04,abs(p.y+.19+p.x*.18+marsNoise(p*8.)*.21)))*smoothstep(-.86,-.12,p.x);',
      'vec3 rust=mix(vec3(.18,.032,.016),vec3(.72,.20,.068),smoothstep(.24,.75,continent));',
      'rust=mix(rust,vec3(.90,.35,.13),.42*redDust);rust=mix(rust,vec3(.19,.035,.02),scar*.60);',
      'float frost=smoothstep(.85,.98,abs(p.y)+.08*marsNoise(p*15.));rust=mix(rust,vec3(.91,.70,.53),frost*.76);',
      'float light=.32+.68*max(0.,dot(p,normalize(vec3(-.72,.43,.84))));',
      'gl_FragColor=vec4(toyGlobeFinish(rust*light,p),1.);',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  }));
  orbit.name='mars-planet';
  return orbit;
}

export function createMarsSky(){
  skyGeometry??=new T.SphereGeometry(88,36,22);
  const dome=new T.Mesh(skyGeometry,new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,fog:false,toneMapped:false,
    vertexShader:'varying vec3 sky; void main(){sky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 sky;',
      terrainNoiseShader,
      'void main(){',
      'vec3 d=normalize(sky);float lift=max(0.,d.y);',
      'float bands=marsNoise(vec3(d.x*3.,d.y*16.,d.z*3.));',
      'vec3 color=mix(vec3(.54,.18,.088),vec3(.045,.018,.048),smoothstep(.015,.68,lift));',
      'color=mix(color,vec3(.84,.34,.15),(.20+.42*bands)*exp(-abs(d.y)*8.));',
      'color+=vec3(.30,.078,.045)*exp(-abs(d.y-.12-bands*.12)*14.)*.50;',
      'float sun=max(0.,dot(d,normalize(vec3(-.48,.24,-.84))));',
      'color+=vec3(.85,.37,.18)*pow(sun,36.)*.46;',
      'color=mix(color,vec3(1.,.80,.55),smoothstep(.9972,.9981,sun)*.88);',
      'gl_FragColor=vec4(color,1.);',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  }));
  dome.name='mars-dust-sky';dome.renderOrder=-100;dome.frustumCulled=false;
  const group=new T.Group();group.name='mars-sky';group.add(dome);
  return group;
}

const fox={
  ground:0xe79542,rust:0xa94e2f,cream:0xffe6bc,dark:0x382f38,eye:0x211c23,spark:0xfff3ce,
  shadow:0x7d422d,edge:0xc46b33,apricot:0xf4ac55,boot:0x55403d,
};
const tort={
  belly:0xb66e46,boot:0x60443e,dome:0x56736b,plates:0x8c9782,copper:0xd39b57,
  face:0xc98659,dark:0x382b32,eye:0xf0dc9f
};

function foxTemplate(){
  const {ground,rust,cream,dark,eye,spark,shadow,edge,apricot,boot}=fox;
  const head=[
    ['smooth',ground,0,0,0,.446,.306,.376],
    ['slope',edge,0,.084,.093,.198,.238,.322,.24],
    ['tile',apricot,0,.132,.075,.150,.053,.202,.24],
    ['keel',cream,0,-.076,.164,.349,.165,.279,.14],
    ['slope',cream,0,-.072,.246,.235,.098,.165,.07],
    ['tile',dark,0,-.043,.324,.102,.064,.064,0,0,.025],
    ['tile',shadow,0,-.122,.224,.183,.034,.140],
  ];
  for(const s of [-1,1]){
    head.push(
      ['slope',rust,s*.157,.052,.079,.160,.165,.236,0,s*.14,-s*.13],
      ['slope',cream,s*.164,-.083,.095,.225,.142,.239,0,-s*.17,s*.22],
      ['tile',edge,s*.155,.065,.148,.104,.099,.063,0,s*.28,s*.12],
      ['eye',dark,s*.127,.026,.186,.078,.073,.043,0,s*.25,s*.12],
      ['eye',eye,s*.126,.028,.204,.057,.058,.031,0,s*.26,s*.12],
      ['eye',spark,s*.115,.045,.222,.019,.018,.009],
    );
  }
  return {
    height:.88,anchor:[0,.425,-.10],headAt:[0,.53,.355],
    reveal:[[0,-.035,.350],[-.155,.035,.15],[.155,.035,.15],[-.14,.28,0],[.14,.28,0]],
    head:batch(head),
    body:batch([
      ['smooth',ground,0,0,0,.52,.33,.79],
      ['keel',rust,0,.115,-.13,.478,.139,.624],
      ['tile',edge,0,.173,-.13,.344,.046,.528],
      ['keel',cream,0,-.061,.251,.383,.248,.369,.13],
      ['slope',cream,0,-.108,.355,.282,.159,.140,.19],
      ['slope',ground,0,.035,-.338,.482,.273,.260,0,Math.PI],
      ...[-1,1].flatMap(s=>[
        ['slope',edge,s*.170,.040,-.123,.174,.166,.475,-.025,s*.065,-s*.33],
        ['tile',ground,s*.181,.106,.007,.132,.073,.232,-.075,s*.08,-s*.29],
        ['stud',apricot,s*.156,.162,-.155,.095,.032,.095,0,0,-s*.23],
        ['pin',shadow,s*.229,-.032,-.328,.135,.036,.135,0,0,Math.PI*.5],
        ['pin',rust,s*.249,-.032,-.328,.095,.026,.095,0,0,Math.PI*.5],
      ]),
    ]),
    bodyAt:[0,.425,-.10],legX:.172,legFront:.235,legRear:-.386,legY:.329,
    tails:[
      ['pin',shadow,0,.037,-.040,.128,.177,.133,Math.PI*.5],
      ['keel',rust,0,.056,-.114,.20,.194,.383,.235],
      ['slope',edge,0,.108,-.239,.263,.240,.440,-.125,Math.PI],
      ['keel',ground,0,.144,-.313,.329,.257,.370,.265],
      ['tile',apricot,0,.227,-.336,.229,.064,.260,.26],
      ['slope',cream,0,.207,-.458,.220,.209,.310,.10,Math.PI],
    ],
    tailAt:[0,.443,-.43],
    ears:[-1,1].map(s=>[
      ['fin',ground,0,.148,-.025,.217,.34,.187,-.07,0,-s*.13],
      ['fin',dark,0,.252,-.015,.118,.128,.133,-.07,0,-s*.13],
      ['slope',rust,0,.145,.041,.134,.229,.060,-.04,0,-s*.13],
      ['slope',cream,0,.092,.068,.096,.116,.048,-.02,0,-s*.13],
      ['pin',edge,0,.038,.049,.097,.049,.097,Math.PI*.5],
    ]),
    earAt:[.151,.101,-.035],
    foot:batch([
      ['slope',edge,0,-.101,.010,.123,.195,.134,-.08],
      ['tile',ground,0,-.118,-.015,.127,.148,.072,-.10],
      ['pin',shadow,0,-.168,.016,.111,.134,.111,0,0,Math.PI*.5],
      ['brick',dark,0,-.220,.039,.127,.126,.132],
      ['slope',boot,0,-.281,.073,.149,.085,.181,0,Math.PI],
    ]),
  };
}
function tortoiseTemplate(){
  const {belly,boot,dome,plates,copper,face,dark,eye}=tort;
  const body=[
    ['smooth',belly,0,-.195,0,.82,.22,1.05],
    ['tile',copper,0,-.100,0,1.02,.113,1.24],
    ['shell',dome,0,-.045,0,1.03,.82,1.26],
    ['keel',copper,0,.324,0,.45,.071,.51,0,Math.PI/6,0],
    ['tile',plates,0,.368,0,.34,.055,.38,0,Math.PI/6,0],
    ['stud',copper,0,.407,0,.098,.029,.098]
  ];
  for(const s of [-1,1])for(const z of [-1,1]){
    body.push(
      ['keel',copper,s*.287,.224,z*.267,.31,.069,.37,z*.35,s*.14,-s*.32],
      ['slope',plates,s*.300,.260,z*.287,.243,.054,.300,z*.35,s*.14,-s*.32],
      ['pin',0x60443e,s*.481,.010,z*.246,.097,.043,.097,0,0,Math.PI*.5]
    );
  }
  return {
    height:.88,anchor:[0,.48,-.10],bodyAt:[0,.48,-.10],headAt:[0,.269,.485],
    reveal:[[0,-.018,.216],[-.119,.032,.115],[.119,.032,.115],[-.24,.418,-.46],[.24,.418,-.46]],
    body:batch(body),
    head:batch([
      ['soft',belly,0,-.007,-.084,.238,.197,.282],
      ['soft',face,0,.012,.075,.325,.227,.278],
      ['facet',copper,0,.104,.082,.240,.085,.225],
      ['soft',dark,-.110,.037,.179,.048,.052,.026,0,-.32],
      ['soft',dark,.110,.037,.179,.048,.052,.026,0,.32],
      ['soft',eye,-.113,.047,.194,.016,.018,.010],
      ['soft',eye,.107,.047,.194,.016,.018,.010],
      ['soft',boot,0,-.054,.211,.131,.035,.027]
    ]),
    legX:.361,legFront:.262,legRear:-.434,legY:.229,
    tails:[['facet',boot,0,-.021,-.077,.21,.115,.25]],
    tailAt:[0,.234,-.635],
    foot:batch([
      ['soft',boot,0,-.066,.007,.245,.173,.227],
      ['facet',face,0,-.151,.055,.239,.151,.259],
      ['soft',copper,-.063,-.188,.141,.047,.053,.085],
      ['soft',copper,.063,-.188,.141,.047,.053,.085]
    ])
  };
}

function getTemplate(species){
  if(!catalog.has(species)){
    const template=species===MARS_FOX?foxTemplate():tortoiseTemplate();
    template.tail=batch(template.tails);
    if(template.ears)template.ears=template.ears.map(parts=>batch(parts));
    catalog.set(species,template);
  }
  return catalog.get(species);
}
function movingPart(root,name,center,geo){
  const mesh=new T.Mesh(geo,creatureMaterial);
  mesh.name=name;mesh.position.set(...center);root.add(mesh);
  return {mesh,home:mesh.position.clone()};
}
function pose({mesh,home},m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  mesh.position.x+=(home.x+x-mesh.position.x)*m;
  mesh.position.y+=(home.y+y-mesh.position.y)*m;
  mesh.position.z+=(home.z+z-mesh.position.z)*m;
  mesh.rotation.x+=(rx-mesh.rotation.x)*m;
  mesh.rotation.y+=(ry-mesh.rotation.y)*m;
  mesh.rotation.z+=(rz-mesh.rotation.z)*m;
}
function phaseFor(seed){
  let hash=2166136261;
  for(const char of String(seed??0))hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return (hash>>>0)/4294967296*tau;
}
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;

export function createMarsCreature(species,seed=0){
  if(!isMarsSpecies(species))throw new Error('Unknown Mars creature');
  const template=getTemplate(species),isFox=species===MARS_FOX;
  creatureMaterial??=faunaMaterial();
  const root=new T.Group();
  root.name=species;root.userData.species=species;root.userData.revealPoints=template.reveal;
  const head=movingPart(root,'mars-creature-head',template.headAt,template.head);
  const body=movingPart(root,'mars-creature-torso',template.bodyAt,template.body);
  const tail=movingPart(root,'mars-creature-tail',template.tailAt,template.tail);
  const ears=template.ears?.map((geometry,i)=>movingPart(head.mesh,i?'mars-right-ear':'mars-left-ear',
    [template.earAt[0]*(i?1:-1),template.earAt[1],template.earAt[2]],geometry));
  const feet=[-1,1].flatMap(side=>[false,true].map(rear=>movingPart(root,
    (side<0?'mars-left-':'mars-right-')+(rear?'rear-foot':'front-foot'),
    [template.legX*side,template.legY,rear?template.legRear:template.legFront],template.foot)));
  const anchor=new T.Vector3(...template.anchor),phase=phaseFor(seed);
  let time=0;
  const gait=createToyStride(phase/tau),step={};
  function update(dt,{moving=false,speed=0,idle='rest',idleElapsed=0}={}){
    dt=visualTime(dt);time+=dt;
    const gain=poseAlpha(dt,13);
    gait.step(dt,moving?T.MathUtils.clamp(finite(speed)/.84,.22,1):0,isFox?1.28:.77,isFox?.84:.55);
    const drive=gait.drive,stride=gait.cycle*tau;
    const t=Math.max(0,finite(idleElapsed)),fade=moving?0:T.MathUtils.smoothstep(t,0,.5);
    const a=Math.sin(stride)*drive,breath=Math.sin(time*2.7+phase);
    const bounce=(1-Math.cos(2*stride))*(isFox?.032:.015)*drive;
    let nod=a*.07,look=0,tilt=a*.03,raised=bounce,neck=0,tailYaw=.14*breath;
    let earL=a*.13,earR=-a*.13,pawLift=0;
    const groomFoot=phase<Math.PI?0:2;
    if(isFox){
      if(idle==='sniff'){
        const sniff=(.5-.5*Math.cos(t*tau*2.15+phase))*fade;
        const pre=latentPulse(t,.53,.45);
        nod+=.25*fade+.12*sniff;raised-=.04*fade+.031*sniff;
        neck+=.031*sniff;earL+=.23*fade-.19*pre;earR+=.19*fade;tailYaw+=.14*sniff;
      }else if(idle==='groom'){
        const wash=(.5-.5*Math.cos(t*tau*1.65+phase))*fade;
        pawLift=.20*fade+.095*wash;raised-=.052*fade;nod+=.20*fade;
        look=(groomFoot===0?-.19:.19)*fade;tailYaw+=.11*wash;
      }else if(idle==='listen'||idle==='ear-flick'||idle==='look'){
        const scan=Math.sin(t*tau*.70+phase)*fade;
        look=.33*scan;tilt+=.10*scan;raised+=.024*fade;
        const earMoment=(t+phase/tau*.44)%1.88;
        earL+=.39*latentPulse(earMoment,.30,.23)*fade;earR+=.46*latentPulse(earMoment,1.06,.25)*fade;
      }else{
        look=Math.sin(t*tau*.28+phase)*fade*.14;
        earL+=.10*breath;earR-=.10*breath;
      }
    }else{
      const cycle=(.5-.5*Math.cos(t*tau*.46+phase))*fade;
      const tuck=idle==='shell'||idle==='hide'||idle==='sniff';
      const emerge=idle==='emerge';
      neck=tuck?-.19*cycle:(emerge?.146:.028)*cycle;
      nod+=(tuck?.21:emerge?-.15:-.056)*cycle;
      raised+=(tuck?-.055:emerge?.054:.016)*cycle;
      look=.18*Math.sin(t*1.6+phase)*fade*(tuck?.45:emerge?1:.34);
      tailYaw*=.38;
    }
    pose(head,gain,0,raised,neck,nod,look,tilt);
    pose(body,gain,0,0,0,a*.036,0,a*.038+breath*.009);
    const delayed=Math.sin(stride-.52)*drive;
    pose(tail,gain,0,bounce*.5,0,delayed*.12,tailYaw+delayed*.24,delayed*.045);
    if(ears){
      pose(ears[0],gain,0,0,0,earL,0,.14*earL);
      pose(ears[1],gain,0,0,0,earR,0,-.14*earR);
    }
    for(let i=0;i<4;i++){
      const offset=isFox?[0,.52,.50,.02][i]:[0,.23,.47,.72][i];
      sampleToyStep(step,gait.cycle+offset,isFox?.60:.71);
      const wash=i===groomFoot?pawLift:0;
      const lift=step.lift*(isFox?.112:.063)*drive;
      pose(feet[i],gain,0,lift+wash,step.reach*drive*(isFox?.104:.060)+wash*.29,
        -step.roll*drive*(isFox?.57:.32)-wash*1.9);
    }
  }
  return {root,anchor,update};
}
