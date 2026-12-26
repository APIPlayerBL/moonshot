import * as THREE from 'three';
import { EXO_ZONES } from './exo-catalog.js';

const solarStyles = {
  moon: { colors: [0x9299a8, 0x626979, 0xd5d9de] },
  mercury: { colors: [0x94939c, 0x64636c, 0xc8bcc0] },
  venus: { colors: [0xe8b660, 0xb47c3d, 0xffe6a8], bands: true },
  earth: { colors: [0x396fc6, 0x48a861, 0xcde9f4] },
  mars: { colors: [0xc75c39, 0x943a29, 0xf6a060] },
  jupiter: { colors: [0xe6be94, 0xad7550, 0xffebcc], bands: true, spot: true },
  saturn: { colors: [0xdfba81, 0xbc905b, 0xffe3ad], bands: true, ring: 1.65 },
  uranus: { colors: [0x84ccd1, 0x59a6b3, 0xc5eff0], bands: true, ring: 1.40 },
  neptune: { colors: [0x4a77d8, 0x304baf, 0x94b6ed], bands: true }
};

function styleFor(id) {
  const exo = EXO_ZONES[id];
  if (exo) return { colors: exo.palette.slice(0, 3), ring: exo.ring, bands: exo.atmospheric, seed: exo.ordinal + 1 };
  return solarStyles[id] ?? solarStyles.moon;
}

function pattern(x, y, z, style) {
  const phase = style.seed ?? 0;
  if (style.spot && y >= -2 && y <= 0 && z >= 3 && Math.abs(x) <= 2 &&
      x*x / 5 + (y+1)*(y+1) <= 1.7) return 0xc96549;
  if (style.bands) {
    const stripe = (y + Math.round(.55*Math.sin(x*.65+z*.75+phase)) + 12) % 5;
    return style.colors[stripe === 0 ? 1 : stripe === 3 ? 2 : 0];
  }
  const noise = Math.sin(x*.63 + z*.81 + phase) * Math.cos(y*.91 - z*.37 + phase*.7) +
    .35*Math.sin(x*2.7 + y*2.9 + z*3.1);
  return style.colors[noise > .48 ? 1 : noise < -.66 ? 2 : 0];
}

function createModel(id, geometry, studGeometry, material) {
  const style = styleFor(id);
  const model = new THREE.Group();
  const cells = [];
  const radius = 4;
  for (let x = -radius; x <= radius; x++) {
    for (let y = -radius; y <= radius; y++) {
      for (let z = -radius; z <= radius; z++) {
        const inside = (a,b,c) => a*a+b*b+c*c <= radius*radius+.2;
        if (!inside(x,y,z)) continue;
        const surface = !inside(x+1,y,z) || !inside(x-1,y,z) ||
          !inside(x,y+1,z) || !inside(x,y-1,z) || !inside(x,y,z+1) || !inside(x,y,z-1);
        if (!surface) continue;
        cells.push({ x, y, z, color: pattern(x,y,z,style), stud: !inside(x,y+1,z) });
      }
    }
  }
  const bricks = new THREE.InstancedMesh(geometry,material,cells.length);
  const studs = new THREE.InstancedMesh(studGeometry,material,cells.filter(cell => cell.stud).length);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let studIndex = 0;
  cells.forEach((cell,i) => {
    pose.position.set(cell.x*.24,cell.y*.24,cell.z*.24);
    pose.updateMatrix();
    color.setHex(cell.color);
    bricks.setMatrixAt(i,pose.matrix);
    bricks.setColorAt(i,color);
    if (cell.stud) {
      pose.position.y += .135;
      pose.updateMatrix();
      studs.setMatrixAt(studIndex,pose.matrix);
      studs.setColorAt(studIndex++,color);
    }
  });
  model.add(bricks,studs);
  if (style.ring) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.13,style.ring,64),
      new THREE.MeshStandardMaterial({color: style.colors[2],side:THREE.DoubleSide,roughness:.65}));
    ring.rotation.x = Math.PI/2;
    model.add(ring);
    const line = new THREE.Mesh(new THREE.RingGeometry(style.ring*.87,style.ring*.92,64),
      new THREE.MeshStandardMaterial({color:style.colors[1],side:THREE.DoubleSide,roughness:.65}));
    line.rotation.x = Math.PI/2;
    line.position.y = .008;
    model.add(line);
  }
  model.rotation.z = id === 'uranus' ? .85 : .21;
  return model;
}

