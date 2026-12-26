import * as T from 'three';
import {createBrickBatch} from './brick-kit.js';
import {addBrickTerraces,brickTerrainMaterial,brickStrataMaterial,ORB_MOLD_GLSL} from './brick-environment.js';

const PROFILES=Object.freeze({
  mercury:{mode:0,top:0x100c19,horizon:0x53423e,base:0x8c817b,dark:0x47434a,accent:0xb8a69a,fog:0x625353,density:.0124,sun:0xffe6c3,ambient:0x939097},
  venus:{mode:1,top:0x794725,horizon:0xe9a053,base:0xa96736,dark:0x644231,accent:0xd9a35a,fog:0xca874d,density:.0127,sun:0xffd4a0,ambient:0xa58060},
  earth:{mode:2,top:0x447cb4,horizon:0xb8dbe2,base:0x56834a,dark:0x263e34,accent:0xada988,fog:0x9ababf,density:.014,sun:0xffeecb,ambient:0x8ba9a5},
  jupiter:{mode:3,top:0x381f38,horizon:0xe2a587,base:0xc38d71,dark:0x704452,accent:0xfce2b3,fog:0xce9580,density:.0134,sun:0xffdcc4,ambient:0xb097a6},
  saturn:{mode:4,top:0x2d233b,horizon:0xc4aa89,base:0xb49571,dark:0x766477,accent:0xf0dcad,fog:0xc1aa91,density:.0134,sun:0xffedc4,ambient:0xa4a4b9},
  uranus:{mode:5,top:0x102e4c,horizon:0x83cacc,base:0x6da8b7,dark:0x467898,accent:0xbfecee,fog:0x79b2c4,density:.0138,sun:0xdcf8ff,ambient:0x7d9ecc},
  neptune:{mode:6,top:0x0a102d,horizon:0x4568b6,base:0x3867a8,dark:0x282e67,accent:0x729bdc,fog:0x345283,density:.0130,sun:0xc6deff,ambient:0x7286bf},
});
// Key/fill/rim are color-graded independently of terrain and the existing fog distances.
const LIGHTS=Object.freeze([
  [0xffe0b2,2.32,0xc3cae2,.96,0x9eaedb,.67], // Mercury: warm bare graphite
  [0xffd5a5,2.05,0xf6daba,1.00,0xd5b4ef,.55], // Venus: honey and dusty lavender
  [0xffebcc,2.12,0xd9edff,1.09,0xb6d6ee,.60], // Earth: cool sky over moss
  [0xffe0c6,1.92,0xe9ddd9,1.23,0xa7bcec,.73], // Jupiter: warm decks, blue-gold edge
  [0xffe9bd,1.85,0xf0e3ce,1.22,0xc2b7e5,.69], // Saturn: pale gold with lavender rim
  [0xdaf6ff,1.92,0xdce9fa,1.21,0xf1d1b3,.63], // Uranus: aqua with warm bounce
  [0xc6deff,1.89,0xc7d4ee,1.20,0xe0b2cc,.75], // Neptune: cobalt and a soft rose rim
]);
const CRATERS=[[-2.0,-.8,1.3],[5,-5.7,1.7],[-8,-9.6,2.4],[10,-12.5,2.25],[-3.4,-20.3,3.8],[16,-26,4.2],[-16.1,-15,2.5]];
const SHADER_NOISE=[
  'float hash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}',
  'float noise3(vec3 p){vec3 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(b),hash(b+vec3(1.,0.,0.)),f.x),mix(hash(b+vec3(0.,1.,0.)),hash(b+vec3(1.,1.,0.)),f.x),f.y),mix(mix(hash(b+vec3(0.,0.,1.)),hash(b+vec3(1.,0.,1.)),f.x),mix(hash(b+vec3(0.,1.,1.)),hash(b+vec3(1.,1.,1.)),f.x),f.y),f.z);}',
  'float fbm(vec3 p){return .57*noise3(p)+.28*noise3(p*2.15+vec3(5.,-1.,3.))+.15*noise3(p*4.4-vec3(4.,2.,11.));}',
].join('\n');

function riverX(z){return -.7+1.65*Math.sin(z*.145+.6)+.042*z;}
function swell(x,z,a,b,w){return Math.exp(-((x-a)*(x-a)+(z-b)*(z-b))/w);}
function elevation(mode,x,z){
  const small=.028*Math.sin(x*5.13+z*2.6)+.016*Math.cos(z*8.9-x*4.4);
  const extra=mode===2?0:T.MathUtils.smoothstep(Math.hypot(x,8-z),74,136)*(mode<3?230:380);
  const base=-(x*x+(z+2)*(z+2))/((mode<3?470:780)+extra);
  if(mode===0){
    let h=base+small+.21*Math.sin(x*.45-z*.32);
    for(const [cx,cz,r] of CRATERS){
      const d=Math.hypot(x-cx,z-cz)/r;h+=r*(.15*Math.exp(-52*(d-1)*(d-1))-.61*Math.max(0,1-d*d));
    }
    return h;
  }
  if(mode===1)return base+small+.31*Math.sin(z*.49+.22*x)+.38*Math.cos(x*.38-z*.16)+.92*swell(x,z,-11,-13,15)+1.4*swell(x,z,12,-19,21);
  if(mode===2){
    const channel=Math.exp(-((x-riverX(z))*(x-riverX(z)))/3.2);
    return base+.19+small+.21*Math.sin(x*.39-z*.27)-.88*channel+2.55*swell(x,z,-16,-16,48)+3.3*swell(x,z,16,-24,67);
  }
  if(mode===3)return base-.46+.22*Math.sin(z*.63+x*.14)+.13*Math.sin(z*.31-x*.55)+.72*swell(x,z,11,-14,28)+.46*swell(x,z,-11,-13,20);
  if(mode===4)return base-.42+.19*Math.sin(Math.hypot(x*.65,z+15)*.71)+.24*Math.cos(x*.41+z*.37)+.68*swell(x,z,-9,-11,25);
  if(mode===5)return base-.35+.23*Math.sin((x+z)*.58)+.19*Math.sin(z*.33-x*.47)+.56*swell(x,z,10,-10,31)+.75*swell(x,z,-14,-19,29);
  return base-.36+.33*Math.sin(x*.41+z*.54)+.22*Math.sin(z*.39-x*.37)+.81*swell(x,z,-7,-13,16)+.66*swell(x,z,11,-17,32);
}



