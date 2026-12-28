import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { totalLength } from "../vehicle/geometry";
import type { VehicleDesign } from "../vehicle/types";
import { buildSolids } from "./mesh";

type Mode = "solid" | "transparent" | "wireframe";

interface Scene3 { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; model: THREE.Group; render: () => void }

export default function View3D({ design, selected, onSelect }: { design: VehicleDesign; selected: string | null; onSelect: (id: string | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const three = useRef<Scene3 | null>(null);
  const [mode, setMode] = useState<Mode>("transparent");
  const [explode, setExplode] = useState(0);
  const [failed, setFailed] = useState(false);
  const length = Math.max(0.1, totalLength(design));
  const select = useRef(onSelect);
  select.current = onSelect;

  const frame = () => {
    const t = three.current;
    if (!t) return;
    const spread = length * (1 + explode);
    t.controls.target.set(spread / 2, 0, 0);
    t.camera.position.set(spread * 0.5 + spread * 0.45, spread * 0.4, spread * 0.8);
    t.camera.near = spread / 200;
    t.camera.far = spread * 30;
    t.camera.updateProjectionMatrix();
    t.controls.update();
    t.render();
  };

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0e16);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x303845, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(1, 2, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    const model = new THREE.Group();
    scene.add(model);
    const render = () => renderer.render(scene, camera);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener("change", render);
    three.current = { renderer, scene, camera, controls, model, render };

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    });
    resize.observe(el);

    // A click that did not drag selects the frontmost part.
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      const box = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(model.children, false)[0];
      select.current(hit ? (hit.object.userData.id as string) : null);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    return () => {
      resize.disconnect();
      controls.dispose();
      dispose(model);
      renderer.dispose();
      renderer.domElement.remove();
      three.current = null;
    };
  }, []);

  useEffect(() => {
    const t = three.current;
    if (!t) return;
    dispose(t.model);
    for (const part of buildSolids(design)) {
      const active = part.id === selected;
      const seeThrough = mode === "transparent" && part.external && !active;
      const mesh = new THREE.Mesh(
        part.geometry,
        new THREE.MeshStandardMaterial({
          color: active ? 0xf2a93b : part.kind === "motor" ? 0x8c5a4a : part.external ? 0xc9ced6 : 0x6f8db3,
          roughness: 0.6,
          wireframe: mode === "wireframe",
          transparent: seeThrough,
          opacity: seeThrough ? 0.22 : 1,
          depthWrite: !seeThrough,
          side: THREE.DoubleSide,
        }),
      );
      mesh.userData.id = part.id;
      mesh.position.x = part.order * explode * length * 0.12;
      t.model.add(mesh);
    }
    const axis = t.scene.getObjectByName("axes");
    if (axis) t.scene.remove(axis);
    const helpers = new THREE.Group();
    helpers.name = "axes";
    const grid = new THREE.GridHelper(length * 2, 20, 0x34425c, 0x1c2536);
    grid.position.set(length / 2, -length * 0.2, 0);
    helpers.add(grid, new THREE.AxesHelper(length * 0.15));
    t.scene.add(helpers);
    t.render();
  }, [design, selected, mode, explode, length]);

  // Reframe only when the vehicle length changes, so edits do not reset the user's view.
  useEffect(frame, [length]);

  if (failed) return <div className="ow-empty">3D view needs WebGL, which this browser or device has disabled.</div>;
  return (
    <div>
      <div className="dz-tools">
        <div className="ow-seg" role="group" aria-label="Render mode">
          {(["solid", "transparent", "wireframe"] as Mode[]).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
          ))}
        </div>
        <label className="dz-slider">Explode
          <input type="range" min={0} max={1} step={0.05} value={explode} onChange={(e) => setExplode(Number(e.target.value))} />
        </label>
        <button type="button" className="ow-btn ow-btn-sm" onClick={frame}>Fit view</button>
      </div>
      <div className="dz-canvas3d" ref={host} role="img" aria-label={`3D view of ${design.name}`} />
    </div>
  );
}

function dispose(group: THREE.Group) {
  for (const child of [...group.children]) {
    const mesh = child as THREE.Mesh;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    group.remove(child);
  }
}
