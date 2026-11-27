// 3D model of a station. The work surface carries the procedural scene from
// scenes.ts (the same one the model detects on); around it stands a simple
// line-drawn rig for the machine and the camera that watches it.
// Drag to orbit, scroll to zoom.

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STATION_BY_ID, type StationDef } from '../data/plant';
import { topDefect, useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { VH, VW, createScene, drawDets, drawHeat } from './scenes';

// drawn in the colours of the page, read when the model is built
let INK = 0x15191c;
let SHEET = 0xf7f8f5;
let STEEL = 0xe3e6e1;
let RULE = 0xb9beb8;
let RULE2 = 0xd7dad5;
let RED = 0xc8201a;
function readPalette() {
  const css = getComputedStyle(document.documentElement);
  const hex = (name: string) => new THREE.Color(css.getPropertyValue(name).trim()).getHex();
  INK = hex('--ink');
  SHEET = hex('--paper');
  STEEL = hex('--equip');
  RULE = hex('--rule');
  RULE2 = hex('--rule-2');
  RED = hex('--red');
}

const SW = 9.6; // work surface, world units
const SD = 5.4;
const TOP = 0.9;

type Tick = (t: number, alert: boolean) => void;

function part(geo: THREE.BufferGeometry, color = SHEET, opacity = 1) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), new THREE.LineBasicMaterial({ color: INK }));
  g.add(mesh, edges);
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color = SHEET, opacity = 1) => {
  const p = part(new THREE.BoxGeometry(w, h, d), color, opacity);
  p.position.set(x, y, z);
  return p;
};
const cyl = (r: number, h: number, x: number, y: number, z: number, color = SHEET) => {
  const p = part(new THREE.CylinderGeometry(r, r, h, 20), color);
  p.position.set(x, y, z);
  return p;
};

