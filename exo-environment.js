// Original procedural terrain, sky and optical spheres for the exoplanet catalog.
import * as T from 'three';
import {EXO_ZONES,EXO_STARS,isExoZone,isExoStar} from './exo-catalog.js';
import {makeSurveyGround,addSurveyFloor,surveySceneryClear,SURVEY_SKY_RADIUS} from './planet-environment.js';
import {brickTerrainMaterial,ORB_MOLD_GLSL} from './brick-environment.js';
import {createBrickBatch} from './brick-kit.js';

const fade=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp,TAU=2*Math.PI;
const EYE=[0,2.52,8],sqr=x=>x*x;
const reliefKinds=['rift','salt','fold','dune','crater','delta','shelf','jet','basin','braid','ridge','step','gyre','ripple','bowls','saddle','groove'];
const weatherKinds=['cinder','pearl','twilight','sundog','comet','drift','aurora','ring','rain','night','storm'];
const formKinds=['comb','fan','gate','arch','split','fork','stacks','islands','colonnade','reef','spires','terrace','wake','crown','bridge','sails'];
const radius=(x,z)=>Math.hypot(x,8-z);
const bell=(u,v,x,z,w,h)=>Math.exp(-sqr(u-x)/w-sqr(v-z)/h);
function crater(u,v,x,z,r,wide=.16){
  const q=Math.hypot(u-x,v-z)/r;
  return .49*Math.exp(-sqr((q-1)/wide))-.76*Math.max(0,1-q*q);
}
function ribbon(s,width){return Math.exp(-sqr(s/width));}
function wavePlate(value){
  const t=(value-Math.floor(value));
  return .74*fade(t,.05,.22)+.26*fade(t,.35,.82);
}
function shapeHeight(form,u,v,rhythm,phase){
  const a=u*.1*rhythm,b=v*.12*rhythm;
  switch(form){
    case 'rift': return -.88*ribbon(u-.27*v+3.1*Math.sin(b*.98+phase),4.4)
      +.41*ribbon(u-.27*v-6.5+3.1*Math.sin(b*.98+phase),5.0)+.24*Math.sin(a*1.7+b*.53);
    case 'salt': return -.46*bell(u,v,0,31,420,810)+.30*crater(u,v,1,42,21,.11)
      +.21*crater(u,v,-21,77,14,.095)+.07*Math.cos(a*1.83-b*1.56);
    case 'fold': return .48*Math.sin(a*3.1+b*.62+1.23*Math.sin(b*.83+phase))
      +.22*Math.sin(a*5.2-b*.19)*Math.sin(b*.58)+.31*bell(u,v,-16,48,180,430);
    case 'dune': return .51*sqr(.5+.5*Math.sin(b*2.7+.61*Math.sin(a*.79+phase)))
      +.23*Math.sin(a*1.43-b*1.22)-.22*ribbon(u+5*Math.sin(b*.51),4.0);
    case 'crater': return .44*crater(u,v,-13,28,10,.17)+.76*crater(u,v,17,48,15,.10)
      +1.20*crater(u,v,-29,81,18,.12)+.13*Math.sin(a*2.28-b);
    case 'delta': return -.54*ribbon(u-5.8*Math.sin(b*.47+phase),4.05)
      -.41*ribbon(u+7.5+v*.19+2.7*Math.sin(b*.83),3.7)
      +.38*bell(u,v,13,39,180,265)+.14*Math.sin(b*2.4+a);
    case 'shelf': return .63*wavePlate((u+6*Math.sin(b*.83))/12)-.24
      +.45*bell(u,v,-15,48,175,620)+.16*Math.sin(a*1.4-b*.8);
    case 'jet': return .44*Math.sin(b*2.7+a*.32)+.28*Math.sin(b*4.4-a*.7+phase)*Math.cos(a*.94)
      -.35*ribbon(u+12*Math.sin(b*.44),5.9);
    case 'basin': return -.76*bell(u,v,-5,37,390,490)+.21*crater(u,v,3,44,22,.20)
      +.64*bell(u,v,23,58,150,730)+.16*Math.sin(a*.78-b*1.8);
    case 'braid': return -.39*ribbon(u-5*Math.sin(b*.92),2.6)-.34*ribbon(u+6*Math.sin(b*.92+phase),3)
      +.31*ribbon(u-11+8*Math.cos(b*.48),4.6)+.19*Math.sin(b*2.3+a*1.68);
    case 'ridge': return .88*ribbon(u-13-6*Math.sin(b*.71),4.3)
      +.69*ribbon(u+16-4.1*Math.cos(b*.52),5.5)-.27*bell(u,v,0,39,92,630)+.13*Math.sin(b*3.1);
    case 'step': return .52*wavePlate((v+u*.44+4.4*Math.sin(a*.74))/11)-.20
      +.34*wavePlate((u-v*.27)/14)+.18*Math.cos(b*.82+a*2.1);
    case 'gyre': return .47*Math.sin(.33*Math.hypot(u-17,v-39)*rhythm
      +2*Math.atan2(v-39,u-17)+phase)+.23*Math.cos(a*.51+b*2.1);
    case 'ripple': return .38*Math.cos(b*2.1+.92*Math.sin(a*1.24+phase))
      +.31*Math.sin(a*1.71+b*2.12)+.24*bell(u,v,-17,41,300,370);
    case 'bowls': return .56*crater(u,v,-15,35,12,.14)+.64*crater(u,v,16,50,16,.20)
      +.91*crater(u,v,0,77,20,.17)+.18*Math.cos(a*2.0+b*.8);
    case 'saddle': return .60*bell(u,v,-21,38,140,590)+.74*bell(u,v,18,53,165,490)
      -.42*ribbon(u+4*Math.sin(b*.51),5.3)*bell(u,v,0,44,800,540)+.20*Math.sin(a*.91+b*1.3);
    case 'groove': return -.48*sqr(.5+.5*Math.sin(a*3.9+b*.55+phase))
      +.20*Math.cos(a*1.4-b*.53)+.61*bell(u,v,-19,52,170,490);
    default: throw new RangeError('Unknown exoplanet relief '+form);
  }
}
function terrainModel(zone){
  const {relief,turn,reach,rhythm}=zone.terrain,co=Math.cos(turn),si=Math.sin(turn);
  const phase=(zone.ordinal*.71)%TAU,air=zone.atmospheric;
  const xy=(x,z)=>{const v=8-z;return [x*co+v*si,v*co-x*si];};
  function height(x,z){
    const d=radius(x,z),a=Math.abs(Math.atan2(x,8-z));
    const [u,v]=xy(x,z);
    const curved=-(x*x+sqr(z+2))/((air?760:615)+310*fade(d,72,131));
    const near=fade(d,4,24),deep=fade(d,46,74),rim=fade(d,76,108);
    const shape=shapeHeight(relief,u,v,rhythm,phase)*reach;
    const skyline=.54*shapeHeight(relief,u*.61-3,v*.72+11,rhythm*.82,phase+1.7)
      +.91*bell(u,v,-29,83,625,550)+.64*bell(u,v,25,97,510,405)
      +.68*Math.max(0,Math.sin(v*.12+u*.09+phase));
    const rough=curved+(air?-.22:0)+near*(.56+.86*deep)*shape+rim*(air?1.9:3.1)*skyline
      +.031*Math.sin(u*2.77+v*1.4)*Math.cos(v*1.78-u*.51);
    // Keep genuine near and deep body rays open over the same triangulated bed.
    // Rare external shelves emerge only beyond the capture ground.
    const lane=fade(a,.17,.265)*(1-fade(a,.83,.97))*fade(d,5.5,10.5)*(1-fade(d,79,93));
    const bench=(air?-.13:.14)-.019*(d-25)+.12*Math.sin(u*.19+v*.16+phase)
      +.085*Math.cos(u*.28-v*.21)+(air?.10:.08)*Math.sin(v*.37);
    return lerp(rough,bench,lane);
  }
  return {height,xy};
}