// Scope lens travel, fauna and portals are owned by the caller. The authored
// ground below uses the same fixed optical origin (0, 2.52, 8).
const CHUNK=16;
const ORIGINAL_FOOTPRINT=Object.freeze({minX:-48,maxX:48,minZ:-56,maxZ:8});
export const SURVEY_FOOTPRINT=Object.freeze({minX:-112,maxX:112,minZ:-136,maxZ:8});
export const SURVEY_SKY_RADIUS=230;
const surveyDepth=(x,z)=>Math.hypot(x,8-z);
const fade=T.MathUtils.smoothstep;
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
function surveyCloudOpening(x,z){
  const radial=surveyDepth(x,z);
  const bearing=Math.abs(Math.atan2(x,8-z));
  if(radial<62||(radial<83&&bearing>=.49&&bearing<=.88))return false;
  const front=-54-4.9*Math.sin(x*.15)-3*Math.cos(x*.26+.65);
  return z<front&&Math.sin(z*.29+x*.18+.90*Math.sin(x*.25))+.49*Math.cos(x*.29-z*.14)>.27;
}
function cutsAt(id,x,z,expanded){
  if(!expanded)return 24;
  if(id==='moon'){
    if(Math.abs(x)<32&&z>-40)return 56;
    if(Math.abs(x)<48&&z>-56)return 28;
    return Math.abs(x)<80&&z>-88?14:7;
  }
  if(Math.abs(x)<48&&z>-56)return 24;
  return Math.abs(x)<80&&z>-88?12:6;
}

/** One source of truth for rendered tiles and real floor heights. At each
 * mixed-LOD border the finer edge interpolates the coarser edge sample;
 * all fine edge vertices therefore lie on the exact adjacent triangle side. */
export function makeSurveyGround(height,{id='',expanded=id!=='earth'}={}){
  const footprint=expanded?SURVEY_FOOTPRINT:ORIGINAL_FOOTPRINT;
  const {minX,maxX,minZ,maxZ}=footprint;
  const cols=(maxX-minX)/CHUNK,rows=(maxZ-minZ)/CHUNK,tiling=[];
  const tileAt=(i,j)=>i<0||j<0||i>=cols||j>=rows?null:tiling[i*rows+j];
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=minX+i*CHUNK,z=minZ+j*CHUNK,cuts=cutsAt(id,x+CHUNK/2,z+CHUNK/2,expanded);
    const step=CHUNK/cuts;
    tiling.push({i,j,x,z,cuts,step,stride:cuts+1,y:new Float32Array((cuts+1)**2)});
  }
  function stitchedEdge(x,z,base,across,coarse){
    const step=CHUNK/coarse,unit=(across-base)/step,cell=Math.min(coarse-1,Math.floor(unit));
    const a=base+cell*step,b=a+step;
    const px=x==null?a:x,pz=z==null?a:z;
    return lerp(height(px,pz),height(x==null?b:x,z==null?b:z),unit-cell);
  }
  for(const tile of tiling){
    const {i,j,x,z,cuts,step,stride,y}=tile;
    const west=tileAt(i-1,j)?.cuts??cuts,east=tileAt(i+1,j)?.cuts??cuts;
    const north=tileAt(i,j-1)?.cuts??cuts,south=tileAt(i,j+1)?.cuts??cuts;
    for(let v=0;v<=cuts;v++)for(let u=0;u<=cuts;u++){
      const tx=x+u*step,tz=z+v*step;
      // Corners coincide on both grids; no interpolation is needed there.
      const corner=(u===0||u===cuts)&&(v===0||v===cuts);
      let h;
      if(!corner&&u===0&&west<cuts)h=stitchedEdge(tx,null,z,tz,west);
      else if(!corner&&u===cuts&&east<cuts)h=stitchedEdge(tx,null,z,tz,east);
      else if(!corner&&v===0&&north<cuts)h=stitchedEdge(null,tz,x,tx,north);
      else if(!corner&&v===cuts&&south<cuts)h=stitchedEdge(null,tz,x,tx,south);
      else h=height(tx,tz);
      y[v*stride+u]=h;
    }
  }
  const lookup=(x,z)=>{
    if(!Number.isFinite(x)||!Number.isFinite(z)||x<minX||x>maxX||z<minZ||z>maxZ)return null;
    return tileAt(Math.min(cols-1,Math.floor((x-minX)/CHUNK)),Math.min(rows-1,Math.floor((z-minZ)/CHUNK)));
  };
  const cell=(n,lo,step,cuts)=>Math.min(cuts-1,Math.max(0,Math.floor((n-lo)/step)));
  const ground=(x,z)=>{
    const tile=lookup(x,z);
    if(!tile)return height(x,z);
    const {x:ox,z:oz,step,cuts,stride,y}=tile,u=cell(x,ox,step,cuts),v=cell(z,oz,step,cuts);
    const du=(x-ox)/step-u,dv=(z-oz)/step-v,k=v*stride+u,a=y[k],b=y[k+stride],c=y[k+stride+1],d=y[k+1];
    return du+dv<=1?a+(b-a)*dv+(d-a)*du:c+(d-c)*(1-dv)+(b-c)*(1-du);
  };
  ground.footprint=footprint;
  ground.tiling=tiling;
  ground.contains=(x,z,cloud=false)=>{
    const tile=lookup(x,z);
    if(!tile)return false;
    if(!cloud)return true;
    const {x:ox,z:oz,step,cuts}=tile;
    return !surveyCloudOpening(ox+(cell(x,ox,step,cuts)+.5)*step,oz+(cell(z,oz,step,cuts)+.5)*step);
  };
  return ground;
}