/** The machine around the work surface, by station type. Returns its per-frame animation. */
function buildRig(def: StationDef, root: THREE.Group): Tick {
  switch (def.kind) {
    case 'press': {
      // C-frame press: uprights at the back, arm reaching over the part
      root.add(box(0.4, 4.1, 0.5, -1.3, TOP + 2.05, -2.35), box(0.4, 4.1, 0.5, 1.3, TOP + 2.05, -2.35));
      root.add(box(3.4, 0.55, 3.1, 0, TOP + 4.1, -1.05, STEEL));
      const ram = cyl(0.42, 1.5, 0, TOP + 3.1, 0, STEEL);
      const tool = cyl(0.8, 0.22, 0, TOP + 2.25, 0);
      root.add(ram, tool);
      return (t) => {
        const c = (t * 0.55) % 1;
        const down = c < 0.3 ? c / 0.3 : c < 0.45 ? 1 : c < 0.75 ? 1 - (c - 0.45) / 0.3 : 0;
        const y = down * 1.7;
        ram.position.y = TOP + 3.1 - y;
        tool.position.y = TOP + 2.25 - y;
      };
    }
    case 'robot': {
      const base = cyl(0.55, 0.5, -3.4, TOP + 0.25, -1.7, STEEL);
      const yaw = new THREE.Group();
      yaw.position.set(-3.4, TOP + 0.5, -1.7);
      const shoulder = new THREE.Group();
      const upper = box(0.34, 2.4, 0.34, 0, 1.2, 0);
      const elbow = new THREE.Group();
      elbow.position.y = 2.4;
      const fore = box(0.26, 2.1, 0.26, 0, 1.05, 0);
      const wrist = cyl(0.2, 0.5, 0, 2.25, 0, STEEL);
      elbow.add(fore, wrist);
      shoulder.add(upper, elbow);
      yaw.add(shoulder);
      root.add(base, yaw);
      root.add(box(0.08, 2.2, 0.08, -4.7, TOP + 1.1, -2.6), box(0.08, 2.2, 0.08, 4.7, TOP + 1.1, -2.6), box(9.4, 0.08, 0.08, 0, TOP + 2.2, -2.6));
      return (t) => {
        yaw.rotation.y = -0.55 + Math.sin(t * 0.7) * 0.5;
        shoulder.rotation.z = -0.55 + Math.sin(t * 1.1) * 0.16;
        elbow.rotation.z = -1.35 + Math.sin(t * 1.1 + 1) * 0.28;
      };
    }
    case 'cnc': {
      root.add(box(8.6, 3.4, 0.14, 0, TOP + 1.7, -2.55, SHEET, 0.55));
      root.add(box(0.14, 3.4, 5.0, -4.3, TOP + 1.7, 0, SHEET, 0.3), box(0.14, 3.4, 5.0, 4.3, TOP + 1.7, 0, SHEET, 0.3));
      root.add(box(8.6, 0.3, 0.5, 0, TOP + 3.2, -1.2, STEEL));
      const head = box(1.1, 1.3, 1.1, 0, TOP + 2.6, -1.2, STEEL);
      const spindle = cyl(0.24, 1.1, 0, -1.1, 0);
      head.add(spindle);
      root.add(head);
      return (t) => {
        head.position.x = Math.sin(t * 0.6) * 1.7;
        head.position.y = TOP + 2.45 + Math.sin(t * 1.3) * 0.12;
        spindle.rotation.y = t * 14;
      };
    }
    case 'thermal': {
      root.add(box(9.9, 2.5, 5.7, 0, TOP + 1.25, 0, SHEET, 0.18));
      for (const x of [-3.2, 0, 3.2]) root.add(box(0.5, 0.18, 5.0, x, TOP + 2.2, 0, STEEL));
      root.add(cyl(0.3, 2.2, -3.8, TOP + 3.6, -1.6, STEEL));
      return () => {};
    }
    case 'paint': {
      root.add(box(9.6, 3.6, 0.14, 0, TOP + 1.8, -2.7, SHEET, 0.7));
      root.add(box(0.14, 3.6, 3.2, -4.8, TOP + 1.8, -1.1, SHEET, 0.45), box(0.14, 3.6, 3.2, 4.8, TOP + 1.8, -1.1, SHEET, 0.45));
      const gunArm = new THREE.Group();
      gunArm.position.set(0, TOP + 2.7, -2.5);
      gunArm.add(box(0.16, 0.16, 2.0, 0, 0, 1.0, STEEL), cyl(0.14, 0.7, 0, -0.35, 2.0));
      root.add(gunArm);
      return (t) => {
        gunArm.position.x = Math.sin(t * 0.9) * 2.6;
      };
    }
    default: {
      // conveyor: side rails and an inspection portal
      root.add(box(SW + 1.6, 0.3, 0.18, 0, TOP + 0.15, -SD / 2 - 0.1, STEEL), box(SW + 1.6, 0.3, 0.18, 0, TOP + 0.15, SD / 2 + 0.1, STEEL));
      root.add(box(0.2, 2.6, 0.2, -1.6, TOP + 1.3, -SD / 2 - 0.3), box(0.2, 2.6, 0.2, -1.6, TOP + 1.3, SD / 2 + 0.3));
      root.add(box(0.2, 0.2, SD + 0.8, -1.6, TOP + 2.6, 0, STEEL));
      root.add(box(0.5, 0.12, SD * 0.8, -1.6, TOP + 2.44, 0));
      return () => {};
    }
  }
}