let sphereCache=null;
function sphere(){return sphereCache??=(new T.SphereGeometry(1,36,23));}
const GLOBE_VERTEX='varying vec3 modelSphere;void main(){modelSphere=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
function rgb(hex){return new T.Color(hex);}
function globePaint(planet,star){
  const palette=planet?.palette??star.palette;
  return new T.ShaderMaterial({
    uniforms:{base:{value:rgb(palette[0])},dark:{value:rgb(planet?palette[1]:palette[2])},accent:{value:rgb(planet?palette[2]:palette[1])},
      phase:{value:planet?planet.terrain.turn:star.signature*.63},type:{value:planet?reliefKinds.indexOf(planet.terrain.relief):star.signature},stellar:{value:star?1:0}},
    vertexShader:GLOBE_VERTEX,
    fragmentShader:[
      'varying vec3 modelSphere;uniform vec3 base,dark,accent;uniform float phase,type,stellar;',
      ORB_MOLD_GLSL,
      'void main(){',
      'vec3 p=normalize(modelSphere);float a=phase;vec3 q=vec3(cos(a)*p.x-sin(a)*p.z,p.y,sin(a)*p.x+cos(a)*p.z);',
      'float ripple=sin(q.x*(7.+type*.31)+q.z*7.9)*cos(q.y*13.-q.z*5.5);',
      'float shift=sin(q.y*(16.+mod(type,8.))+q.x*3.1+2.*ripple);',
      'float shelf=smoothstep(-.47,.54,sin(q.z*11.+q.x*7.+phase)+.47*sin(q.y*7.8-q.z*4.2));',
      'float bruise=smoothstep(.22,.91,sin(q.x*4.1+q.y*2.56)*sin(q.z*5.3-q.y*4.3));',
      'vec3 c=mix(base,dark,(.24+.36*shelf+.17*bruise)*(.76+.24*shift));',
      'c=mix(c,accent,.19+.22*smoothstep(-.22,.84,shift));',
      'float light=max(0.,dot(p,normalize(vec3(-.62,.65,.56))));',
      'if(stellar>.5){float mesh=sin(q.y*(12.+type*1.7)+q.x*15.1+4.*ripple);',
      'float cells=.5+.5*sin(q.z*27.+q.y*13.+ripple*8.)*cos(q.x*23.-q.y*14.);',
      'c=mix(dark,base,.46+.32*shift+.14*cells);c=mix(c,accent,.20+.34*smoothstep(-.15,.84,mesh));',
      'c*=.82+.18*sqrt(light);',
      '}else{c*=.35+.70*pow(light,.58);c+=accent*.10*max(0.,dot(p,normalize(vec3(.63,-.2,.72))));}',
      'gl_FragColor=vec4(clamp(toyGlobeFinish(c,p),0.,1.),1.);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),toneMapped:false,fog:false,
  });
}
function corona(color,signature){
  const material=new T.ShaderMaterial({uniforms:{tint:{value:rgb(color)},phase:{value:signature*.83}},
    vertexShader:'varying vec3 n;varying vec3 e;varying vec3 p;void main(){p=position;n=normalize(normalMatrix*normal);vec4 at=modelViewMatrix*vec4(position,1.);e=normalize(-at.xyz);gl_Position=projectionMatrix*at;}',
    fragmentShader:['varying vec3 n,e,p;uniform vec3 tint;uniform float phase;',
      'void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(e))),2.1);',
      'float arches=.65+.35*sin(p.y*(8.+phase)+p.x*6.+sin(p.z*6.+phase)*2.);',
      'gl_FragColor=vec4(tint,.25*rim*arches);','#include <colorspace_fragment>','}'].join('\n'),
    transparent:true,depthWrite:false,toneMapped:false,
  });
  const shell=new T.Mesh(sphere(),material);shell.name='exo-stellar-corona';shell.scale.setScalar(1.16);
  return shell;
}
/** Only the opaque unit sphere participates in transit and star observation. */
export function createExoGlobe(id){
  const planet=isExoZone(id)?EXO_ZONES[id]:null,star=isExoStar(id)?EXO_STARS[id]:null;
  if(!planet&&!star)throw new RangeError('Unknown exoplanet or host '+id);
  const root=new T.Group(),globe=new T.Mesh(sphere(),globePaint(planet,star)),materials=[globe.material],geometries=[];
  const visualRadius=planet?.ring|| (star?1.16:1);
  root.name=id+'-procedural-globe';root.userData.visualRadius=visualRadius;globe.name=id+'-opaque-unit-disc';root.add(globe);
  if(star){
    const shell=corona(star.palette[2],star.signature);materials.push(shell.material);root.add(shell);
  } else if(planet.ring){
    const ring=new T.Group();ring.name='exo-authored-planet-rings';
    const width=planet.ring-1.10;
    for(const [a,b,tint,opacity] of [[.06,.43,planet.palette[2],.54],[.50,.68,planet.palette[1],.41],[.75,1,planet.palette[3],.38]]){
      const geometry=new T.RingGeometry(1.10+a*width,1.10+b*width,72),material=new T.MeshBasicMaterial({color:tint,
        transparent:true,opacity,side:T.DoubleSide,depthWrite:false,toneMapped:false,fog:false});
      const band=new T.Mesh(geometry,material);ring.add(band);materials.push(material);geometries.push(geometry);
    }
    ring.rotation.set(1.05+planet.terrain.turn*.25,-.08,planet.terrain.turn*.48);root.add(ring);
  }
  let disposed=false;
  return {root,globe,visualRadius,dispose(){
    if(disposed)return;disposed=true;root.removeFromParent();root.clear();
    for(const mat of materials)mat.dispose();for(const geo of geometries)geo.dispose();
  }};
}
export function createExoStarGlobe(id){
  if(!isExoStar(id))throw new RangeError('Unknown observational host '+id);
  return createExoGlobe(id);
}

function skyShell(zone){
  const [,low,bright,lower,upper]=zone.palette;
  const shader=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{bottom:{value:rgb(lower)},top:{value:rgb(upper)},ink:{value:rgb(low)},rim:{value:rgb(bright)},
      tilt:{value:zone.sky.turn},style:{value:weatherKinds.indexOf(zone.sky.weather)},phase:{value:zone.ordinal*.36}},
    vertexShader:GLOBE_VERTEX,
    fragmentShader:[
      'varying vec3 modelSphere;uniform vec3 bottom,top,ink,rim;uniform float tilt,style,phase;',
      'float mesa(float y,float mid,float w){return exp(-pow(abs(y-mid)/w,2.));}',
      'void main(){vec3 p=normalize(modelSphere);float y=p.y;float x=p.x;',
      'float wave=sin(p.x*7.6+p.z*6.7+phase)*.55+.45*sin(p.z*13.4-p.x*11.+phase*.61);',
      'float drift=y+tilt*.23*x;vec3 c=mix(bottom,top,smoothstep(-.20,.57,y));',
      'float f=0.,shadow=0.;',
      'if(style<.5){f=.42*mesa(drift,.09+.052*wave,.049)+.25*mesa(y,-.05,.075);shadow=.28*mesa(drift,.14+.042*wave,.022);}',
      'else if(style<1.5){f=.36*mesa(drift,.12+.026*wave,.076)+.18*mesa(y,.026,.032);shadow=.09*mesa(y,.21,.068);}',
      'else if(style<2.5){f=.38*mesa(drift,.06,.065)+.13*mesa(y,.31+.026*wave,.047);shadow=.27*mesa(drift,.18,.066);}',
      'else if(style<3.5){float d=length(vec2(x+.38,(y-.18)*1.12));f=.24*mesa(d,.20,.027)+.31*mesa(d,.13,.075)+.17*mesa(y,-.004,.07);shadow=.12*mesa(y,.10+.035*wave,.033);}',
      'else if(style<4.5){f=.31*mesa(drift+.15*x,.16+.059*wave,.024)+.24*mesa(y,.04,.055);shadow=.15*mesa(drift,.29,.06);}',
      'else if(style<5.5){f=.30*mesa(drift,.10+.055*wave,.056)+.27*mesa(drift,.24+.047*wave,.044);shadow=.19*mesa(y,-.03,.095);}',
      'else if(style<6.5){float fold=.28+.058*sin(x*9.+phase)+.071*x;f=.46*mesa(drift,fold,.033)+.25*mesa(drift,fold+.055,.057)+.10*mesa(y,.06,.074);shadow=.27*mesa(y,.18,.055);}',
      'else if(style<7.5){float d=length(vec2(x-.26,(y-.28)*1.9));f=.41*mesa(d,.49,.034)+.22*mesa(d,.55,.028)+.19*mesa(y,.025,.060);shadow=.17*mesa(y,.14,.04);}',
      'else if(style<8.5){f=.30*mesa(y,.08+.034*wave,.083)+.16*mesa(y,.24,.055);shadow=.25*mesa(drift,.19+wave*.072,.031);}',
      'else if(style<9.5){f=.22*mesa(drift,-.015,.113)+.12*mesa(drift,.25+.065*wave,.029);shadow=.19*mesa(y,.07+.051*wave,.04);}',
      'else{float roll=sin(drift*30.+wave*3.6+phase);f=(.26+.13*roll)*mesa(y,.09,.133)+.18*mesa(drift,.31+.069*wave,.046);shadow=.25*mesa(drift,.20+.05*wave,.049);}',
      'c=mix(c,ink,shadow*.74);c=mix(c,rim,clamp(f,0.,.61));',
      'gl_FragColor=vec4(clamp(c,0.,1.),1.);','#include <colorspace_fragment>','}',
    ].join('\n'),
  });
  const dome=new T.Mesh(sphere(),shader);dome.name=zone.id+'-directional-sky';
  dome.position.set(...EYE);dome.scale.setScalar(SURVEY_SKY_RADIUS);
  dome.renderOrder=-100;dome.frustumCulled=false;return dome;
}