export function createPlanetPreviewRenderer(root) {
  const document = root.ownerDocument;
  const window = document.defaultView;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    // A flat colored orb keeps the planet identifiable when WebGL is unavailable.
    const refresh = () => {
      for (const element of root.querySelectorAll('.planet-preview[data-planet-id]')) {
        const hex = color => '#' + color.toString(16).padStart(6,'0');
        const style = styleFor(element.dataset.planetId);
        element.style.background = 'radial-gradient(circle at 44% 34%, '+hex(style.colors[2])+' 5%, '+hex(style.colors[0])+' 28%, '+hex(style.colors[1])+' 47%, transparent 48%)';
      }
    };
    refresh();
    return { refresh, dispose() {} };
  }
  renderer.setClearColor(0,0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff1dc,0x697ca4,2.1));
  const key = new THREE.DirectionalLight(0xfff4df,3.0);
  key.position.set(-4,6,5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9abbff,1.3);
  fill.position.set(3,0,-4);
  scene.add(fill);
  const camera = new THREE.OrthographicCamera(-1.9,1.9,1.9,-1.9,.1,20);
  camera.position.set(0,2.6,6);
  camera.lookAt(0,0,0);
  const geometry = new THREE.BoxGeometry(.237,.237,.237);
  const studGeometry = new THREE.CylinderGeometry(.065,.065,.043,12);
  const material = new THREE.MeshStandardMaterial({ roughness:.64, metalness:.02 });
  const entries = new Map();
  let frame = 0;
  let previous = -Infinity;
  let disposed = false;

  function remove(entry) {
    entry.model.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      if (object.isMesh && object.geometry !== geometry && object.geometry !== studGeometry) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    entry.canvas.remove();
  }
  function draw(time) {
    frame = 0;
    if (disposed || document.hidden) return;
    if (time - previous >= 40 || motion.matches) {
      previous = time;
      for (const [element,entry] of entries) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2 || rect.bottom < 0 || rect.top > window.innerHeight ||
            rect.right < 0 || rect.left > window.innerWidth) continue;
        const width = Math.min(256,Math.ceil(rect.width * Math.min(window.devicePixelRatio || 1, 2)));
        const height = Math.min(256,Math.ceil(rect.height * Math.min(window.devicePixelRatio || 1, 2)));
        const aspect = width / height;
        const extent = styleFor(entry.id).ring ? 1.9 : 1.42;
        camera.left = -extent*Math.max(aspect,1);
        camera.right = -camera.left;
        camera.top = extent*Math.max(1/aspect,1);
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        if (entry.canvas.width !== width || entry.canvas.height !== height) {
          entry.canvas.width = width;
          entry.canvas.height = height;
        }
        renderer.setSize(width,height,false);
        entry.model.rotation.y = motion.matches ? .28 : .28 + time*.00032;
        scene.add(entry.model);
        renderer.render(scene,camera);
        entry.context.clearRect(0,0,width,height);
        entry.context.drawImage(renderer.domElement,0,0);
        scene.remove(entry.model);
      }
    }
    if (!motion.matches && entries.size) requestDraw();
  }
  function requestDraw() {
    if (!disposed && !frame && !document.hidden) frame = window.requestAnimationFrame(draw);
  }
  const resizeObserver = new window.ResizeObserver(requestDraw);
  function refresh() {
    if (disposed) return;
    const elements = new Set(root.querySelectorAll('.planet-preview[data-planet-id]'));
    for (const [element,entry] of entries) {
      if (!elements.has(element) || entry.id !== element.dataset.planetId) {
        resizeObserver.unobserve(element);
        remove(entry);
        entries.delete(element);
      }
    }
    for (const element of elements) {
      if (entries.has(element)) continue;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden','true');
      Object.assign(canvas.style,{width:'100%',height:'100%',display:'block',pointerEvents:'none'});
      const context = canvas.getContext('2d');
      if (!context) continue;
      element.append(canvas);
      const id = element.dataset.planetId;
      entries.set(element,{id,canvas,context,model:createModel(id,geometry,studGeometry,material)});
      resizeObserver.observe(element);
    }
    previous = -Infinity;
    requestDraw();
  }
  document.addEventListener('visibilitychange',requestDraw);
  motion.addEventListener('change',requestDraw);
  root.addEventListener('scroll',requestDraw,true);
  refresh();
  return {
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',requestDraw);
      motion.removeEventListener('change',requestDraw);
      root.removeEventListener('scroll',requestDraw,true);
      resizeObserver.disconnect();
      for (const entry of entries.values()) remove(entry);
      entries.clear();
      geometry.dispose();
      studGeometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