// The outer ring costs at most about 5–6½k floor triangles per scene;
// combine only adjacent coarse tiles, leaving the nearby culling and its
// exact colliders untouched. Samples stay aligned on the 16m logical grid.
function mergeOuterTerrain(geometries){
  if(geometries.length===1)return geometries[0];
  const count=geometries.reduce((sum,g)=>sum+g.attributes.position.count,0);
  const length=geometries.reduce((sum,g)=>sum+g.index.count,0);
  const index=new Uint16Array(length),out=new T.BufferGeometry();
  for(const key of ['position','normal','color','uv']){
    const size=geometries[0].attributes[key].itemSize,values=new Float32Array(count*size);
    let offset=0;
    for(const g of geometries){const data=g.attributes[key].array;values.set(data,offset);offset+=data.length;}
    out.setAttribute(key,new T.BufferAttribute(values,size));
  }
  let offset=0,base=0;
  for(const g of geometries){
    for(const value of g.index.array)index[offset++]=value+base;
    base+=g.attributes.position.count;g.dispose();
  }
  out.setIndex(new T.BufferAttribute(index,1));
  out.computeBoundingBox();out.computeBoundingSphere();
  return out;
}

/** Indexed, physically raycastable plates with real stitched chunk edges. */
export function addSurveyFloor({id,ground,paint,material,atmospheric=false,register,occluders}){
  const outer=new Map();
  function put(geo){
    const tile=register(new T.Mesh(geo,material));
    tile.name=id+'-pressed-terrain';occluders.push(tile);
  }
  for(const {i,j,x,z,cuts,step,y} of ground.tiling){
    const geo=new T.PlaneGeometry(CHUNK,CHUNK,cuts,cuts);
    geo.rotateX(-Math.PI/2);geo.translate(x+CHUNK/2,0,z+CHUNK/2);
    const points=geo.attributes.position,colors=[];
    for(let i=0;i<points.count;i++){
      const tx=points.getX(i),tz=points.getZ(i),h=y[i];
      points.setY(i,h);
      const c=paint(tx,tz,h);colors.push(c.r,c.g,c.b);
    }
    if(atmospheric){
      const src=geo.index.array,index=[];
      for(let j=0;j<cuts;j++)for(let i=0;i<cuts;i++){
        const ordinal=(j*cuts+i)*6;
        if(!surveyCloudOpening(x+(i+.5)*step,z+(j+.5)*step)){
          for(let k=0;k<6;k++)index.push(src[ordinal+k]);
        }
      }
      if(!index.length){geo.dispose();continue;}
      geo.setIndex(index);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    geo.computeBoundingBox();geo.computeBoundingSphere();
    if(cuts<=7){
      const key=(i>>1)+','+(j>>1);
      if(!outer.has(key))outer.set(key,[]);
      outer.get(key).push(geo);
    }else put(geo);
  }
  for(const list of outer.values())put(mergeOuterTerrain(list));
  return (x,z)=>ground.contains(x,z,atmospheric);
}

// Open, softly rising natural benches expose the existing low prey to the
// telescope beyond the old curved horizon. No spawn hints or collider waivers.
export function surveyWingHeight(mode,x,z,h){
  if(mode===2)return h;
  const d=surveyDepth(x,z),a=Math.abs(Math.atan2(x,8-z));
  const wing=fade(a,mode===8?.35:.43,mode===8?.45:.545)*(1-fade(a,.825,1.04));
  const distance=fade(d,mode===8?24:28,42)*(1-fade(d,81,109)),beyond=fade(d,57,79);
  if(!distance||!wing)return h;
  if(mode>=3&&mode<=6){
    // Wide refractive air bands stay low and rolling, not a rocky shelf.
    return h+wing*distance*(.67+2.50*beyond+.26*Math.sin(x*.19+z*.39+mode));
  }
  const bench=(mode===8?.91:mode===7?.49:.39)-(mode===8?.028:.038)*(d-39)+.46*beyond
    +.19*Math.sin(x*.26+z*.29+mode)+.12*Math.cos(x*.43-z*.33);
  return lerp(h,bench,wing*distance);
}

function craterProfile(x,z,cx,cz,r,depth){
  const q=Math.hypot(x-cx,z-cz)/r;
  return depth*(.27*Math.exp(-42*(q-1)*(q-1))-.78*Math.max(0,1-q*q));
}
function districtRelief(mode,x,z){
  const d=surveyDepth(x,z),outer=fade(d,15,34),deep=fade(d,27,42);
  if(mode===0)return outer*(craterProfile(x,z,-17,-18.5,4.7,.74)+
    craterProfile(x,z,19,-22.1,5.6,.89)+craterProfile(x,z,-24,-34,8.7,1.52)+craterProfile(x,z,15,-42,6.6,1.1));
  if(mode===1){
    const run=z+23+.29*x+2.6*Math.sin(x*.12);
    const rift=-.52*Math.exp(-run*run/10);
    return outer*(rift+.38*Math.sin(x*.32+z*.46)+deep*.83*swell(x,z,24,-33,122));
  }
  if(mode===2){
    const bank=1-Math.exp(-((x-riverX(z))**2)/75);
    return outer*(.22*Math.sin(z*.38-.27*x)*bank+
      deep*.82*(swell(x,z,-26,-30,110)+swell(x,z,26,-32,145)));
  }
  if(mode===3)return outer*(.29*Math.sin(z*.51+.20*x)+.23*Math.sin(z*.71-.24*x)*Math.sin(x*.31));
  if(mode===4)return outer*(.34*Math.sin(Math.hypot(x*.8,z+35)*.54)+.13*Math.cos(z*.67-.19*x));
  if(mode===5)return outer*(.30*Math.sin((x*.65+z)*.54)+.17*Math.sin(x*.42-z*.18));
  return outer*(.33*Math.sin(Math.hypot(x+18,z+36)*.63+Math.atan2(z+36,x+18)*1.6)+.14*Math.sin(z*.45+x*.41));
}
function outerSurveyRelief(mode,x,z){
  const radial=surveyDepth(x,z),far=fade(radial,51,75);
  if(!far||mode===2)return 0;
  if(mode===0)return far*(craterProfile(x,z,-34,-48,13,2.4)+craterProfile(x,z,41,-57,12,2.5)+
    2.45*swell(x,z,-43,-62,275)+1.55*swell(x,z,41,-69,235));
  if(mode===1){
    const seam=z+58-.22*x+4.4*Math.sin(x*.087);
    return far*(-1.16*Math.exp(-seam*seam/37)+3.5*swell(x,z,-38,-53,215)+3.1*swell(x,z,33,-65,285));
  }
  if(mode===3)return far*(.79*Math.sin(z*.39+x*.15)+.37*Math.sin(z*.83-x*.17)+1.0*swell(x,z,-39,-53,285));
  if(mode===4)return far*(.58*Math.sin(Math.hypot(x*.76,z+53)*.46)+.56*swell(x,z,35,-58,245));
  if(mode===5)return far*(.86*Math.sin((x*.55+z)*.42)+.47*swell(x,z,-41,-60,280));
  return far*(.72*Math.sin(Math.hypot(x+37,z+55)*.34+Math.atan2(z+55,x+37)*1.8)+.39*Math.sin(z*.33-x*.26));
}

// The extension has its own reflected/ejecta strata and atmospheric waves
// behind the inhabited terraces. None changes the close optical landmarks.
function distantSurveyRelief(mode,x,z){
  const radial=surveyDepth(x,z),far=fade(radial,73,109);
  if(!far||mode===2)return 0;
  if(mode===0)return far*(craterProfile(x,z,-58,-77,17,5.3)+craterProfile(x,z,63,-99,19,4.8)
    +4.6*swell(x,z,-66,-96,423)+3.6*swell(x,z,62,-104,396));
  if(mode===1){
    const seam=z+88-.18*x+6.4*Math.sin(x*.066);
    return far*(-2.54*Math.exp(-seam*seam/58)+5.15*swell(x,z,-62,-85,435)+4.72*swell(x,z,53,-103,472));
  }
  if(mode===3)return far*(1.12*Math.sin(z*.39+x*.15)+.48*Math.sin(z*.75-x*.16)+1.55*swell(x,z,-63,-84,535));
  if(mode===4)return far*(1.04*Math.sin(Math.hypot(x*.76,z+74)*.32)+1.18*swell(x,z,55,-86,428));
  if(mode===5)return far*(1.17*Math.sin((x*.55+z)*.34)+.75*swell(x,z,-61,-91,438));
  return far*(1.19*Math.sin(Math.hypot(x+56,z+82)*.27+Math.atan2(z+82,x+56)*1.8)+.53*Math.sin(z*.31-x*.22));
}

function tintDistrict(mode,x,z,tint,dark,accent){
  const wide=fade(surveyDepth(x,z),12,33);
  let stripes;
  if(mode===0){
    stripes=.5+.5*Math.cos(Math.hypot(x+22,z+28)*1.43+.75*Math.sin(z*.37));
    tint.lerp(stripes>.51?accent:dark,wide*.22*Math.abs(stripes-.5)*2);
  }else if(mode===1){
    const ash=z+23+.29*x+2.6*Math.sin(x*.12);
    tint.lerp(Math.abs(ash)<2.7?dark:accent,wide*(.11+.18*Math.exp(-ash*ash/34)));
  }else if(mode===2){
    const meadow=.5+.5*Math.sin(x*.17+z*.24);
    tint.lerp(meadow>.56?accent:dark,wide*.19*Math.abs(meadow-.48)*1.65);
  }else{
    const p=mode===3?z*.44+x*.18:mode===4?Math.hypot(x*.8,z+35)*.54:
      mode===5?(x*.65+z)*.54:Math.hypot(x+18,z+36)*.63+Math.atan2(z+36,x+18)*1.6;
    stripes=.5+.5*Math.sin(p);
    tint.lerp(stripes>.50?accent:dark,wide*(mode===6?.35:.28)*Math.abs(stripes-.5)*1.72);
  }
  return tint;
}

/** Keep all potentially tall art out of the near/far optical ribbons and the
 * portal shaft. Terrain itself still participates in the actual capture ray. */
export function surveySceneryClear(x,z,radius,clearDepth=85){
  const d=surveyDepth(x,z),yaw=Math.atan2(x,8-z);
  const buffer=Math.asin(clamp(radius/Math.max(radius,d),0,1));
  if(Math.abs(yaw-.10)<.078+buffer)return false;
  if(d-radius>clearDepth)return true;
  const width=Math.abs(yaw);
  return width-buffer>.853||(width+buffer<.235);
}

const DISTRICTS=Object.freeze([
  {name:'ejecta-ring',paint:[0x574c50,0x897972,0xb6a69a],span:1.04},
  {name:'sulfur-chimneys',paint:[0x624344,0xa9653d,0xc99655],span:.92},
  {name:'alpine-contours',paint:[0x3c5451,0x72877b,0xc9d9cf],span:1.10},
  {name:'ochre-shear-bands',paint:[0xb2736a,0xd39876,0xf3c997],span:1.36},
  {name:'laminar-cloud-crescents',paint:[0x94819a,0xc2a483,0xead8b1],span:1.38},
  {name:'slanted-polar-banks',paint:[0x4f87a4,0x73b1c2,0xb6e5e9],span:1.29},
  {name:'indigo-eddy-walls',paint:[0x393e7b,0x586eac,0x87a9dc],span:1.32},
  {name:'oxide-fault-terraces',paint:[0x773d43,0xbb6a4e,0xe29d72],span:1.04},
  {name:'lunar-ejecta-shelves',paint:[0x575783,0x897fad,0xb7bddf],span:1.14},
]);

/** Low, optically grounded foreground sheets plus distinct molded formations
 * behind the four catch corridors. Only the distant gas tiers are transparent. */
export function addSurveyDistricts(scene,{id,mode,ground,occluders}){
  const def=DISTRICTS[mode],atmospheric=mode>=3&&mode<=6;
  const solid=createBrickBatch(scene,{name:id+'-'+def.name,roughness:.55});
  const vapor=atmospheric||mode===1?createBrickBatch(scene,{name:id+'-upper-vapor',roughness:.73}):null;
  const [ink,mid,bright]=def.paint,expanded=id!=='earth';
  let seed=0x491ec8d4+mode*613;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  if(atmospheric){
    // Separate free-standing cloud banks behind/past the open sweep. Thin
    // translucent pearly layers and gaps show the lower atmosphere, not cliffs.
    for(const side of [-1,1])for(let i=0;i<10;i++){
      const t=i/9,d=58.6+i*2.52,yaw=side*(.29+.48*t+.052*Math.sin(i+mode));
      const x=Math.sin(yaw)*d,z=8-Math.cos(yaw)*d;
      const turn=mode===5?.49:mode===6?side*(.48+t*.62):mode===4?side*(.12+t*.49):-.16+side*.12;
      const width=(4.5+2.25*next())*def.span,depth=1.72+1.64*next();
      const h=ground(x,z)+(mode===5?.65:mode===6?.32:.46)+.34*Math.sin(i*1.4);
      vapor.add('tile',ink,x,h-.66,z,width,.29,depth*1.34,0,turn);
      vapor.add('tile',mid,x+side*.59,h-.12,z-.63,width*.88,.51,depth,0,turn);
      vapor.add('tile',i%3===0?bright:mid,x-side*.87,h+.48,z-.34,width*.73,.43,depth*.83,0,turn);
      if(i%2===0)vapor.add('tile',bright,x+side*.60,h+.90,z-1.10,width*.57,.32,depth*.73,0,turn+.10);
    }
    // The second row is broken and pure vapor: unfamiliar outer weather
    // remains distinct from the physically searchable deck beneath it.
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const d=88+i*4.44,a=side*(.33+.072*i+.035*Math.sin(mode+i));
      const x=Math.sin(a)*d,z=8-Math.cos(a)*d,h=ground(x,z)+3.0+.78*Math.sin(i+mode*.4);
      const width=(6.1+i*.82)*def.span,turn=mode===5?.53:mode===6?side*(.64+i*.075):mode===4?side*(.19+i*.065):.12*side;
      vapor.add('tile',ink,x,h-.70,z,width,.38,3.8,0,turn);
      vapor.add('tile',mid,x+side*1.14,h+.02,z-.4,width*.78,.54,3.2,0,turn);
      if(i%2!==0)vapor.add('tile',bright,x-side*1.08,h+.83,z-.73,width*.63,.33,2.4,0,turn+.11);
    }
    // Broken nacre streaks on the playable deck provide scale without acting as
    // aiming markers. At most a few centimetres above the deck.
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const x=side*(3.3+i*3.4),z=-6-i*2.7+(mode-4.5)*.8;
      vapor.add('tile',i%3===0?bright:mid,x,ground(x,z)+.035,z,2.4+i*.34,.105,.63+i*.09,0,mode===5?.51:side*.16);
    }
  }else{
    for(const side of [-1,1])for(let i=0;i<10;i++){
      let d=expanded?63.3+i*2.34:41.5+i*1.64;
      const yaw=side*(.27+.54*i/9+.04*Math.sin(i*1.26+mode));
      let x=Math.sin(yaw)*d,z=8-Math.cos(yaw)*d;
      const jitter=next(),w=((expanded?3.8:2.7)+jitter*2.3)*def.span,k=(expanded?2.45:1.65)+1.61*next(),turn=side*(.18+i*.052);
      const reach=Math.max(w,k)*.62+1.05;
      if(expanded&&!surveySceneryClear(x,z,reach)){
        d=90+2.56*i;x=Math.sin(yaw)*d;z=8-Math.cos(yaw)*d;
      }
      if(!surveySceneryClear(x,z,reach,expanded?85:38))continue;
      const y=ground(x,z);
      if(mode===0){
        const h=.24+.37*jitter;
        solid.add('tile',ink,x,y+h*.14,z,w,h*.48,k,0,turn);
        solid.add('tile',mid,x-.31*side,y+h*.55,z-.15,w*.84,h*.50,k*.89,0,turn);
        solid.add('slope',bright,x-.65*side,y+h*.67,z-.23,w*.51,h*.64,k*.73,0,-turn);
        if(i%2===0)solid.add('tile',mid,x+1.1*side,y+.48,z+1.5,w*.38,.28,k*.43,0,turn+.6);
      }else if(mode===1){
        const h=.87+1.4*jitter;
        solid.add('tile',ink,x,y+.31,z,w,.73,k,0,turn);
        solid.add('tile',mid,x+side*.32,y+.74,z-.10,w*.77,.39,k*.82,0,turn);
        solid.add('slope',ink,x-1.02*side,y+.60*h,z-.38,w*.42,h,k*.65,0,turn+.41);
        solid.add('tile',bright,x-1.14*side,y+h*.59,z-.85,w*.27,h*.67,k*.43,0,turn);
        if(i%2===0)for(let l=0;l<3;l++)vapor.add('tile',bright,x-side*(1.14+l*.21),y+h+.49+l*.33,z-.82-l*.16,.73+l*.32,.24,.71+l*.33,0,turn);
      }else if(mode===2){
        const h=1.3+2.66*jitter;
        solid.add('tile',ink,x,y+h*.26,z,w,h*.68,k*1.21,0,turn);
        solid.add('tile',mid,x-side*.36,y+h*.64,z-.28,w*.81,h*.42,k,0,turn);
        solid.add('slope',mid,x-.62*side,y+h*.86,z-.52,w*.64,h*.54,k*.81,0,turn);
        if(i%3!==1)solid.add('tile',bright,x-.78*side,y+h*1.04,z-.71,w*.53,h*.16,k*.69,0,turn);
        if(i%2===0)for(let l=0;l<2;l++){
          const tx=x+side*(1.87+l*.94),tz=z+1.13+l*.36,yf=ground(tx,tz),ht=1.11+.43*next();
          solid.add('tile',0x584b41,tx,yf+ht*.29,tz,.26,ht*.71,.26);
          solid.add('slope',0x326753,tx,yf+ht*.71,tz,1.11,ht*.65,.98,0,turn+.52);
          solid.add('slope',0x609575,tx,yf+ht*1.04,tz,.72,ht*.55,.68,0,turn+.17);
        }
      }else{
        const h=mode===8?1.18+2.28*jitter:.92+1.72*jitter;
        solid.add('tile',ink,x,y+h*.23,z,w*1.15,h*.59,k,0,turn-.19);
        solid.add('tile',mid,x-.15*side,y+h*.61,z-.25,w*.99,h*.40,k*.91,0,turn-.11);
        solid.add('tile',i%3===0?bright:mid,x-.42*side,y+h*.85,z-.51,w*.79,h*.28,k*.83,0,turn);
        solid.add('slope',ink,x+.74*side,y+h*.34,z+.67,w*.53,h*.67,k*.57,0,turn+1.1);
        if(i%2===0)solid.add('slope',bright,x-.91*side,y+h*.95,z-.69,w*.46,h*.36,k*.59,0,turn+.17);
      }
    }
  }
  const structural=solid.finish();occluders.push(...structural);
  if(vapor)for(const mesh of vapor.finish()){
    mesh.material.transparent=true;mesh.material.opacity=atmospheric?.48:.23;mesh.material.depthWrite=false;
    mesh.renderOrder=2;
  }
  return {dispose(){solid.dispose();vapor?.dispose();}};
}