function pieceBatch(parent,zone,ground,occluders){
  const {landmark,turn,reach}=zone.terrain,[base,ink,bloom]=zone.palette;
  const form=formKinds.indexOf(landmark),air=zone.atmospheric;
  const structural=createBrickBatch(parent,{name:zone.id+'-formation-'+landmark,roughness:.56});
  const scenes=air?createBrickBatch(parent,{name:zone.id+'-layered-vapor-'+landmark,roughness:.69}):null;
  const actual=[];
  const add=(batch,x,z,y,yaw,scale)=>{
    const C=Math.cos(yaw),S=Math.sin(yaw);
    return (kind,color,lx,ly,lz,w,h,d,r=0,tilt=0)=>{
      const lyScale=batch===scenes?.88:1;
      batch.add(kind,color,x+(lx*C+lz*S)*scale,y+ly*scale*lyScale,z+(lz*C-lx*S)*scale,
        w*scale,h*scale*lyScale,d*scale,0,yaw+r,tilt);
    };
  };
  function assemble(batch,x,z,y,yaw,s,size,variant){
    const q=add(batch,x,z,y,yaw,s),l=.89+.09*variant;
    switch(landmark){
      case 'comb':
        q('tile',ink,0,.13,0,4,.34,1.9);
        for(let i=0;i<5;i++){const t=i/4;q('slope',i%2?base:bloom,-1.7+i*.82,.42+1.85*t,.11*i,.68,1.1+.64*t,1.18,0,(t-.5)*.24);}
        break;
      case 'fan':
        for(let i=0;i<5;i++){const t=i/4;q('tile',i%2?base:ink,0,.14+i*.34,-.81*t,4.2-2*t,.34,1.8-1.1*t,(i-2)*.17);}
        q('plate',bloom,-.40,1.58,-.54,1.48,.16,.8,-.25);break;
      case 'gate':
        q('tile',ink,0,.06,0,4.8,.22,1.92);
        for(const v of [-1,1]){q('tile',ink,v*1.45,.64,0,1.12,1.22,1.44,.15*v);q('tile',base,v*1.3,1.72,-.06,.86,1.12,1.18,.19*v);}
        q('tile',base,0,2.29,-.09,3.54,.48,1.19,.08);q('slope',bloom,-.65,2.59,-.22,1.68,.22,.85,.11);break;
      case 'arch':
        for(const v of [-1,1]){q('tile',ink,v*1.63,.32,0,1.1,.69,1.45,.11*v);q('slope',base,v*1.27,1.19,-.10,.99,1.1,1.23,.32*v,.18*v);q('tile',bloom,v*.92,1.88,-.15,1.13,.37,1.05,.20*v,.18*v);}
        q('tile',base,0,2.03,-.20,1.28,.39,1.01,.07);break;
      case 'split':
        q('tile',ink,-.75,.11,0,3.71,.31,2.05);
        q('slope',base,-1.24,1.11,-.10,1.07,2.03,1.48,-.38,.22);
        q('tile',bloom,-1.69,2.12,-.42,.77,.44,1.02,-.40,.26);
        q('slope',ink,1.08,.82,.22,1.55,1.57,1.67,.43,-.23);break;
      case 'fork':
        q('tile',ink,0,.22,.25,1.61,.54,3.00);
        for(const v of [-1,1]){q('tile',base,v*.74,.56,-.88,1.36,.51,2.70,-v*.39);q('slope',v<0?bloom:base,v*1.57,1.13,-1.54,1.01,1.23,1.7,-v*.44);}
        break;
      case 'stacks':
        for(let i=0;i<4;i++){const x=-1.64+i*.99, h= .77+(.65+i*.37)*l;
          q('tile',ink,x,.30,-.13*i,1.14,.65,1.34,.08*i);q('tile',base,x,h*.68,-.08*i,.80,h,.98,.14*i);
          q('tile',bloom,x-.14,h*1.15+.15,-.08*i,.68,.26,.78,.20*i);}
        break;
      case 'islands':
        for(let i=0;i<5;i++){const f=i/4;q('tile',i%2?base:ink,-1.7+3.2*f,.08+i*.26,-.1-i*.45,2.34-.82*f,.32,1.30,-i*.17);
          if(i%2===0)q('plate',bloom,-1.85+3.2*f,.29+i*.26,-.2-i*.45,1.54-.68*f,.10,.95,-i*.17);}
        break;
      case 'colonnade':
        for(let i=0;i<4;i++){const v=-1.66+i*1.12;q('tile',ink,v,.24,0,.89,.53,1.05);
          q('tile',i%2?bloom:base,v,1.20+.12*i,-.06*i,.54,1.76+.22*i,.82,.12*i,.06*(i-2));}
        q('tile',base,.14,2.17,-.22,4.26,.34,.76,.10,.035);break;
      case 'reef':
        for(let i=0;i<7;i++){const t=i/6,a=TAU*t;const h=(.75+.93*Math.abs(Math.sin(a+size)))*l;
          q('slope',i%3===0?bloom:i%3===1?base:ink,1.71*Math.sin(a),h*.46,1.05*Math.cos(a),.68,h,.96,a,.14*Math.cos(a));}
        q('tile',ink,0,.20,0,1.4,.51,1.05,.21);break;
      case 'spires':
        for(const [px,pz,h] of [[-1.58,.22,1.65],[-.44,-.76,2.9],[1.13,.24,2.14],[1.70,-.82,1.24]]){
          q('tile',ink,px,.27,pz,1.2,.54,1.3,.21);
          q('tile',base,px,h*.43,pz,.71,h*.86,.93,.33);
          q('slope',bloom,px-.12,h*.96,pz-.12,.62,h*.40,.65,.43,.12);
        }break;
      case 'terrace':
        for(let i=0;i<4;i++)q('tile',i===3?bloom:i%2?base:ink,-.20*i,.18+.39*i,-.23*i,4.78-.71*i,.44,2.62-.32*i,.08*i);
        q('slope',bloom,1.07,1.27,-.55,1.02,.41,1.21,.42);break;
      case 'wake':
        for(let i=0;i<6;i++)q('tile',i%2?bloom:base,-1.73+i*.67,.11+i*.32,-.32*i,2.3-.22*i,.29,1.25+.08*i,-.1*i,-.02*i);
        break;
      case 'crown':
        for(let i=0;i<7;i++){const a=.5+i*.77,h=.43+.53*Math.sin(i*.86)**2;
          q('tile',ink,1.50*Math.cos(a),.15,1.44*Math.sin(a),1.25,.33,1.24,a);
          q('slope',i%3?base:bloom,1.48*Math.cos(a),.34+.48*h,1.42*Math.sin(a),1.08,h,.88,a,.18);}
        break;
      case 'bridge':
        for(const v of [-1,1]){q('tile',ink,v*1.46,.42,0,1.72,.80,1.77);q('slope',base,v*1.51,.94,-.08,1.48,.68,1.49,v*.47);}
        q('tile',base,0,1.26,-.10,4.4,.30,1);
        for(let i=0;i<5;i++)q('plate',bloom,-1.52+i*.76,1.47,-.09,.55,.12,1.08,.06);break;
      case 'sails':
        for(let i=0;i<4;i++){q('tile',ink,-1.42+i*.92,.17,.18-i*.28,.84,.35,1.26,.20*i);
          q('slope',i%2?bloom:base,-1.42+i*.92,.85+i*.28,.18-i*.28,.69,1.24+.40*i,.90,.25*i,-.20);}
        break;
      default: throw new RangeError('Unknown exoplanet formation '+landmark);
    }
  }

  // Real relief in at least one unobstructed near-centre landmark. Preserve
  // the independent solar portal ray and the wide protected hunting lanes.
  const a=-.128-turn*.019,d=38.8+(zone.ordinal%7)*1.24;
  const x=Math.sin(a)*d,z=8-Math.cos(a)*d;
  const scale=Math.min(1.04,.81+reach*.16);
  if(air){
    assemble(scenes,x,z,ground(x,z)+.40,turn,scale,1,1);
    const vapor=add(scenes,x,z,ground(x,z)+.04,turn,scale);
    vapor('tile',ink,0,-.08,0,5.5,.21,2.8);
  }else if(surveySceneryClear(x,z,2.9*scale)){
    assemble(structural,x,z,ground(x,z)+.03,turn,scale,1,1);
  }
  // Low molded contour brushes in the foreground never grow into a marker
  // or an opaque blade across a lane.
  for(let i=0;i<12;i++){
    const side=i%2?-1:1,dist=10+i*2.07,az=side*(.81+.043*Math.sin(i+turn));
    const x=Math.sin(az)*dist,z=8-Math.cos(az)*dist;
    const target=air?scenes:structural,match=Math.sin((i+1)*(form+2)*.58);
    const pad=add(target,x,z,ground(x,z)+.028,turn+side*.22,1);
    pad('tile',i%3===0?bloom:i%2?base:ink,0,0,0,1.30+match*.37,air?.095:.14,.41+Math.abs(match)*.19,side*.12);
  }
  // Deep formations are legitimately three-dimensional behind the two 76u
  // lanes. Use only a handful of dense silhouettes, not meshes per stud.
  for(let i=0;i<9;i++){
    const side=i%2?-1:1,v=i/8,phase=zone.ordinal*.36+i*1.13;
    const angle=side*(.41+.30*v+.065*Math.sin(phase));
    const depth=94.4+i*3.12+(zone.ordinal%3)*1.5;
    const x=depth*Math.sin(angle),z=8-depth*Math.cos(angle);
    const s=(air?1.65:1.55)+.50*v+reach*.27,maxRadius=s*3.5;
    if(!air&&!surveySceneryClear(x,z,maxRadius))continue;
    const y=ground(x,z)+(air?1.24+.70*Math.sin(phase):.07);
    assemble(air?scenes:structural,x,z,y,side*.34+turn*.59+v*.24,s,phase,i/3);
    if(air){
      const base=add(structural,x,z,ground(x,z),turn,s);
      if(i%2===0)base('tile',ink,0,.04,0,5.2,.14,2.2);
      const veil=add(scenes,x,z,y+.011,side*.41+turn,1.05*s);
      veil('tile',i%3?baseColor(zone):bloom,0,.64,-.42,5.93,.34,2.71,turn*.11);
    }
  }
  actual.push(...structural.finish());occluders.push(...actual);
  if(scenes)for(const mesh of scenes.finish()){
    mesh.material.transparent=true;mesh.material.opacity=.47;mesh.material.depthWrite=false;mesh.renderOrder=2;
  }
  return {dispose(){structural.dispose();scenes?.dispose();}};
}
function baseColor(zone){return zone.palette[0];}

