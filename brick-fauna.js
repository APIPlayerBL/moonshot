import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBrickPlastic } from './brick-surface.js';

let bases,skin;
const HALF_PI=Math.PI*.5;

// Broad panels and real chamfer faces, not a row of cubes or a stamped texture.
function solid(sections, bevel=.15, slope=0) {
  const ring=[[-.5+bevel,-.5],[.5-bevel,-.5],[.5,-.5+bevel],[.5,.5-bevel],
    [.5-bevel,.5],[-.5+bevel,.5],[-.5,.5-bevel],[-.5,-.5+bevel]];
  const rows=sections.map(([y,w,d,z=0])=>ring.map(([x,localZ])=>{
    return [x*w,y-(y>0?slope*(localZ+.5)*y*2:0),localZ*d+z];
  }));
  const pos=[],indices=[];
  function face(points){
    const i=pos.length/3;
    for(const point of points)pos.push(...point);
    for(let n=1;n<points.length-1;n++)indices.push(i,i+n,i+n+1);
  }
  face(rows[0]);
  for(let i=1;i<rows.length;i++)for(let n=0;n<8;n++){
    const m=(n+1)%8;face([rows[i-1][m],rows[i-1][n],rows[i][n],rows[i][m]]);
  }
  face(rows.at(-1).slice().reverse());
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}
function makeBases(){
  const disk=new T.CylinderGeometry(.50,.50,1,10,1,false);
  const peg=new T.CylinderGeometry(.45,.50,1,10,1,false);
  const eye=new T.CylinderGeometry(.46,.51,1,10,1,false);
  eye.rotateX(HALF_PI);
  const result={
    brick:solid([[-.50,.86,.86],[-.38,1,1],[.38,1,1],[.50,.86,.86]],.105),
    tile:solid([[-.50,.88,.88],[-.23,1,1],[.26,1,1],[.5,.88,.88]],.125),
    slope:solid([[-.50,.86,.87],[-.32,1,1],[.28,.97,.94],[.50,.73,.75,-.038]],.14,.36),
    smooth:solid([[-.50,.56,.67],[-.30,.96,.96],[.13,1,1],[.34,.86,.91],[.50,.64,.76]],.225),
    keel:solid([[-.50,.48,.72,0],[-.25,.84,.97,0],[.22,1,1,0],[.50,.70,.70,-.06]],.23),
    fin:solid([[-.50,.88,.88],[-.36,1,1],[.14,.62,.74],[.45,.29,.45,-.08],[.50,.20,.26,-.12]],.16),
    shell:solid([[-.25,.71,.76],[-.11,.96,.98],[.16,1,1],[.32,.82,.86],[.50,.55,.69]],.23),
    pin:disk,stud:peg,eye,
  };
  for(const geometry of Object.values(result))geometry.deleteAttribute('uv');
  return result;
}
const isLarge=(w,h,d)=>w>=.25&&h>=.14&&d>=.24;
const structural=new Set(['brick','tile','slope','smooth','keel','fin','shell','pin','stud','eye']);
const warm=new T.Color(0xffe6c6),dark=new T.Color(0x30222b);
const tint=(color,target,amount)=>new T.Color(color).lerp(target,amount);
const part=(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>[shape,color,x,y,z,w,h,d,rx,ry,rz];

function anatomyPieces(recipe,joint,species){
  const body=joint==='body'||joint==='torso';
  const foot=joint==='foot'||joint.startsWith('foot-');
  const wing=joint.startsWith('fin-')||joint.startsWith('wing-')||joint.includes('-sail-');
  const last=joint==='tail'||joint.startsWith('strand-');
  const out=[];
  let adorned=false;
  for(let i=0;i<recipe.length;i++){
    const [shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0]=recipe[i];
    if(structural.has(shape)){out.push(recipe[i]);continue;}
    const thinFace=d<Math.min(w,h)*.70&&Math.max(w,h)<.25;
    const type=shape==='soft'?(thinFace?'eye':isLarge(w,h,d)?'smooth':'brick')
      :shape==='round'?(thinFace?'eye':'smooth') : shape==='rock'||shape==='facet'?'keel'
      :shape==='cone'||shape==='ear'?'fin' :shape==='dome'?'shell'
      :shape==='plate'?'tile' :shape==='rod'?'pin':'brick';
    out.push(part(type,c,x,y,z,w,h,d,rx,ry,rz));
    if(adorned)continue;
    if(body&&isLarge(w,h,d)){
      adorned=true;
      const armoured=species.includes('tortoise')||species.includes('beetle')||species.includes('shrimp');
      const airy=species.includes('ray')||species.includes('moth')||species.includes('whale');
      const plateY=y+h*(airy?.37:.43),plateH=h*(armoured?.20:.13);
      const plateW=w*(armoured?.76:.68),baseD=d*.65;
      // Split the broad upper surface with a narrow joint; a pair of sculpted side rails
      // exaggerates the readable body break without thick outlines or repeating studs.
      const shades=[tint(c,dark,.24),tint(c,warm,armoured?.17:.09)];
      out.push(part('tile',shades[0],x,plateY-plateH*.16,z,plateW,plateH,baseD,rx,ry,rz));
      for(const s of [-1,1]){
        out.push(part(armoured?'keel':'slope',shades[1],x+s*w*.17,plateY+plateH*.18,z-d*.02,
          plateW*.46,plateH,baseD*.89,rx,s*.05,rz-s*.085));
      }
      if(!airy&&species!=='earth-treefrog'){
        const s=Math.min(.09,w*.16,d*.19);
        out.push(part('stud',tint(c,warm,.15),x+w*.15,plateY+plateH*.76,z-d*.135,s,plateH*.32,s));
      }
    }else if(wing&&i===0&&Math.max(w,h,d)>=.40){
      adorned=true;
      // One inset hinge at the base, away from the slim wingtip.
      const s=Math.sign(x)||1,size=Math.min(.126,Math.max(w,d)*.13);
      out.push(part('pin',tint(c,dark,.29),x-s*size,y+.53*h,z+size*.22,size,.039,size));
      out.push(part('stud',tint(c,warm,.30),x-s*size,y+.53*h+.021,z+size*.22,size*.59,.026,size*.59));
    }else if(foot&&i===0&&h>.115&&w>.09){
      adorned=true;
      const s=joint.includes('-1')?-1:1,diam=Math.min(.075,h*.55,w*.55);
      out.push(part('pin',tint(c,dark,.28),x+s*w*.39,y+h*.15,z,diam,.032,diam,0,0,HALF_PI));
      out.push(part('pin',tint(c,warm,.09),x+s*w*.48,y+h*.15,z,diam*.61,.024,diam*.61,0,0,HALF_PI));
    }else if(last&&i===0&&w>.19&&d>.30){
      adorned=true;
      const seamW=w*.83,seamD=Math.min(.047,d*.13);
      out.push(part('tile',tint(c,dark,.26),x,y+h*.07,z-d*.24,seamW,h*.84,seamD,rx,ry,rz));
    }
  }
  return out;
}

export function faunaMaterial(){
  return skin??=createBrickPlastic({roughness:.365,metalness:.012,vertexColors:true},{grain:.047,frequency:21});
}

// One immutable, indexed geometry per moving anatomical section. Colors have no texture
// reads; keep no UV attribute. Instances in ranch, hands and hunt share these buffers.
export function buildFaunaBatch(recipe,joint='',species=''){
  bases??=makeBases();
  const items=anatomyPieces(recipe,joint,species);
  const transform=new T.Object3D();
  const geos=items.map(([shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0])=>{
    const mesh=bases[shape].clone();
    transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(rx,ry,rz,'YXZ');
    transform.updateMatrix();mesh.applyMatrix4(transform.matrix);
    const rgb=new Float32Array(mesh.attributes.position.count*3),color=new T.Color(c);
    for(let k=0;k<rgb.length;k+=3){rgb[k]=color.r;rgb[k+1]=color.g;rgb[k+2]=color.b;}
    mesh.setAttribute('color',new T.BufferAttribute(rgb,3));
    return mesh;
  });
  const result=mergeGeometries(geos);geos.forEach(geo=>geo.dispose());
  if(!result)throw new Error('Invalid modular fauna piece');
  result.computeBoundingSphere();result.computeBoundingBox();
  return result;
}