function skyFor(profile,expanded){
  const sky=new T.Mesh(new T.SphereGeometry(expanded?SURVEY_SKY_RADIUS:116,34,20),new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,fog:false,toneMapped:false,
    uniforms:{top:{value:new T.Color(profile.top)},horizon:{value:new T.Color(profile.horizon)},mode:{value:profile.mode}},
    vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 d;uniform vec3 top,horizon;uniform float mode;',SHADER_NOISE,
      'void main(){',
      'vec3 q=normalize(d);float h=max(0.,q.y);',
      'float streak=fbm(vec3(q.x*4.,q.y*25.,q.z*3.));',
      'vec3 c=mix(horizon,top,smoothstep(.02,.85,h));',
      'if(mode<.5){',
      ' c=mix(top,horizon,.23*exp(-abs(q.y)*10.));',
      ' float star=step(.994,hash(floor(q*930.)))*smoothstep(.07,.6,h);c+=vec3(.61,.67,.91)*star*.75;',
      ' float sun=max(0.,dot(q,normalize(vec3(-.39,.14,-.91))));c+=vec3(.98,.64,.27)*pow(sun,38.)*.54;',
      ' c=mix(c,vec3(1.,.91,.73),smoothstep(.9982,.9988,sun)*.96);',
      '}else if(mode<1.5){',
      ' c=mix(c,vec3(.81,.39,.07),(.16+.48*streak)*exp(-h*1.6));',
      ' c+=vec3(.29,.12,.028)*exp(-abs(q.y-.10-(streak-.5)*.12)*13.)*.55;',
      '}else if(mode<2.5){',
      ' float clouds=smoothstep(.42,.68,fbm(vec3(q.x*7.+1.,q.y*19.,q.z*6.)));',
      ' c=mix(c,vec3(.91,.97,.99),clouds*smoothstep(-.07,.23,q.y)*.86);',
      '}else if(mode<3.5){',
      ' float wave=.5+.5*sin(q.y*47.+streak*6.);c=mix(c,vec3(.69,.30,.15),(.18+.41*wave)*exp(-h*1.25));',
      ' vec2 st=(q.xy-vec2(.31,.17))*vec2(4.1,10.5);float r=length(st);float disk=1.-smoothstep(.78,1.18,r);',
      ' float roll=.5+.5*sin(18.*r+2.*atan(st.y,st.x)+streak*3.);c=mix(c,mix(vec3(.32,.08,.066),vec3(.84,.34,.19),roll),disk*.79);',
      '}else if(mode<4.5){',
      ' c=mix(c,vec3(.75,.65,.49),(.13+.32*streak)*exp(-h*1.7));',
      '}else if(mode<5.5){',
      ' c=mix(c,vec3(.40,.79,.83),(.15+.40*streak)*exp(-h*1.5));',
      ' c+=vec3(.22,.38,.35)*exp(-abs(q.y+.23*q.x-.16)*19.)*.22;',
      '}else{',
      ' c=mix(c,vec3(.13,.25,.63),(.10+.39*streak)*exp(-h*1.4));',
      ' vec2 st=(q.xy-vec2(.22,.15))*vec2(5.,12.);float r=length(st);float disk=1.-smoothstep(.72,1.15,r);',
      ' float roll=.50+.5*sin(17.*r-2.*atan(st.y,st.x)+streak*4.);c=mix(c,mix(vec3(.009,.013,.043),vec3(.12,.22,.59),roll),disk*.90);',
      '}',
      'gl_FragColor=vec4(clamp(c,0.,1.),1.);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  }));
  if(expanded)sky.position.set(0,2.52,8);
  sky.renderOrder=-100;sky.frustumCulled=false;return sky;
}

export function createPlanetEnvironment(id,scene){
  const profile=PROFILES[id];
  if(!profile)throw new RangeError('Unknown planetary environment');
  const mode=profile.mode,atmospheric=mode>=3,occluders=[],objects=[],resources=new Set();
  const seaMode=mode===2,expanded=!seaMode;
  const ground=makeSurveyGround((x,z)=>surveyWingHeight(mode,x,z,elevation(mode,x,z)+districtRelief(mode,x,z)+outerSurveyRelief(mode,x,z)+distantSurveyRelief(mode,x,z)),{id,expanded});
  const register=object=>{
    objects.push(object);scene.add(object);
    object.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);});
    return object;
  };
  scene.background=new T.Color(profile.top);scene.fog=new T.FogExp2(profile.fog,profile.density);
  register(skyFor(profile,expanded));
  const [key,keyStrength,fill,fillStrength,rimColor,rimStrength]=LIGHTS[mode];
  register(new T.HemisphereLight(fill,profile.ambient,fillStrength));
  const sun=new T.DirectionalLight(key,keyStrength);sun.position.set(-11,14,9);register(sun);
  const rim=new T.DirectionalLight(rimColor,rimStrength);rim.position.set(12,5,-12);register(rim);

  const material=brickTerrainMaterial({step:atmospheric?2.36:mode===2?1.27:1.62,stagger:mode!==2,atmospheric});
  const dark=new T.Color(profile.dark),color=new T.Color(profile.base),accent=new T.Color(profile.accent),tint=new T.Color();
  const contains=addSurveyFloor({id,ground,material,atmospheric,register,occluders,paint(x,z){
    const streak=.5+.5*Math.sin(z*(atmospheric?1.38:.64)+x*(mode===5?.78:.30)+.66*Math.sin(x*.28));
    const grit=.97+.03*Math.sin(x*2.7+z*3.6)*Math.cos(x*1.9-z*2.3);
    tint.copy(color).lerp(streak>.5?accent:dark,Math.abs(streak-.5)*(atmospheric?.74:.53)).multiplyScalar(grit);
    if(seaMode&&Math.abs(x-riverX(z))<1.7)tint.lerp(accent,.24);
    return tintDistrict(mode,x,z,tint,dark,accent);
  }});

  let state=(0x11a3aa1+mode*0x12561)>>>0;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296),temp=new T.Object3D();
  const rockMaterial=brickStrataMaterial({roughness:atmospheric?.65:.47,hiddenLayer:atmospheric});
  const rockGeometry=atmospheric?new T.SphereGeometry(1,10,7):new T.DodecahedronGeometry(.66,0);
  const count=atmospheric?196:226,rockBatch=new T.InstancedMesh(rockGeometry,rockMaterial,count);
  function put(batch,i,x,y,z,sx,sy,sz,c,yaw=0){
    temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(0,yaw,0);temp.updateMatrix();
    batch.setMatrixAt(i,temp.matrix);batch.setColorAt(i,c?.isColor?c:new T.Color(c));
  }
  for(let i=0;i<count;i++){
    const distant=i>=135,side=i%2?-1:1;
    const x=distant?side*(8+random()*17):random()*42-21;
    const z=distant?-17-random()*17:5-random()*37;
    const proposed=atmospheric?.18+random()**3*(distant?4:1.0):.075+random()**4*(distant?1.8:.61);
    const size=surveySceneryClear(x,z,proposed*1.45,expanded?85:38)?proposed:Math.min(proposed,atmospheric?.22:.14);
    const y=ground(x,z)+(atmospheric?-.03:.18*size);
    tint.copy(color).lerp(i%3===0?accent:dark,.25+random()*.29);
    if(atmospheric)put(rockBatch,i,x,y,z,size*1.33,size*.36,size*.80,tint,random()*2);
    else put(rockBatch,i,x,y,z,size,size*(mode===1?1.6:.70),size*.86,tint,random()*5);
  }
  register(rockBatch);occluders.push(rockBatch);

  if(mode===0||mode===1||seaMode){
    const countTrees=seaMode?59:mode===1?32:19;
    const mainShape=seaMode?new T.ConeGeometry(.62,2.45,7):mode===1?new T.CylinderGeometry(.18,.83,1,7):new T.DodecahedronGeometry(.78,0);
    const tall=new T.InstancedMesh(mainShape,rockMaterial,countTrees);
    const plume=mode===1?new T.InstancedMesh(new T.SphereGeometry(1,11,7),new T.MeshBasicMaterial({
      color:0xffe6a8,transparent:true,opacity:.18,depthWrite:false,
    }),countTrees*2):null;
    const trunks=seaMode?new T.InstancedMesh(new T.CylinderGeometry(.12,.18,1,7),rockMaterial,countTrees):null;
    for(let i=0;i<countTrees;i++){
      const side=i%2?-1:1;
      let x=side*(8.1+random()*17.1),z=-12.5-random()*22;
      const size=.68+random()*1.23;
      if(!surveySceneryClear(x,z,size*.88+.35,expanded?85:38)){
        const d=expanded?89+random()*22:42.2+random()*14.6,yaw=side*(.29+random()*.68);
        x=Math.sin(yaw)*d;z=8-Math.cos(yaw)*d;
      }
      const h=ground(x,z);
      if(seaMode){
        put(tall,i,x,h+1.59*size,z,size,size,size,i%3===0?0x365a3e:0x27483b,random()*3);
        put(trunks,i,x,h+.68*size,z,size,1.4*size,size,0x76513e);
      }else if(mode===1){
        put(tall,i,x,h+size*1.01,z,size,2.14*size,size,i%3===0?0x957246:0x8b542f,random()*4);
        put(plume,i*2,x+.18*size,h+2.12*size,z,.53*size,.85*size,.58*size,0xeee0a1);
        put(plume,i*2+1,x+.48*size,h+2.84*size,z-.15*size,.85*size,.53*size,.71*size,0xf4daa1);
      }
      else put(tall,i,x,h+.4*size,z,size,1.44*size,size,0x655350,random()*4);
    }
    for(const batch of [tall,trunks].filter(Boolean)){register(batch);occluders.push(batch);}
    if(plume)register(plume);
  }

  if(seaMode){
    const verts=[],indices=[],steps=66;
    for(let i=0;i<=steps;i++){
      const z=5-i*59/steps,c=riverX(z),w=.87+.13*Math.cos(z*.54)+.28*fade(-z,16,43),y=ground(c,z)+.37;
      verts.push(c-w,y,z,c+w,y,z);
      if(i<steps){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const surface=new T.BufferGeometry();surface.setAttribute('position',new T.Float32BufferAttribute(verts,3));surface.setIndex(indices);surface.computeVertexNormals();
    register(new T.Mesh(surface,new T.MeshPhongMaterial({color:0x459cbc,emissive:0x103044,shininess:62,transparent:true,opacity:.88,side:T.DoubleSide,depthWrite:false})));
    const ridgeline=new T.InstancedMesh(new T.ConeGeometry(1,1,5),rockMaterial,15);
    for(let i=0;i<15;i++){
      const side=i<7?-1:1,inBand=(i%7)/6;
      const x=side*(14+inBand*26),z=-45-random()*9,h=4.9+random()*7.8;
      put(ridgeline,i,x,ground(x,z)+h*.38,z,3+random()*1.3,h,4.6,i%4===0?0xcbd6cf:0x718984,random()*1.9);
    }
    register(ridgeline);occluders.push(ridgeline);
  }
  if(mode===4||mode===5){
    const ringColors=mode===4?[0xeaca9d,0xc0a780,0xf6d8b2]:[0xafebec,0x80b9d1,0xcef9f9];
    const bands=new T.Group();
    bands.position.set(mode===4?-2:4,mode===4?8:9,-42);
    bands.rotation.set(mode===4?1.03:.91,0,mode===4?-.24:.84);
    for(let i=0;i<3;i++){
      const r=12.8+i*2.75;
      const band=new T.Mesh(new T.RingGeometry(r,r+(i===1?.60:1.22),78),new T.MeshBasicMaterial({color:ringColors[i],transparent:true,opacity:i===1?.23:.39,depthWrite:false,side:T.DoubleSide,fog:false}));
      bands.add(band);
    }
    register(bands);
  }
  const oldObjects=new Set(scene.children);
  const mold=!atmospheric?addBrickTerraces(scene,{id,ground,colors:[profile.base,profile.dark,profile.accent],
    far:expanded?-65.8:-41.8,span:expanded?32:25,forest:seaMode,vent:mode===1,steps:6}):null;
  if(mold)for(const part of scene.children)if(!oldObjects.has(part)&&part.isMesh&&!part.material.transparent)occluders.push(part);
  const districts=addSurveyDistricts(scene,{id,mode,ground,occluders});
  return {
    ground,contains,footprint:ground.footprint,occluders,atmospheric,
    dispose(){districts.dispose();mold?.dispose();for(const object of objects)scene.remove(object);for(const resource of resources)resource.dispose();},
  };
}

const ORB_COLORS=[
  [0xb1b5b8,0x6b6660],[0xd8974f,0xeccd80],[0x2578be,0x5ba767],[0xdfac86,0x904a30],
  [0xe9c98d,0xb38b66],[0x6ad4d7,0x318eaa],[0x4673ce,0x273b9d],
];

export function createSolarGlobe(id){
  const profile=PROFILES[id];
  if(!profile)throw new RangeError('Unknown solar globe');
  const mode=profile.mode,[base,accent]=ORB_COLORS[mode],root=new T.Group();
  const globe=new T.Mesh(new T.SphereGeometry(1,36,26),new T.ShaderMaterial({
    toneMapped:false,fog:false,
    uniforms:{base:{value:new T.Color(base)},accent:{value:new T.Color(accent)},mode:{value:mode}},
    vertexShader:'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 q;uniform vec3 base,accent;uniform float mode;',SHADER_NOISE,ORB_MOLD_GLSL,
      'void main(){vec3 p=normalize(q);float land=fbm(p*4.+vec3(11.,6.,2.));float veins=fbm(vec3(p.x*7.,p.y*21.,p.z*7.));vec3 c;',
      'if(mode<.5){float scar=smoothstep(.36,.44,noise3(p*17.))*smoothstep(.68,.76,noise3(p*9.));c=mix(base,accent,clamp(.65*land+.48*scar,0.,1.));}',
      'else if(mode<1.5){float cloud=.5+.5*sin(16.*p.y+veins*9.);c=mix(base,accent,smoothstep(.12,.89,cloud));}',
      'else if(mode<2.5){c=mix(base,accent,smoothstep(.53,.60,land));c=mix(c,vec3(.88,.96,1.),smoothstep(.65,.78,fbm(p*12.+vec3(12.,9.,8.)))*.90);c=mix(c,vec3(.87,.97,1.),smoothstep(.83,.97,abs(p.y)));}',
      'else if(mode<4.5){float band=.5+.5*sin(p.y*(mode<3.5?45.:29.)+veins*2.7);c=mix(base,accent,smoothstep(.18,.86,band)*.83);vec2 st=(p.xy-vec2(.31,-.23))*vec2(3.9,8.5);float spot=(1.-smoothstep(.86,1.08,length(st)))*smoothstep(.24,.48,p.z);if(mode<3.5)c=mix(c,vec3(.64,.21,.10),spot*.86);}',
      'else if(mode<5.5){c=mix(base,accent,.19+.23*sin(p.y*18.+veins*2.1));}',
      'else{c=mix(base,accent,.25+.48*veins);vec2 st=(p.xy-vec2(.22,.19))*vec2(4.7,7.2);c=mix(c,vec3(.029,.069,.21),(1.-smoothstep(.75,1.2,length(st)))*smoothstep(.28,.65,p.z));}',
      'float light=.32+.68*max(0.,dot(p,normalize(vec3(-.52,.41,.90))));',
      'gl_FragColor=vec4(toyGlobeFinish(c*light,p),1.);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  }));
  globe.name=id+'-solid-globe';root.add(globe);
  if(mode===4||mode===5){
    const rings=new T.Group();
    rings.rotation.set(mode===4?1.05:1.22,0,mode===4?-.28:1.02);
    for(let i=0;i<3;i++){
      const r=1.24+i*.22;
      const segments=56;
      const ringMaterial=new T.MeshBasicMaterial({
        side:T.DoubleSide,transparent:true,depthWrite:false,fog:false,
        color:new T.Color(mode===4?(i===1?0x957854:0xdbc38d):(i===1?0x386b89:0x84b9c9)),opacity:mode===4?.85:.78,
      });
      // One circular molded component, with visible notches between separate arced tiles.
      const band=new T.RingGeometry(r,r+(i===1?.108:.153),segments);
      const oldIndices=band.index.array,indices=[];
      for(let j=0;j<segments;j++)if(j%7!==6)indices.push(...oldIndices.subarray(j*6,j*6+6));
      band.setIndex(indices);rings.add(new T.Mesh(band,ringMaterial));
    }
    root.add(rings);
  }
  return {
    root,globe,
    dispose(){root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});},
  };
}