export function createExoEnvironment(id,scene){
  if(!isExoZone(id))throw new RangeError('Unknown exoplanet '+id);
  const zone=EXO_ZONES[id],{atmospheric,palette}=zone,[base,ink,bloom,horizon,zenith]=palette;
  const {height,xy}=terrainModel(zone),ground=makeSurveyGround(height,{id});
  const owned=[],tiles=[],occluders=[];
  const register=object=>{owned.push(object);scene.add(object);return object;};
  scene.background=rgb(zenith);scene.fog=new T.FogExp2(horizon,zone.sky.fog);
  const sky=register(skyShell(zone));
  const host=EXO_STARS[zone.starId],star=createExoStarGlobe(zone.starId),dir=host.direction;
  const sight=166,alt=dir.pitch+Math.atan2(.72-2.52,8);
  star.root.position.set(Math.sin(dir.yaw)*Math.cos(alt)*sight,EYE[1]+Math.sin(alt)*sight,
    EYE[2]-Math.cos(dir.yaw)*Math.cos(alt)*sight);
  star.root.scale.setScalar(5.1+(host.signature%3)*.65);star.root.name=zone.starId+'-landscape-host';register(star.root);
  const fill=register(new T.HemisphereLight(rgb(horizon).lerp(rgb(0xb8cdea),.54),rgb(ink).lerp(rgb(0x596887),.48),atmospheric?1.29:1.11));
  fill.name=id+'-fill';
  const key=register(new T.DirectionalLight(rgb(bloom).lerp(rgb(atmospheric?0xe7eeff:0xffe6c6),.64),atmospheric?1.65:2.08));
  key.position.set(-11+zone.terrain.turn*7,13,10);
  const rim=register(new T.DirectionalLight(rgb(horizon).lerp(rgb(0xabbbec),.58),.67));
  rim.position.set(6,5,-11);
  const tint=new T.Color(),cap=rgb(base),seam=rgb(ink),gloss=rgb(bloom);
  const terrainMaterial=brickTerrainMaterial({step:1.56+(zone.ordinal%6)*.12,atmospheric,stagger:zone.ordinal%5!==3});
  const contains=addSurveyFloor({id,ground,material:terrainMaterial,atmospheric,occluders,
    register(tile){tiles.push(tile);return register(tile);},
    paint(x,z,h){
      const d=radius(x,z),[u,v]=xy(x,z),q=zone.terrain.rhythm;
      const veins=.5+.5*Math.sin(u*.33*q+v*.18+.61*Math.sin(v*.12));
      const crowned=fade(veins,.40,.91)*(.11+.12*fade(d,22,93));
      const cut=(1-fade(veins,.06,.55))*(.13+.10*fade(d,18,66));
      tint.copy(cap).lerp(seam,cut).lerp(gloss,crowned);
      const press=.96+.043*Math.sin(u*2.04+v*1.09)*Math.cos(v*1.59);
      return tint.multiplyScalar(press+Math.max(-.11,Math.min(.07,h*.027)));
    }
  });
  const districts=pieceBatch(scene,zone,ground,occluders);
  let disposed=false;
  return {ground,contains,occluders,atmospheric,footprint:ground.footprint,dispose(){
    if(disposed)return;disposed=true;
    districts.dispose();star.dispose();sky.material.dispose();terrainMaterial.dispose();
    for(const tile of tiles)tile.geometry.dispose();for(const object of owned)object.removeFromParent();
  }};
}
