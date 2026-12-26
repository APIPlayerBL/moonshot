import * as T from 'three';

// Original, offline molded-numeral outlines. The apertures in 0, 6, 8 and 9
// are triangulated holes; each contour has an actual back, sidewall and bevel.
const GLYPHS = Object.freeze({
  '0': ['01110','11011','10001','10001','10001','11011','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['11110','00011','00001','01111','11000','10000','11111'],
  '3': ['11110','00011','00001','01111','00001','00011','11110'],
  '4': ['10010','10010','10010','11111','00010','00010','00010'],
  '5': ['11111','10000','10000','11110','00011','00001','11111'],
  '6': ['01111','11000','10000','11110','10011','10001','11111'],
  '7': ['11111','00001','00011','00010','00110','00100','00100'],
  '8': ['01110','11011','10001','11111','10001','11011','01110'],
  '9': ['11111','10001','11001','01111','00001','00011','11110'],
});
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const UNIT = .143;
const DEPTH = .19;
const BEVEL = .020;
const VIEW_HEIGHT = 1.77;
const MAX_GLYPHS = 22;
const FAST_FRAME_MS = 1000 / 24;
const LOW_FRAME_MS = 1000 / 17;
const STALE_MS = 180;
const TIMEOUT_MS = 520;
const clamp = (x, a, b) => Math.min(b, Math.max(a, Number.isFinite(x) ? x : a));
const ease = (lo, hi, x) => {
  const u = clamp((x - lo) / (hi - lo), 0, 1);
  return u * u * (3 - 2 * u);
};
export const CATCH_SCORE_BOUNDS = Object.freeze({ width:512, height:96, lowWidth:350, lowHeight:72, glyphs:MAX_GLYPHS, pixelsX:12, pixelsY:5, roll:.087, fps:24 });

function polygon(points, PathType = T.Shape) {
  const p = new PathType();
  p.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) p.lineTo(points[i][0], points[i][1]);
  p.closePath();
  return p;
}

function shapesFromCells(rows) {
  const edges = new Map(), unused = new Set(), loops = [];
  const h = rows.length, w = rows[0].length;
  const has = (x, y) => x >= 0 && x < w && y >= 0 && y < h && rows[h - y - 1][x] === '1';
  const key = (x, y) => String(x) + ':' + y;
  function edge(x, y, u, v) {
    const e = { x, y, u, v };
    const k = key(x, y);
    let list = edges.get(k);
    if (!list) edges.set(k, list = []);
    list.push(e); unused.add(e);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!has(x,y)) continue;
    if (!has(x,y-1)) edge(x,y,x+1,y);
    if (!has(x+1,y)) edge(x+1,y,x+1,y+1);
    if (!has(x,y+1)) edge(x+1,y+1,x,y+1);
    if (!has(x-1,y)) edge(x,y+1,x,y);
  }
  while (unused.size) {
    const first = unused.values().next().value;
    const points = [];
    let item = first;
    while (item && unused.has(item)) {
      points.push([item.x * UNIT, item.y * UNIT]);
      unused.delete(item);
      if (item.u === first.x && item.v === first.y) break;
      const dx = item.u - item.x, dy = item.v - item.y;
      let next = null, turn = -Infinity;
      for (const candidate of edges.get(key(item.u, item.v)) ?? []) {
        if (!unused.has(candidate)) continue;
        const ux = candidate.u - candidate.x, uy = candidate.v - candidate.y;
        const a = Math.atan2(dx*uy-dy*ux, dx*ux+dy*uy);
        if (a > turn) { turn = a; next = candidate; }
      }
      item = next;
    }
    if (points.length < 4) continue;
    const area = points.reduce((sum, p, i) => {
      const q = points[(i+1) % points.length];
      return sum + p[0]*q[1] - p[1]*q[0];
    }, 0);
    if (Math.abs(area) > .001) loops.push({ points, area });
  }
  function inside(p, loop) {
    let hit = false;
    for (let i=0,j=loop.length-1; i<loop.length; j=i++) {
      const a=loop[i], b=loop[j];
      if ((a[1]>p[1])!==(b[1]>p[1]) && p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) hit=!hit;
    }
    return hit;
  }
  const outers = loops.filter(loop => loop.area > 0).sort((a,b) => a.area-b.area);
  const shapes = outers.map(loop => polygon(loop.points));
  for (const hole of loops.filter(loop => loop.area < 0)) {
    const owner = outers.findIndex(loop => inside(hole.points[0],loop.points));
    if (owner >= 0) shapes[owner].holes.push(polygon(hole.points,T.Path));
  }
  return shapes;
}