export default function StationTwin({ stationId }: { stationId: string }) {
  const theme = useUI((s) => s.theme);
  const hostRef = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false); // no WebGL: show the scene as a plain picture

  useEffect(() => {
    const host = hostRef.current!;
    const def = STATION_BY_ID[stationId];
    readPalette();

    // the live work-surface picture
    const tex2d = document.createElement('canvas');
    tex2d.width = VW;
    tex2d.height = VH;
    const tctx = tex2d.getContext('2d')!;
    const scene2d = createScene(def.kind, def.id);
    let st = 1.25;
    const paint = (dt: number) => {
      st += dt;
      const s = useSim.getState();
      const r = s.st[def.id];
      tctx.save();
      const out = scene2d.draw(tctx, { t: st, dt, conf: r.conf, baseline: def.baseline, defect: topDefect(def.id, s.incidents), part: def.part, okLabel: def.classes[0] });
      tctx.restore();
      drawHeat(tctx, out.blobs, st);
      drawDets(tctx, out.dets);
      return r.status === 'alert';
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFlat(true);
      tex2d.className = 'twin-flat';
      host.appendChild(tex2d);
      let raf = 0;
      let last = performance.now();
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        if (now - last < 40) return;
        paint(Math.min(0.1, (now - last) / 1000));
        last = now;
      };
      raf = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(raf);
        tex2d.remove();
      };
    }

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 200);
    cam.position.set(7.4, 8.4, 11.8);
    const controls = new OrbitControls(cam, renderer.domElement);
    controls.target.set(0, TOP + 1.9, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 7;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.55;
    const stopSpin = () => (controls.autoRotate = false);
    renderer.domElement.addEventListener('pointerdown', stopSpin);
    renderer.domElement.addEventListener('wheel', stopSpin, { passive: true });

    const grid = new THREE.GridHelper(40, 40, RULE, RULE2);
    scene.add(grid);

    const root = new THREE.Group();
    scene.add(root);

    // table
    root.add(box(SW + 0.3, 0.3, SD + 0.3, 0, TOP - 0.16, 0, STEEL));
    for (const [x, z] of [[-4.5, -2.4], [4.5, -2.4], [-4.5, 2.4], [4.5, 2.4]]) root.add(box(0.26, TOP - 0.3, 0.26, x, (TOP - 0.3) / 2, z));
    const texture = new THREE.CanvasTexture(tex2d);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(SW, SD), new THREE.MeshBasicMaterial({ map: texture }));
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = TOP;
    root.add(surface);

    // the camera that watches the station, with its field of view
    const CAM_Y = TOP + 5.6;
    root.add(box(0.16, CAM_Y + 0.2, 0.16, 0, (CAM_Y + 0.2) / 2, -SD / 2 - 0.9));
    root.add(box(0.14, 0.14, SD / 2 + 0.9, 0, CAM_Y + 0.1, -(SD / 2 + 0.9) / 2));
    root.add(box(0.7, 0.42, 0.42, 0, CAM_Y - 0.2, 0, INK));
    const fr: number[] = [];
    for (const [x, z] of [[-SW / 2, -SD / 2], [SW / 2, -SD / 2], [SW / 2, SD / 2], [-SW / 2, SD / 2]]) fr.push(0, CAM_Y - 0.42, 0, x, TOP + 0.01, z);
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fr, 3));
    const fmat = new THREE.LineDashedMaterial({ color: INK, dashSize: 0.22, gapSize: 0.16 });
    const frustum = new THREE.LineSegments(fgeo, fmat);
    frustum.computeLineDistances();
    root.add(frustum);

    const tick = buildRig(def, root);

    const size = () => {
      const w = host.clientWidth || 520;
      const h = host.clientHeight || 292;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size);
    ro.observe(host);
    size();

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let t = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      t += dt;
      acc += dt;
      if (acc > 1 / 24) {
        const alert = paint(acc);
        acc = 0;
        texture.needsUpdate = true;
        fmat.color.setHex(alert ? RED : INK);
        tick(t, alert);
      }
      controls.update();
      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [stationId, theme]);

  return (
    <div className="twin">
      <div className="twin-stage" ref={hostRef} />
      <div className="twin-note mono">{flat ? '3D needs WebGL · showing the surface flat' : 'drag to orbit · scroll to zoom'}</div>
    </div>
  );
}