const X = [[.02,.27],[.12,.16],[.34,.38],[.56,.16],[.66,.27],[.45,.49],
  [.66,.71],[.56,.82],[.34,.59],[.12,.82],[.02,.71],[.23,.49]];
const COMMA = [[.04,.24],[.24,.24],[.24,.08],[.14,-.07],[.04,-.07],[.09,.07],[.04,.07]];
const DASH = [[.02,.44],[.65,.44],[.65,.57],[.02,.57]];
const BANK = new Map();

export function makeScoreGlyphGeometry(key) {
  const shapes = GLYPHS[key] ? shapesFromCells(GLYPHS[key]) :
    key === '×' ? [polygon(X)] : key === ',' ? [polygon(COMMA)] : key === '—' ? [polygon(DASH)] : null;
  if (!shapes?.length) return null;
  const geometry = new T.ExtrudeGeometry(shapes, {
    depth:DEPTH, steps:1, bevelEnabled:true, bevelThickness:BEVEL,
    bevelSize:BEVEL, bevelSegments:2, curveSegments:1,
  });
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (const {start,count,materialIndex} of geometry.groups) {
    for (let i=start;i<start+count;i++) {
      const face = materialIndex === 0;
      const bevel = !face && position.getZ(i) >= DEPTH-.003;
      const light = face ? 1 : bevel ? .72 : .38;
      colors[i*3]=light;
      colors[i*3+1]=light*(face ? 1 : .93);
      colors[i*3+2]=light*(face ? 1 : .87);
    }
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.clearGroups(); // One instanced draw per visible glyph kind.
  geometry.computeBoundingBox();
  geometry.userData.glyph=key;
  geometry.userData.holes=shapes.reduce((n,shape)=>n+shape.holes.length,0);
  return geometry;
}
function glyph(key) {
  if (!BANK.has(key)) BANK.set(key,makeScoreGlyphGeometry(key));
  return BANK.get(key);
}

export function sampleCatchScorePose(out, { time=0, progress=0, rank=0, stage=0, beat=0, settled=false, low=false } = {}) {
  if (settled) {
    out.x=0;out.y=0;out.roll=0;out.yaw=.25;out.pitch=-.14;out.scale=1;out.limb=0;
    return out;
  }
  const t = clamp(time,0,60);
  const r = clamp(rank,0,8)/8;
  const s = clamp(stage,0,6)/6;
  const k = clamp(beat,0,1);
  const envelope = ease(0,.13,t)*(1-ease(.74,1,progress))*(low ? .68 : 1);
  const x = envelope*(1.55+9.0*r+1.35*k*s);
  const y = envelope*(.68+3.45*r+.75*k*s);
  out.x = x*(.72*Math.sin(t*37)+.28*Math.sin(t*61+.7));
  out.y = y*(.72*Math.sin(t*31+.4)+.28*Math.sin(t*53));
  out.roll = envelope*(.017+.054*r+.014*s*k)*Math.sin(t*29);
  out.yaw = .25+envelope*(.052+.10*r)*Math.sin(t*18);
  out.pitch = -.14+envelope*(.035+.062*r)*Math.sin(t*22+.6);
  out.scale = 1+envelope*k*(.025+.075*s);
  out.limb = envelope*k*(.12+.34*s);
  return out;
}

function makeRig() {
  const scene=new T.Scene(); scene.name='catch-score-3d-scene';
  const camera=new T.PerspectiveCamera(33,1,.05,30); camera.name='catch-score-perspective';
  camera.position.z=VIEW_HEIGHT/(2*Math.tan(T.MathUtils.degToRad(camera.fov*.5)));
  camera.updateMatrixWorld(true);
  const rig=new T.Group(); rig.name='catch-score-local-glyphs'; scene.add(rig);
  const material=new T.MeshStandardMaterial({ color:0xffffff, vertexColors:true, roughness:.34, metalness:.16,
    emissive:0x1a232f, emissiveIntensity:.29 });
  material.name='catch-score-solid-bevel';
  const ambient=new T.AmbientLight(0xebf2ff,.92);
  const key=new T.DirectionalLight(0xffedcf,2.1); key.position.set(-2.6,3.8,4.7);
  const rim=new T.DirectionalLight(0xb7dcff,.88); rim.position.set(3.1,-.6,1.6);
  scene.add(ambient,key,rim);
  const meshes=new Map(), dummy=new T.Object3D();
  for (const ch of [...Object.keys(GLYPHS),'×',',','—']) {
    const geometry=glyph(ch);
    if (!geometry) continue;
    const block=new T.InstancedMesh(geometry,material,MAX_GLYPHS);
    block.name='catch-score-glyph-'+ch; block.count=0; block.frustumCulled=false;
    block.instanceMatrix.setUsage(T.DynamicDrawUsage);
    meshes.set(ch,block); rig.add(block);
  }
  let span=1,minX=-.5,maxX=.5,minY=-.52,maxY=.52,minZ=-.12,maxZ=.12;
  const corner=new T.Vector3();
  function load(text){
    for(const block of meshes.values()) block.count=0;
    let x=0,count=0,edgeX=0,lowY=Infinity,highY=-Infinity,lowZ=Infinity,highZ=-Infinity;
    for(const ch of text){
      if(++count>MAX_GLYPHS) break;
      if(/\s/u.test(ch)){ x+=.19; continue; }
      const exp=SUPER.indexOf(ch), block=meshes.get(exp<0?ch:String(exp));
      if(!block) continue;
      const scale=exp<0?1:.56;
      const bounds=block.geometry.boundingBox;
      const width=bounds.max.x-bounds.min.x;
      dummy.position.set(x-bounds.min.x*scale,(exp<0?0:.46)-.5,-DEPTH*.5);
      dummy.scale.setScalar(scale); dummy.updateMatrix();
      block.setMatrixAt(block.count++,dummy.matrix);
      edgeX=Math.max(edgeX,x+width*scale);
      lowY=Math.min(lowY,dummy.position.y+bounds.min.y*scale);
      highY=Math.max(highY,dummy.position.y+bounds.max.y*scale);
      lowZ=Math.min(lowZ,dummy.position.z+bounds.min.z*scale);
      highZ=Math.max(highZ,dummy.position.z+bounds.max.z*scale);
      x+=(width+.115)*scale;
    }
    span=Math.max(.55,x-.08);
    minX=-span*.5-.004;maxX=edgeX-span*.5+.004;
    minY=Number.isFinite(lowY)?lowY-.004:-.52;maxY=Number.isFinite(highY)?highY+.004:.52;
    minZ=Number.isFinite(lowZ)?lowZ-.004:-.12;maxZ=Number.isFinite(highZ)?highZ+.004:.12;
    for(const block of meshes.values()) {
      if(block.count===0) continue;
      for(let i=0;i<block.count;i++) {
        block.getMatrixAt(i,dummy.matrix);
        dummy.matrix.elements[12]-=span*.5;
        block.setMatrixAt(i,dummy.matrix);
      }
      block.instanceMatrix.needsUpdate=true;
    }
  }
  const pose={};
  function slotFits(scale) {
    rig.scale.setScalar(scale);
    rig.updateMatrix();
    for(let i=0;i<8;i++){
      corner.set(i&1?minX:maxX,i&2?minY:maxY,i&4?minZ:maxZ).applyMatrix4(rig.matrix);
      if (corner.z>camera.position.z-camera.near) return false;
      corner.project(camera);
      // .94 NDC leaves 3% of the slot on each edge, including the bevel.
      if (!(Math.abs(corner.x)<=.94&&Math.abs(corner.y)<=.94)) return false;
    }
    return true;
  }
  function drawPose(frame,width,height,tint){
    sampleCatchScorePose(pose,frame);
    const aspect=width/height;
    if(camera.aspect!==aspect){ camera.aspect=aspect; camera.updateProjectionMatrix(); }
    const units=VIEW_HEIGHT/height;
    const fit=Math.min(1,Math.max(.32,(width-36)*units/span));
    rig.position.set(pose.x*units,-.012+pose.y*units,0);
    // Keep near-side wide strings from looming into their adjacent captions.
    const tilt=Math.min(1,3.0/span);
    rig.rotation.set(pose.pitch*(.72+.28*tilt),pose.yaw*tilt,pose.roll*tilt);
    const requested=pose.scale*fit;
    if(!slotFits(requested)){
      let ok=0,over=requested;
      for(let i=0;i<7;i++){
        const mid=(ok+over)*.5;
        if(slotFits(mid)) ok=mid; else over=mid;
      }
      rig.scale.setScalar(ok);
    }
    material.color.set(tint||'#c0e0ec');
    rim.intensity=.88+pose.limb;
    material.emissiveIntensity=.29+pose.limb*.45;
  }
  return {scene,camera,load,drawPose,dispose(){
    for(const block of meshes.values()) block.dispose();
    material.dispose();
    scene.clear(); // Shared immutable glyph geometry remains in BANK.
  }};
}

// Shares the ranch renderer, not its visible framebuffer. A 2D composite
// puts the real lit mesh above the existing framed DOM without changing it.
export function createCatchScore3D(line, semantic, { low=false } = {}) {
  if (!line || !semantic || !line.ownerDocument) return null;
  const doc=line.ownerDocument;
  const canvas=doc.createElement('canvas');
  canvas.id='catchScore3d';
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',inset:'-5px 0',width:'100%',height:'calc(100% + 10px)',
    transform:'scaleY(-1)',pointerEvents:'none',visibility:'hidden'});
  const compositor=canvas.getContext('2d',{alpha:true});
  if (!compositor) return null;
  const oldPosition=line.style.position,oldWidth=line.style.width;
  line.style.position='relative'; line.style.width='100%';
  line.append(canvas);
  line.dataset.renderMode='text';
  let rig=null,target=null,bytes=null,pixels=null,closed=false,failed=false,visible=false,pending=false;
  let revision=0, drawn=-1, lastStart=-Infinity, lastShown=-Infinity, width=0,height=0,loaded='';
  const frame={time:0,progress:0,rank:0,stage:0,beat:0,settled:false,opacity:1,low};
  let text='',tint='#c0e0ec';

  function restoreText() {
    if (!visible) return;
    visible=false; semantic.style.color=''; semantic.style.textShadow='';
    canvas.style.visibility='hidden'; line.dataset.renderMode='text';
  }
  function releaseTarget() {
    target?.dispose(); target=null; bytes=null; pixels=null;
  }
  function fail() {
    if(failed) return;
    failed=true;
    restoreText(); rig?.dispose(); rig=null;
    releaseTarget(); canvas.remove();
    line.style.position=oldPosition; line.style.width=oldWidth;
  }
  function setText(next, color) {
    if (next !== text) { text=next; revision++; drawn=-1;
      if(frame.settled) restoreText();
    }
    if (color && color!==tint) { tint=color; revision++; drawn=-1; }
  }
  function setFrame(next) {
    if (next.settled && !frame.settled) { revision++; drawn=-1; restoreText(); }
    Object.assign(frame,next);
  }
  function render(renderer) {
    if(closed||failed||!text) return;
    if(doc.hidden||frame.opacity<.12){ restoreText(); return; }
    const now=performance.now();
    if(visible && !frame.settled && now-lastShown>STALE_MS) restoreText();
    if(pending){
      if(now-lastStart>TIMEOUT_MS) fail();
      return;
    }
    if(now-lastStart<(low?LOW_FRAME_MS:FAST_FRAME_MS)) return;
    let request;
    try {
      if(typeof renderer?.readRenderTargetPixelsAsync!=='function' || renderer.getContext()?.isContextLost?.()) { fail(); return; }
      // An unrelated offscreen pass may own the context; only run after the ranch framebuffer.
      if(renderer.getRenderTarget()!==null) { restoreText(); return; }
      const cssWidth=Math.floor(canvas.clientWidth),cssHeight=Math.floor(canvas.clientHeight);
      if(!(cssWidth>8&&cssHeight>8)) { restoreText(); return; }
      const device=Math.min(1.25,Math.max(.75,renderer.getPixelRatio?.()||1));
      const pixelScale=Math.min(device,(low?CATCH_SCORE_BOUNDS.lowWidth:CATCH_SCORE_BOUNDS.width)/cssWidth,
        (low?CATCH_SCORE_BOUNDS.lowHeight:CATCH_SCORE_BOUNDS.height)/cssHeight);
      const w=Math.max(1,Math.floor(cssWidth*pixelScale)),h=Math.max(1,Math.floor(cssHeight*pixelScale));
      if(w!==width||h!==height||!target){
        if(target) releaseTarget();
        width=w;height=h;canvas.width=w;canvas.height=h;
        // Canvas rows are visually reversed once via CSS; no per-frame row buffers.
        bytes=new Uint8Array(w*h*4);
        pixels=compositor.createImageData(w,h);
        target=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,
          colorSpace:T.SRGBColorSpace,magFilter:T.LinearFilter,minFilter:T.LinearFilter,samples:low?0:2});
        revision++;drawn=-1;restoreText();
      }
      if(frame.settled&&drawn===revision&&visible) return;
      rig??=makeRig();
      if(loaded!==text){rig.load(text);loaded=text;}
      rig.drawPose(frame,cssWidth,cssHeight,tint);
      const stamp=revision, buffer=bytes, image=pixels;
      const previousColor=renderer.getClearColor(clearColor), previousAlpha=renderer.getClearAlpha();
      const oldAutoClear=renderer.autoClear;
      const oldInfoReset=renderer.info?.autoReset;
      lastStart=now; pending=true;
      try {
        // setRenderTarget internally saves/restores framebuffer viewport and scissor.
        // Never set the global viewport/scissor or main renderer resolution here.
        renderer.autoClear=false;
        if(renderer.info) renderer.info.autoReset=false;
        renderer.setRenderTarget(target);
        renderer.setClearColor(0,0);
        renderer.clear(true,true,false);
        renderer.render(rig.scene,rig.camera);
        request=renderer.readRenderTargetPixelsAsync(target,0,0,w,h,buffer);
      } finally {
        try {
          renderer.setRenderTarget(null);
          renderer.setClearColor(previousColor,previousAlpha);
        } finally {
          renderer.autoClear=oldAutoClear;
          if(renderer.info) renderer.info.autoReset=oldInfoReset;
        }
      }
      Promise.resolve(request).then(result=>{
        pending=false;
        if(closed||failed||buffer!==bytes||stamp!==revision||doc.hidden||frame.opacity<.12) return;
        if(!result) { fail(); return; }
        let usable=false;
        for(let i=3;i<buffer.length;i+=48) if(buffer[i]>32) {usable=true;break;}
        if(!usable) { fail(); return; }
        image.data.set(buffer);
        compositor.putImageData(image,0,0);
        lastShown=performance.now();drawn=stamp;
        if(!visible){
          visible=true;semantic.style.color='transparent';semantic.style.textShadow='none';
          canvas.style.visibility='visible';line.dataset.renderMode='mesh';
        }
      }).catch(()=>{pending=false;fail();});
    } catch {
      if(request) Promise.resolve(request).catch(()=>{});
      pending=false;fail();
    }
  }
  const clearColor=new T.Color();
  return {setText,setFrame,render,get visible(){return visible;},dispose(){if(!closed){closed=true;revision++;fail();}}};
}
