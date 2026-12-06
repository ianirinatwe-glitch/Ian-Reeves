/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  Box,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Grid,
  Move,
  RotateCw,
  Ruler,
  Scale,
  RotateCcw,
} from "lucide-react";
import { AerodynamicInputs, calculateCFD } from "../simulation/aerodynamics.ts";

export type ViewportPartId = "all" | "nose" | "body" | "fins";
export type ViewportRenderMode = "pbr" | "wireframe" | "inspect" | "xray";
export type ViewportCameraPreset = "iso" | "side" | "top" | "front" | "nose";
export type ViewportTransformMode = "orbit" | "translate" | "rotate" | "scale";

export interface Omega3DViewportProps {
  category?: "rocket" | "plane";
  aeroInputs: AerodynamicInputs;
  wingOffsetRatio?: number;
  tailSpan?: number;
  cfdStats?: {
    cg: number;
    cp: number;
    staticMargin: number;
    stabilityStatus: string;
    dragForce: number;
  };
  selectedPart?: ViewportPartId;
  onSelectPart?: (part: ViewportPartId) => void;
  heightClass?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

const CAMERA_PRESET_DIRS: Record<ViewportCameraPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(0.62, 0.38, 0.72).normalize(),
  side: new THREE.Vector3(0.0, 0.06, 1.0).normalize(),
  top: new THREE.Vector3(0.0, 1.0, 0.04).normalize(),
  front: new THREE.Vector3(-1.0, 0.14, 0.12).normalize(),
  nose: new THREE.Vector3(-0.78, 0.25, 0.58).normalize(),
};

function createNoseProfileRadius(
  t: number,
  halfD: number,
  noseconeType: AerodynamicInputs["noseconeType"]
): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (noseconeType === "conical") {
    return halfD * clamped;
  }
  if (noseconeType === "elliptical") {
    return halfD * Math.sqrt(Math.max(0, 1 - (1 - clamped) * (1 - clamped)));
  }
  if (noseconeType === "karman") {
    const theta = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * clamped)));
    return (
      halfD *
      Math.sqrt(Math.max(0, (theta - Math.sin(2 * theta) / 2) / Math.PI))
    );
  }
  // Tangent ogive approximation
  return halfD * Math.sin((clamped * Math.PI) / 2);
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export default function Omega3DViewport({
  category = "rocket",
  aeroInputs,
  wingOffsetRatio = 0.52,
  tailSpan = 1.6,
  cfdStats,
  selectedPart: controlledPart,
  onSelectPart,
  heightClass = "h-[430px]",
  title = "3D Aerospace Engineering Viewport",
  subtitle,
  compact = false,
}: Omega3DViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  // Interactive CAD toolbar state
  const [internalPart, setInternalPart] = useState<ViewportPartId>("all");
  const activePart = controlledPart ?? internalPart;
  const setActivePart = useCallback(
    (part: ViewportPartId) => {
      setInternalPart(part);
      onSelectPart?.(part);
    },
    [onSelectPart]
  );

  const [renderMode, setRenderMode] = useState<ViewportRenderMode>("pbr");
  const [xrayOpacity, setXrayOpacity] = useState<number>(0.38);
  const [cameraMode, setCameraMode] = useState<"perspective" | "orthographic">(
    "perspective"
  );
  const [activePreset, setActivePreset] = useState<ViewportCameraPreset>("iso");
  const [transformMode, setTransformMode] =
    useState<ViewportTransformMode>("orbit");
  const [showMeasurements, setShowMeasurements] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showStreamlines, setShowStreamlines] = useState<boolean>(true);
  const [isSoftwareGl, setIsSoftwareGl] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredPart, setHoveredPart] = useState<ViewportPartId | null>(null);

  // Live aerodynamic stats
  const computedStats = useMemo(() => {
    if (cfdStats) return cfdStats;
    const res = calculateCFD(aeroInputs);
    return {
      cg: res.cg,
      cp: res.cp,
      staticMargin: res.staticMargin,
      stabilityStatus: res.stabilityStatus,
      dragForce: res.dragForce,
    };
  }, [aeroInputs, cfdStats]);

  const totalMeters = Math.max(
    0.2,
    aeroInputs.length + aeroInputs.noseconeLength
  );

  // DOM refs for 60fps projected 2D dimension & CG/CP overlays without React re-renders
  const cgOverlayRef = useRef<HTMLDivElement>(null);
  const cpOverlayRef = useRef<HTMLDivElement>(null);
  const noseOverlayRef = useRef<HTMLDivElement>(null);
  const lengthOverlayRef = useRef<HTMLDivElement>(null);
  const finOverlayRef = useRef<HTMLDivElement>(null);
  const dimLineSvgRef = useRef<SVGLineElement>(null);
  const trihedronRefs = {
    x: useRef<SVGLineElement>(null),
    y: useRef<SVGLineElement>(null),
    z: useRef<SVGLineElement>(null),
    xt: useRef<SVGTextElement>(null),
    yt: useRef<SVGTextElement>(null),
    zt: useRef<SVGTextElement>(null),
  };

  // Three.js mutable refs shared across effects
  const engineRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    perspCam: THREE.PerspectiveCamera;
    orthoCam: THREE.OrthographicCamera;
    activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    orbit: OrbitControls;
    transform: TransformControls;
    vehicleRoot: THREE.Group;
    partGroups: {
      nose: THREE.Group;
      body: THREE.Group;
      fins: THREE.Group;
      internals: THREE.Group;
      streamlines: THREE.Group;
    };
    gridGroup: THREE.Group;
    markerPositions: {
      cg: THREE.Vector3;
      cp: THREE.Vector3;
      noseStart: THREE.Vector3;
      tailEnd: THREE.Vector3;
      finTip: THREE.Vector3;
    };
    camAnim: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    };
    worldScale: number;
    requestTick: () => void;
  } | null>(null);

  // Sync latest interactive flags into refs for the animation loop
  const stateRef = useRef({
    renderMode,
    xrayOpacity,
    activePart,
    hoveredPart,
    showMeasurements,
    showGrid,
    showStreamlines,
    cameraMode,
    transformMode,
  });
  stateRef.current = {
    renderMode,
    xrayOpacity,
    activePart,
    hoveredPart,
    showMeasurements,
    showGrid,
    showStreamlines,
    cameraMode,
    transformMode,
  };

  // --------------------------------------------------------------------------
  // 1. INITIALIZE WEBGL SCENE, RENDERER, STUDIO ENVIRONMENT & CONTROLS
  // --------------------------------------------------------------------------
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError("WebGL context unavailable in this browser environment.");
      return;
    }

    // Detect software GL (SwiftShader / llvmpipe) to keep HUD smooth
    let softwareRenderer = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        const rendererStr = String(
          gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ""
        );
        softwareRenderer =
          /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
            rendererStr
          );
      }
    } catch {
      softwareRenderer = false;
    }
    setIsSoftwareGl(softwareRenderer);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    renderer.setPixelRatio(
      softwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !softwareRenderer;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.outline = "none";

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio environment reflections (RoomEnvironment PMREM)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.85;

    // 3-Point Aerospace Studio Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x090d16, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.3);
    keyLight.position.set(4.5, 6.2, 5.4);
    if (!softwareRenderer) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -4.2;
      keyLight.shadow.camera.right = 4.2;
      keyLight.shadow.camera.top = 4.2;
      keyLight.shadow.camera.bottom = -4.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7dd3fc, 1.05);
    fillLight.position.set(-5.0, 2.2, -3.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xd4c4ae, 0.9);
    rimLight.position.set(-2.0, -3.5, 4.0);
    scene.add(rimLight);

    // Spatial Grid + Ground Shadow Plane (anti-z-fighting via polygonOffset)
    const gridGroup = new THREE.Group();
    const majorGrid = new THREE.GridHelper(12, 12, 0x3b82f6, 0x1e293b);
    majorGrid.position.y = -1.28;
    const majorMats = Array.isArray(majorGrid.material)
      ? majorGrid.material
      : [majorGrid.material];
    majorMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.34;
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
    });
    gridGroup.add(majorGrid);

    const minorGrid = new THREE.GridHelper(12, 48, 0x1e293b, 0x0f172a);
    minorGrid.position.y = -1.285;
    const minorMats = Array.isArray(minorGrid.material)
      ? minorGrid.material
      : [minorGrid.material];
    minorMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
      m.depthWrite = false;
    });
    gridGroup.add(minorGrid);

    // Subtle reference datum ring
    const ringGeo = new THREE.RingGeometry(2.55, 2.575, 96);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const datumRing = new THREE.Mesh(ringGeo, ringMat);
    datumRing.position.y = -1.275;
    gridGroup.add(datumRing);

    const shadowPlaneGeo = new THREE.PlaneGeometry(14, 14);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.ShadowMaterial({ opacity: 0.35 });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.y = -1.27;
    shadowPlane.receiveShadow = true;
    gridGroup.add(shadowPlane);

    scene.add(gridGroup);

    // Cameras (Perspective & Orthographic)
    const aspect = width / height;
    const perspCam = new THREE.PerspectiveCamera(40, aspect, 0.05, 100);
    const initialDist = 5.6;
    perspCam.position
      .copy(CAMERA_PRESET_DIRS.iso)
      .multiplyScalar(initialDist);

    const frustumHalfH = 2.0;
    const orthoCam = new THREE.OrthographicCamera(
      -frustumHalfH * aspect,
      frustumHalfH * aspect,
      frustumHalfH,
      -frustumHalfH,
      -50,
      100
    );
    orthoCam.position.copy(perspCam.position);

    // OrbitControls
    const orbit = new OrbitControls(perspCam, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.065;
    orbit.minDistance = 1.6;
    orbit.maxDistance = 16;
    orbit.target.set(0, 0, 0);

    // TransformControls (using getHelper() per Three.js r169+ Controls API)
    const transform = new TransformControls(perspCam, renderer.domElement);
    transform.setSize(0.72);
    const transformHelper = transform.getHelper();
    transformHelper.visible = false;
    scene.add(transformHelper);

    const onTransformDragging = (e: { value: unknown }) => {
      orbit.enabled = !Boolean(e.value);
    };
    transform.addEventListener("dragging-changed", onTransformDragging);

    // Vehicle Assembly Root & Sub-groups
    const vehicleRoot = new THREE.Group();
    const noseGroup = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const finsGroup = new THREE.Group();
    const internalsGroup = new THREE.Group();
    const streamlinesGroup = new THREE.Group();

    noseGroup.userData.partId = "nose";
    bodyGroup.userData.partId = "body";
    finsGroup.userData.partId = "fins";

    vehicleRoot.add(noseGroup, bodyGroup, finsGroup, internalsGroup, streamlinesGroup);
    scene.add(vehicleRoot);

    const camAnim = {
      active: false,
      targetPos: new THREE.Vector3(),
      targetLook: new THREE.Vector3(),
    };

    const markerPositions = {
      cg: new THREE.Vector3(),
      cp: new THREE.Vector3(),
      noseStart: new THREE.Vector3(-2, 0, 0),
      tailEnd: new THREE.Vector3(2, 0, 0),
      finTip: new THREE.Vector3(1.5, 0.8, 0),
    };

    // Pre-allocated vectors for zero-GC per-frame projection
    const vProj = new THREE.Vector3();
    const vUnitX = new THREE.Vector3();
    const vUnitY = new THREE.Vector3();
    const vUnitZ = new THREE.Vector3();
    const camDirVec = new THREE.Vector3();

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    let rafId = 0;
    let lastTime = performance.now();
    let needsRender = true;

    const requestTick = () => {
      needsRender = true;
    };

    const projectWorldToScreen = (
      localPos: THREE.Vector3,
      cam: THREE.Camera,
      w: number,
      h: number
    ): ProjectedLabel => {
      vProj.copy(localPos);
      vehicleRoot.localToWorld(vProj);
      vProj.project(cam);
      const visible = vProj.z >= -1 && vProj.z <= 1;
      return {
        id: "",
        x: (vProj.x * 0.5 + 0.5) * w,
        y: (-vProj.y * 0.5 + 0.5) * h,
        visible,
      };
    };

    const updateDomOverlay = (
      el: HTMLDivElement | null,
      pt: ProjectedLabel,
      show: boolean
    ) => {
      if (!el) return;
      if (!show || !pt.visible) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        return;
      }
      el.style.opacity = "1";
      el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    };

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const eng = engineRef.current;
      if (!eng) return;

      const cam = eng.activeCam;
      const st = stateRef.current;

      // Smooth damped camera preset transition
      if (camAnim.active) {
        cam.position.x = THREE.MathUtils.damp(cam.position.x, camAnim.targetPos.x, 7.5, dt);
        cam.position.y = THREE.MathUtils.damp(cam.position.y, camAnim.targetPos.y, 7.5, dt);
        cam.position.z = THREE.MathUtils.damp(cam.position.z, camAnim.targetPos.z, 7.5, dt);
        orbit.target.x = THREE.MathUtils.damp(orbit.target.x, camAnim.targetLook.x, 7.5, dt);
        orbit.target.y = THREE.MathUtils.damp(orbit.target.y, camAnim.targetLook.y, 7.5, dt);
        orbit.target.z = THREE.MathUtils.damp(orbit.target.z, camAnim.targetLook.z, 7.5, dt);
        if (cam.position.distanceTo(camAnim.targetPos) < 0.015) {
          camAnim.active = false;
        }
        needsRender = true;
      }

      // Subtle streamline motion when visible and reduced motion is off
      if (st.showStreamlines && !prefersReducedMotion && streamlinesGroup.visible) {
        streamlinesGroup.children.forEach((child, idx) => {
          const offset = Math.sin(now * 0.002 + idx * 1.1) * 0.015;
          child.position.y = offset;
        });
        needsRender = true;
      }

      const orbitChanged = orbit.update();
      if (orbitChanged || needsRender || !softwareRenderer) {
        needsRender = false;
        renderer.render(scene, cam);

        // Update 2D projected measurement callouts & CG/CP badges
        const cw = renderer.domElement.clientWidth || width;
        const ch = renderer.domElement.clientHeight || height;

        const cgScr = projectWorldToScreen(markerPositions.cg, cam, cw, ch);
        const cpScr = projectWorldToScreen(markerPositions.cp, cam, cw, ch);
        const noseScr = projectWorldToScreen(markerPositions.noseStart, cam, cw, ch);
        const tailScr = projectWorldToScreen(markerPositions.tailEnd, cam, cw, ch);
        const finScr = projectWorldToScreen(markerPositions.finTip, cam, cw, ch);

        updateDomOverlay(cgOverlayRef.current, cgScr, st.showMeasurements);
        updateDomOverlay(cpOverlayRef.current, cpScr, st.showMeasurements);
        updateDomOverlay(noseOverlayRef.current, noseScr, st.showMeasurements);
        updateDomOverlay(finOverlayRef.current, finScr, st.showMeasurements);

        const midLen = {
          id: "len",
          x: (noseScr.x + tailScr.x) * 0.5,
          y: Math.max(noseScr.y, tailScr.y) + 46,
          visible: noseScr.visible && tailScr.visible,
        };
        updateDomOverlay(lengthOverlayRef.current, midLen, st.showMeasurements);

        if (dimLineSvgRef.current) {
          if (st.showMeasurements && noseScr.visible && tailScr.visible) {
            dimLineSvgRef.current.setAttribute("x1", String(noseScr.x));
            dimLineSvgRef.current.setAttribute("y1", String(noseScr.y + 42));
            dimLineSvgRef.current.setAttribute("x2", String(tailScr.x));
            dimLineSvgRef.current.setAttribute("y2", String(tailScr.y + 42));
            dimLineSvgRef.current.style.opacity = "0.55";
          } else {
            dimLineSvgRef.current.style.opacity = "0";
          }
        }

        // Update 3D Orientation Trihedron in corner
        const qInv = cam.quaternion.clone().invert();
        vUnitX.set(1, 0, 0).applyQuaternion(qInv);
        vUnitY.set(0, 1, 0).applyQuaternion(qInv);
        vUnitZ.set(0, 0, 1).applyQuaternion(qInv);
        const cx = 24;
        const cy = 24;
        const r = 16;
        if (trihedronRefs.x.current && trihedronRefs.xt.current) {
          const x2 = cx + vUnitX.x * r;
          const y2 = cy - vUnitX.y * r;
          trihedronRefs.x.current.setAttribute("x2", String(x2));
          trihedronRefs.x.current.setAttribute("y2", String(y2));
          trihedronRefs.xt.current.setAttribute("x", String(cx + vUnitX.x * (r + 6)));
          trihedronRefs.xt.current.setAttribute("y", String(cy - vUnitX.y * (r + 6) + 3));
        }
        if (trihedronRefs.y.current && trihedronRefs.yt.current) {
          const x2 = cx + vUnitY.x * r;
          const y2 = cy - vUnitY.y * r;
          trihedronRefs.y.current.setAttribute("x2", String(x2));
          trihedronRefs.y.current.setAttribute("y2", String(y2));
          trihedronRefs.yt.current.setAttribute("x", String(cx + vUnitY.x * (r + 6)));
          trihedronRefs.yt.current.setAttribute("y", String(cy - vUnitY.y * (r + 6) + 3));
        }
        if (trihedronRefs.z.current && trihedronRefs.zt.current) {
          const x2 = cx + vUnitZ.x * r;
          const y2 = cy - vUnitZ.y * r;
          trihedronRefs.z.current.setAttribute("x2", String(x2));
          trihedronRefs.z.current.setAttribute("y2", String(y2));
          trihedronRefs.zt.current.setAttribute("x", String(cx + vUnitZ.x * (r + 6)));
          trihedronRefs.zt.current.setAttribute("y", String(cy - vUnitZ.y * (r + 6) + 3));
        }
      }
      void camDirVec;
    };

    engineRef.current = {
      scene,
      renderer,
      perspCam,
      orthoCam,
      activeCam: perspCam,
      orbit,
      transform,
      vehicleRoot,
      partGroups: {
        nose: noseGroup,
        body: bodyGroup,
        fins: finsGroup,
        internals: internalsGroup,
        streamlines: streamlinesGroup,
      },
      gridGroup,
      markerPositions,
      camAnim,
      worldScale: 1,
      requestTick,
    };

    // Raycast selection & hover detection (only fires selection on short non-drag clicks)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const findPartFromEvent = (clientX: number, clientY: number): ViewportPartId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      const eng = engineRef.current;
      if (!eng) return null;
      raycaster.setFromCamera(pointerNdc, eng.activeCam);
      const targets = [noseGroup, bodyGroup, finsGroup];
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length === 0) return null;
      let curr: THREE.Object3D | null = hits[0].object;
      while (curr) {
        if (curr.userData?.partId) {
          return curr.userData.partId as ViewportPartId;
        }
        curr = curr.parent;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (transform.dragging) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 5) return; // User was orbiting/panning
      const hitPart = findPartFromEvent(e.clientX, e.clientY);
      if (hitPart) {
        setActivePart(hitPart);
      } else {
        setActivePart("all");
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons > 0 || transform.dragging) return;
      const hitPart = findPartFromEvent(e.clientX, e.clientY);
      setHoveredPart((prev) => (prev === hitPart ? prev : hitPart));
      renderer.domElement.style.cursor = hitPart ? "pointer" : "grab";
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    // WebGL Context Loss Recovery
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError("WebGL context lost — attempting automatic recovery.");
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestTick();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    // Responsive ResizeObserver
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(220, Math.floor(entry.contentRect.height));
        const asp = w / h;
        perspCam.aspect = asp;
        perspCam.updateProjectionMatrix();

        const halfH = (orthoCam.top - orthoCam.bottom) * 0.5;
        orthoCam.left = -halfH * asp;
        orthoCam.right = halfH * asp;
        orthoCam.updateProjectionMatrix();

        renderer.setSize(w, h, false);
        requestTick();
      }
    });
    ro.observe(container);

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      transform.removeEventListener("dragging-changed", onTransformDragging);
      transform.detach();
      transform.dispose();
      orbit.dispose();
      disposeObjectTree(scene);
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [setActivePart]);

  // --------------------------------------------------------------------------
  // 2. REBUILD PARAMETRIC AEROSPACE GEOMETRY WHEN INPUTS OR CATEGORY CHANGE
  // --------------------------------------------------------------------------
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    const { nose, body, fins, internals, streamlines } = eng.partGroups;
    [nose, body, fins, internals, streamlines].forEach((g) => {
      disposeObjectTree(g);
      g.clear();
    });

    const {
      diameter,
      length,
      noseconeLength,
      noseconeType,
      finSpan,
      finRootChord,
      finTipChord,
      numFins,
    } = aeroInputs;

    // Normalize vehicle into ~4.2 world units length for crisp framing while preserving exact aspect ratios
    const realTotalLen = Math.max(0.4, length + noseconeLength);
    const maxFeature =
      category === "plane"
        ? Math.max(realTotalLen, finSpan * 2 + diameter)
        : Math.max(realTotalLen, finSpan * 2 + diameter);
    const worldScale = 4.0 / Math.max(0.4, maxFeature);
    eng.worldScale = worldScale;

    const L_body = Math.max(0.2, length) * worldScale;
    const L_nose = Math.max(0.1, noseconeLength) * worldScale;
    const L_total = L_body + L_nose;
    const R = Math.max(0.06, (diameter * 0.5) * worldScale);
    const halfLen = L_total * 0.5;
    const xNoseTip = -halfLen;
    const xShoulder = xNoseTip + L_nose;
    const xTail = halfLen;

    // Materials generator
    const makePbrMetal = (color: number, roughness = 0.28, metalness = 0.82) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      });

    // --- A. NOSECONE (LatheGeometry rotated to align along X axis) ---
    const nosePoints: THREE.Vector2[] = [];
    const noseSegs = 28;
    for (let i = 0; i <= noseSegs; i++) {
      const t = i / noseSegs;
      const r = createNoseProfileRadius(t, R, noseconeType);
      const y = t * L_nose;
      nosePoints.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    const noseGeo = new THREE.LatheGeometry(nosePoints, 48);
    // Lathe builds along +Y; rotate -90° around Z so tip is at x=0 and base at x=L_nose
    noseGeo.rotateZ(-Math.PI / 2);

    const noseMat = makePbrMetal(0xe2e8f0, 0.24, 0.78);
    noseMat.userData.baseColor = 0xe2e8f0;
    noseMat.userData.inspectColor = 0xf43f5e; // Stagnation thermal red
    const noseMesh = new THREE.Mesh(noseGeo, noseMat);
    noseMesh.position.x = xNoseTip;
    noseMesh.castShadow = true;
    noseMesh.receiveShadow = true;
    nose.add(noseMesh);

    // Titanium tip cap ring
    const tipCapGeo = new THREE.SphereGeometry(Math.max(0.015, R * 0.12), 20, 16);
    const tipCapMat = makePbrMetal(0xd4c4ae, 0.2, 0.92);
    tipCapMat.userData.baseColor = 0xd4c4ae;
    tipCapMat.userData.inspectColor = 0xfb7185;
    const tipCapMesh = new THREE.Mesh(tipCapGeo, tipCapMat);
    tipCapMesh.position.x = xNoseTip + L_nose * 0.03;
    nose.add(tipCapMesh);

    // Plane cockpit canopy if category === "plane"
    if (category === "plane") {
      const canopyGeo = new THREE.SphereGeometry(R * 0.62, 24, 16);
      canopyGeo.scale(2.1, 0.72, 0.85);
      const canopyMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.08,
        metalness: 0.1,
        transmission: 0.55,
        transparent: true,
        opacity: 0.82,
      });
      canopyMat.userData.baseColor = 0x38bdf8;
      canopyMat.userData.inspectColor = 0xfbbf24;
      const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
      canopyMesh.position.set(xShoulder + L_body * 0.08, R * 0.72, 0);
      nose.add(canopyMesh);
    }

    // --- B. FUSELAGE / BODY TUBE + PANEL COLLARS + ENGINE NOZZLE ---
    const bodyGeo = new THREE.CylinderGeometry(R, R, L_body, 48, 1, false);
    bodyGeo.rotateZ(-Math.PI / 2);
    const bodyMat = makePbrMetal(0x1e293b, 0.34, 0.72);
    bodyMat.userData.baseColor = 0x1e293b;
    bodyMat.userData.inspectColor = 0x38bdf8; // Laminar airflow cool blue
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.x = xShoulder + L_body * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    body.add(bodyMesh);

    // Structural titanium fairing rings along fuselage
    const ringCount = 3;
    for (let i = 0; i < ringCount; i++) {
      const rx = xShoulder + L_body * ((i + 0.15) / ringCount);
      const collarGeo = new THREE.TorusGeometry(R * 1.015, Math.max(0.006, R * 0.04), 12, 48);
      collarGeo.rotateY(Math.PI / 2);
      const collarMat = makePbrMetal(0x94a3b8, 0.2, 0.9);
      collarMat.userData.baseColor = 0x94a3b8;
      collarMat.userData.inspectColor = 0x7dd3fc;
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.x = rx;
      body.add(collar);
    }

    // Converging-diverging engine bell nozzle at tail
    const nozzleLen = Math.max(0.12, R * 1.4);
    const nozzlePts = [
      new THREE.Vector2(R * 0.62, 0),
      new THREE.Vector2(R * 0.38, nozzleLen * 0.35),
      new THREE.Vector2(R * 0.76, nozzleLen),
      new THREE.Vector2(R * 0.71, nozzleLen),
      new THREE.Vector2(R * 0.34, nozzleLen * 0.35),
    ];
    const nozzleGeo = new THREE.LatheGeometry(nozzlePts, 36);
    nozzleGeo.rotateZ(-Math.PI / 2);
    const nozzleMat = makePbrMetal(0x475569, 0.25, 0.94);
    nozzleMat.userData.baseColor = 0x475569;
    nozzleMat.userData.inspectColor = 0xfbbf24; // Wake thermal amber
    const nozzleMesh = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzleMesh.position.x = xTail;
    nozzleMesh.castShadow = true;
    body.add(nozzleMesh);

    // --- C. INTERNAL PROPELLANT TANKS & DATUM AXIS (Revealed in X-Ray mode) ---
    const tankGeo = new THREE.CylinderGeometry(R * 0.68, R * 0.68, L_body * 0.78, 24);
    tankGeo.rotateZ(-Math.PI / 2);
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xd4c4ae,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    const tankMesh = new THREE.Mesh(tankGeo, tankMat);
    tankMesh.position.x = xShoulder + L_body * 0.48;
    internals.add(tankMesh);

    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(xNoseTip - 0.35, 0, 0),
      new THREE.Vector3(xTail + 0.45, 0, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
    });
    internals.add(new THREE.Line(axisGeo, axisMat));

    // --- D. FINS OR AIRCRAFT WINGS + STABILIZERS ---
    const W_finSpan = Math.max(0.08, finSpan) * worldScale;
    const W_root = Math.max(0.1, finRootChord) * worldScale;
    const W_tip = Math.max(0.04, finTipChord) * worldScale;
    const finThick = Math.max(0.014, R * 0.14);

    if (category === "rocket") {
      const finShape = new THREE.Shape();
      // Shape in XY: x along fuselage root -> trailing edge, y outward along span
      finShape.moveTo(0, 0);
      finShape.lineTo(W_root - W_tip, W_finSpan);
      finShape.lineTo(W_root, W_finSpan);
      finShape.lineTo(W_root, 0);
      finShape.closePath();

      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: finThick,
        bevelEnabled: true,
        bevelThickness: finThick * 0.25,
        bevelSize: finThick * 0.2,
        bevelSegments: 2,
      });
      finGeo.translate(0, 0, -finThick * 0.5);

      const count = Math.max(3, Math.min(8, Math.round(numFins)));
      for (let f = 0; f < count; f++) {
        const angle = (f / count) * Math.PI * 2;
        const finMat = makePbrMetal(0x334155, 0.28, 0.8);
        finMat.userData.baseColor = 0x334155;
        finMat.userData.inspectColor = 0x5eead4;
        const finMesh = new THREE.Mesh(finGeo.clone(), finMat);
        finMesh.position.set(xTail - W_root, 0, 0);
        // Offset outward from fuselage wall after rotation
        const finHolder = new THREE.Group();
        finMesh.position.set(xTail - W_root, R * 0.92, 0);
        finHolder.rotation.x = angle;
        finMesh.castShadow = true;
        finMesh.receiveShadow = true;
        finHolder.add(finMesh);
        fins.add(finHolder);
      }
      finGeo.dispose();
    } else {
      // Plane Mode: Port/Starboard Main Wings + Horizontal Stabilizers + Vertical Tail
      const wingRootX = xShoulder + L_body * wingOffsetRatio;
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(W_root * 0.68, W_finSpan);
      wingShape.lineTo(W_root * 0.68 + W_tip, W_finSpan);
      wingShape.lineTo(W_root, 0);
      wingShape.closePath();

      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: finThick * 1.1,
        bevelEnabled: true,
        bevelThickness: finThick * 0.25,
        bevelSize: finThick * 0.2,
        bevelSegments: 2,
      });
      wingGeo.rotateX(Math.PI / 2); // XY shape becomes XZ wing planform

      const wingMat = makePbrMetal(0x475569, 0.3, 0.78);
      wingMat.userData.baseColor = 0x475569;
      wingMat.userData.inspectColor = 0x5eead4;

      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(wingRootX - W_root * 0.45, 0, R * 0.65);
      rightWing.castShadow = true;
      fins.add(rightWing);

      const leftWing = new THREE.Mesh(wingGeo.clone(), wingMat.clone());
      leftWing.scale.z = -1;
      leftWing.position.set(wingRootX - W_root * 0.45, 0, -R * 0.65);
      leftWing.castShadow = true;
      fins.add(leftWing);

      // Horizontal Tail Stabilizers
      const tSpan = Math.max(0.25, tailSpan * worldScale * 0.55);
      const tShape = new THREE.Shape();
      tShape.moveTo(0, 0);
      tShape.lineTo(W_root * 0.35, tSpan);
      tShape.lineTo(W_root * 0.52, tSpan);
      tShape.lineTo(W_root * 0.55, 0);
      tShape.closePath();
      const hTailGeo = new THREE.ExtrudeGeometry(tShape, {
        depth: finThick * 0.85,
        bevelEnabled: false,
      });
      hTailGeo.rotateX(Math.PI / 2);
      const hTailR = new THREE.Mesh(hTailGeo, wingMat.clone());
      hTailR.position.set(xTail - W_root * 0.58, R * 0.1, R * 0.5);
      const hTailL = new THREE.Mesh(hTailGeo.clone(), wingMat.clone());
      hTailL.scale.z = -1;
      hTailL.position.set(xTail - W_root * 0.58, R * 0.1, -R * 0.5);
      fins.add(hTailR, hTailL);

      // Vertical Tail Fin
      const vTailShape = new THREE.Shape();
      vTailShape.moveTo(0, 0);
      vTailShape.lineTo(W_root * 0.45, tSpan * 0.92);
      vTailShape.lineTo(W_root * 0.62, tSpan * 0.92);
      vTailShape.lineTo(W_root * 0.6, 0);
      vTailShape.closePath();
      const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, {
        depth: finThick * 0.9,
        bevelEnabled: false,
      });
      vTailGeo.translate(0, 0, -finThick * 0.45);
      const vTail = new THREE.Mesh(vTailGeo, wingMat.clone());
      vTail.position.set(xTail - W_root * 0.62, R * 0.72, 0);
      fins.add(vTail);
    }

    // --- E. AERODYNAMIC 3D FLOW STREAMLINES ---
    const streamCount = 6;
    for (let s = 0; s < streamCount; s++) {
      const ang = (s / streamCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const steps = 28;
      const radialBase = R * 1.48;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = xNoseTip - 0.55 + u * (L_total + 1.1);
        let rDeflect = radialBase;
        if (x < xNoseTip) {
          rDeflect = radialBase * 0.72;
        } else if (x < xShoulder) {
          const nt = (x - xNoseTip) / L_nose;
          rDeflect = Math.max(
            radialBase * 0.72,
            createNoseProfileRadius(nt, R, noseconeType) + R * 0.58
          );
        } else if (x <= xTail) {
          rDeflect = R + R * 0.58;
        } else {
          rDeflect = R * 1.15;
        }
        pts.push(
          new THREE.Vector3(
            x,
            Math.cos(ang) * rDeflect,
            Math.sin(ang) * rDeflect
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.006, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.24,
      });
      streamlines.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    // --- F. UPDATE PROJECTED DATUM & MEASUREMENT ANCHORS ---
    const cgNorm = Math.max(0.05, Math.min(0.95, computedStats.cg / realTotalLen));
    const cpNorm = Math.max(0.05, Math.min(0.95, computedStats.cp / realTotalLen));

    eng.markerPositions.cg.set(xNoseTip + cgNorm * L_total, 0, 0);
    eng.markerPositions.cp.set(xNoseTip + cpNorm * L_total, 0, 0);
    eng.markerPositions.noseStart.set(xNoseTip, R * 1.2, 0);
    eng.markerPositions.tailEnd.set(xTail, R * 1.2, 0);
    eng.markerPositions.finTip.set(
      category === "plane"
        ? xShoulder + L_body * wingOffsetRatio
        : xTail - W_tip * 0.5,
      category === "plane" ? R * 0.6 : R + W_finSpan,
      category === "plane" ? R + W_finSpan : 0
    );

    eng.requestTick();
  }, [aeroInputs, category, wingOffsetRatio, tailSpan, computedStats.cg, computedStats.cp]);

  // --------------------------------------------------------------------------
  // 3. APPLY RENDER MODE, X-RAY OPACITY, ISOLATION HIGHLIGHTING & VISIBILITY
  // --------------------------------------------------------------------------
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    const { nose, body, fins, internals, streamlines } = eng.partGroups;
    const partEntries: Array<[ViewportPartId, THREE.Group]> = [
      ["nose", nose],
      ["body", body],
      ["fins", fins],
    ];

    partEntries.forEach(([partId, grp]) => {
      const isFocused = activePart === "all" || activePart === partId;
      const isHovered = hoveredPart === partId && activePart !== partId;

      grp.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (!mat) return;

        mat.wireframe = renderMode === "wireframe";

        if (renderMode === "inspect" && mat.userData.inspectColor) {
          mat.color.setHex(mat.userData.inspectColor);
          mat.metalness = 0.25;
          mat.roughness = 0.45;
        } else if (mat.userData.baseColor) {
          mat.color.setHex(mat.userData.baseColor);
          if (partId === "nose") {
            mat.metalness = 0.78;
            mat.roughness = 0.24;
          } else if (partId === "body") {
            mat.metalness = 0.72;
            mat.roughness = 0.34;
          } else {
            mat.metalness = 0.8;
            mat.roughness = 0.28;
          }
        }

        // Opacity for isolation + X-Ray transparency
        const baseAlpha = renderMode === "xray" ? xrayOpacity : 1.0;
        mat.opacity = isFocused ? baseAlpha : Math.min(baseAlpha, 0.16);
        mat.depthWrite = mat.opacity > 0.92;

        // Selection & hover rim glow
        if (activePart === partId && activePart !== "all") {
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = 0.24;
        } else if (isHovered) {
          mat.emissive.setHex(0x7dd3fc);
          mat.emissiveIntensity = 0.14;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
        mat.needsUpdate = true;
      });
    });

    internals.visible = renderMode === "xray" || activePart !== "all";
    streamlines.visible = showStreamlines && renderMode !== "wireframe";
    eng.gridGroup.visible = showGrid;

    eng.requestTick();
  }, [renderMode, xrayOpacity, activePart, hoveredPart, showGrid, showStreamlines]);

  // --------------------------------------------------------------------------
  // 4. CAMERA MODE SWITCH (PERSPECTIVE <-> ORTHOGRAPHIC)
  // --------------------------------------------------------------------------
  const handleToggleCameraMode = (mode: "perspective" | "orthographic") => {
    const eng = engineRef.current;
    if (!eng || mode === cameraMode) return;

    const { perspCam, orthoCam, orbit, transform } = eng;
    const target = orbit.target;

    if (mode === "orthographic") {
      const dist = perspCam.position.distanceTo(target);
      const halfH = Math.max(0.6, dist * Math.tan(THREE.MathUtils.degToRad(perspCam.fov * 0.5)));
      const aspect = perspCam.aspect || 1.5;
      orthoCam.top = halfH;
      orthoCam.bottom = -halfH;
      orthoCam.left = -halfH * aspect;
      orthoCam.right = halfH * aspect;
      orthoCam.zoom = 1;
      orthoCam.position.copy(perspCam.position);
      orthoCam.quaternion.copy(perspCam.quaternion);
      orthoCam.updateProjectionMatrix();

      eng.activeCam = orthoCam;
      orbit.object = orthoCam;
      transform.camera = orthoCam;
    } else {
      perspCam.position.copy(orthoCam.position);
      perspCam.quaternion.copy(orthoCam.quaternion);
      perspCam.updateProjectionMatrix();

      eng.activeCam = perspCam;
      orbit.object = perspCam;
      transform.camera = perspCam;
    }

    orbit.update();
    setCameraMode(mode);
    eng.requestTick();
  };

  // --------------------------------------------------------------------------
  // 5. CAMERA VIEW PRESETS
  // --------------------------------------------------------------------------
  const handlePresetView = (preset: ViewportCameraPreset) => {
    const eng = engineRef.current;
    if (!eng) return;
    setActivePreset(preset);
    const dist = eng.activeCam.position.distanceTo(eng.orbit.target) || 5.5;
    eng.camAnim.targetLook.set(0, 0, 0);
    eng.camAnim.targetPos
      .copy(CAMERA_PRESET_DIRS[preset])
      .multiplyScalar(Math.max(3.6, Math.min(8.5, dist)));
    eng.camAnim.active = true;
    eng.requestTick();
  };

  // --------------------------------------------------------------------------
  // 6. TRANSFORM GIZMO MODES (ORBIT / TRANSLATE / ROTATE / SCALE)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    const { transform, vehicleRoot, partGroups } = eng;
    const helper = transform.getHelper();

    if (transformMode === "orbit") {
      transform.detach();
      helper.visible = false;
    } else {
      const targetObj =
        activePart === "all" ? vehicleRoot : partGroups[activePart];
      transform.setMode(transformMode);
      transform.attach(targetObj);
      helper.visible = true;
    }
    eng.requestTick();
  }, [transformMode, activePart]);

  const handleResetTransform = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const { vehicleRoot, partGroups } = eng;
    [vehicleRoot, partGroups.nose, partGroups.body, partGroups.fins].forEach(
      (obj) => {
        obj.position.set(0, 0, 0);
        obj.rotation.set(0, 0, 0);
        obj.scale.set(1, 1, 1);
      }
    );
    handlePresetView("iso");
  };

  const hudSurfaceClass = isSoftwareGl
    ? "webgl-hud-surface"
    : "webgl-hud-surface-blur";

  return (
    <div className="liquid-glass-primary p-4 sm:p-5 relative select-none">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-2.5 border-b border-white/[0.07]">
        <div>
          <h3 className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider text-text-bright flex items-center gap-2">
            <Box className="w-4 h-4 text-accent-blue shrink-0" />
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] text-text-dim mt-0.5 font-sans">
              {subtitle}
            </p>
          )}
        </div>

        {/* Camera Projection Toggle + Presets */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <div className="flex bg-black/50 border border-white/10 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => handleToggleCameraMode("perspective")}
              className={`px-2.5 py-1 transition-colors cursor-pointer ${
                cameraMode === "perspective"
                  ? "bg-accent-blue/20 text-accent-blue font-bold"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Perspective 3D projection"
            >
              PERSP
            </button>
            <button
              type="button"
              onClick={() => handleToggleCameraMode("orthographic")}
              className={`px-2.5 py-1 border-l border-white/10 transition-colors cursor-pointer ${
                cameraMode === "orthographic"
                  ? "bg-accent-blue/20 text-accent-blue font-bold"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="True-scale Orthographic CAD projection"
            >
              ORTHO
            </button>
          </div>

          <div className="hidden sm:flex bg-black/50 border border-white/10 rounded-lg overflow-hidden">
            {(["iso", "side", "top", "front", "nose"] as ViewportCameraPreset[]).map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetView(preset)}
                  className={`px-2 py-1 uppercase border-l first:border-l-0 border-white/10 transition-colors cursor-pointer ${
                    activePreset === preset
                      ? "bg-white/15 text-text-bright font-bold"
                      : "text-text-dim hover:text-text-bright"
                  }`}
                >
                  {preset}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Main WebGL Spatial Canvas Container */}
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-white/[0.09] bg-[radial-gradient(ellipse_at_50%_42%,rgba(28,45,74,0.38)_0%,rgba(7,10,17,0.96)_72%,#05070C_100%)]`}
      >
        {/* Three.js Canvas Mount */}
        <div
          ref={hostRef}
          className="absolute inset-0 w-full h-full"
          aria-label="Interactive 3D aerospace engineering viewport"
        />

        {/* Error / Context Lost Fallback */}
        {webglError && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#06080D]/95 p-6 text-center">
            <Compass className="w-8 h-8 text-accent-blue mb-2" />
            <p className="text-xs font-mono text-text-bright mb-1">
              {webglError}
            </p>
            <p className="text-[11px] text-text-dim max-w-sm">
              Parametric CAD metrics remain active in the engineering solver panels.
            </p>
          </div>
        )}

        {/* Projected Dimension Line SVG Layer */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full z-10"
          aria-hidden="true"
        >
          <line
            ref={dimLineSvgRef}
            stroke="#7DD3FC"
            strokeWidth="1"
            strokeDasharray="4 3"
            opacity="0"
          />
        </svg>

        {/* Projected 3D-to-2D Engineering Callout Badges */}
        <div
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          aria-hidden="true"
        >
          {/* CG Marker */}
          <div
            ref={cgOverlayRef}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 transition-opacity duration-150"
          >
            <div className="flex flex-col items-center">
              <div className="w-3.5 h-3.5 rounded-full border border-amber-400 bg-amber-500/25 shadow-[0_0_10px_rgba(251,191,36,0.45)]" />
              <div className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/90 border border-amber-400/50 font-mono text-[9px] font-bold text-amber-300 whitespace-nowrap tabular-nums">
                CG {computedStats.cg.toFixed(2)}m
              </div>
            </div>
          </div>

          {/* CP Marker */}
          <div
            ref={cpOverlayRef}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 transition-opacity duration-150"
          >
            <div className="flex flex-col items-center -translate-y-7">
              <div className="mb-1 px-1.5 py-0.5 rounded bg-slate-950/90 border border-sky-400/50 font-mono text-[9px] font-bold text-sky-300 whitespace-nowrap tabular-nums">
                CP {computedStats.cp.toFixed(2)}m
              </div>
              <div className="w-3.5 h-3.5 rounded-full border border-sky-400 bg-sky-400/25 shadow-[0_0_10px_rgba(56,189,248,0.45)]" />
            </div>
          </div>

          {/* Nose Length Dimension Badge */}
          <div
            ref={noseOverlayRef}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 transition-opacity duration-150"
          >
            <div className="-translate-y-5 px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/15 font-mono text-[9px] text-slate-200 whitespace-nowrap tabular-nums">
              Ln {aeroInputs.noseconeLength.toFixed(2)}m
            </div>
          </div>

          {/* Fin/Wing Span Callout */}
          <div
            ref={finOverlayRef}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 transition-opacity duration-150"
          >
            <div className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-teal-400/35 font-mono text-[9px] text-teal-200 whitespace-nowrap tabular-nums">
              Span {aeroInputs.finSpan.toFixed(2)}m
            </div>
          </div>

          {/* Overall Length Callout */}
          <div
            ref={lengthOverlayRef}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 transition-opacity duration-150"
          >
            <div className="px-2 py-0.5 rounded bg-slate-950/90 border border-sky-400/30 font-mono text-[9px] font-semibold text-sky-200 whitespace-nowrap tabular-nums">
              L = {totalMeters.toFixed(2)}m · Ø {aeroInputs.diameter.toFixed(2)}m
            </div>
          </div>
        </div>

        {/* FLOATING TOP-LEFT TOOLBAR: Component Isolation & Hover Indicator */}
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5">
          <div
            className={`${hudSurfaceClass} rounded-xl p-1 flex items-center gap-0.5 font-mono text-[9px]`}
          >
            {(
              [
                { id: "all", label: "ALL" },
                { id: "nose", label: "NOSE" },
                { id: "body", label: "BODY" },
                { id: "fins", label: category === "plane" ? "WINGS" : "FINS" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActivePart(btn.id)}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  activePart === btn.id
                    ? "bg-sky-400/20 text-sky-200 border border-sky-300/35 font-bold"
                    : "text-text-dim hover:text-text-bright hover:bg-white/5 border border-transparent"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {!compact && (
            <div
              className={`${hudSurfaceClass} rounded-lg px-2.5 py-1 text-[9px] font-mono text-text-dim flex items-center gap-2 w-fit`}
            >
              <Crosshair className="w-3 h-3 text-accent-blue" />
              <span>
                {hoveredPart
                  ? `Select: ${hoveredPart.toUpperCase()}`
                  : "Drag Orbit · Right-Drag Pan · Scroll Zoom"}
              </span>
            </div>
          )}
        </div>

        {/* FLOATING TOP-RIGHT TOOLBAR: Material & Surface Inspection Modes */}
        <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5">
          <div
            className={`${hudSurfaceClass} rounded-xl p-1 flex items-center gap-0.5 font-mono text-[9px]`}
          >
            {(
              [
                { id: "pbr", label: "PBR" },
                { id: "wireframe", label: "WIRE" },
                { id: "inspect", label: "THERMAL" },
                { id: "xray", label: "X-RAY" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setRenderMode(m.id)}
                className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                  renderMode === m.id
                    ? "bg-[#D4C4AE]/20 text-[#F8FAFC] border border-[#D4C4AE]/40 font-bold"
                    : "text-text-dim hover:text-text-bright hover:bg-white/5 border border-transparent"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {renderMode === "xray" && (
            <div
              className={`${hudSurfaceClass} rounded-lg px-2.5 py-1.5 flex items-center gap-2 w-44`}
            >
              <span className="text-[9px] font-mono text-text-dim whitespace-nowrap">
                SHELL
              </span>
              <input
                type="range"
                min={0.14}
                max={0.85}
                step={0.02}
                value={xrayOpacity}
                onChange={(e) => setXrayOpacity(parseFloat(e.target.value))}
                aria-label="Model shell transparency"
              />
              <span className="text-[9px] font-mono text-accent-blue tabular-nums w-7 text-right">
                {Math.round(xrayOpacity * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* FLOATING BOTTOM-LEFT: Orientation Trihedron + Live Stability Readout */}
        <div className="absolute bottom-3 left-3 z-20 flex items-end gap-2">
          <div
            className={`${hudSurfaceClass} rounded-xl p-1.5 flex items-center justify-center`}
            title="World Axis Orientation"
          >
            <svg width="48" height="48" viewBox="0 0 48 48">
              <line
                ref={trihedronRefs.x}
                x1="24"
                y1="24"
                x2="40"
                y2="24"
                stroke="#F43F5E"
                strokeWidth="1.6"
              />
              <line
                ref={trihedronRefs.y}
                x1="24"
                y1="24"
                x2="24"
                y2="8"
                stroke="#5EEAD4"
                strokeWidth="1.6"
              />
              <line
                ref={trihedronRefs.z}
                x1="24"
                y1="24"
                x2="14"
                y2="34"
                stroke="#7DD3FC"
                strokeWidth="1.6"
              />
              <text
                ref={trihedronRefs.xt}
                x="44"
                y="26"
                fill="#F43F5E"
                fontSize="8"
                fontFamily="Roboto Mono, monospace"
                textAnchor="middle"
              >
                X
              </text>
              <text
                ref={trihedronRefs.yt}
                x="24"
                y="6"
                fill="#5EEAD4"
                fontSize="8"
                fontFamily="Roboto Mono, monospace"
                textAnchor="middle"
              >
                Y
              </text>
              <text
                ref={trihedronRefs.zt}
                x="10"
                y="40"
                fill="#7DD3FC"
                fontSize="8"
                fontFamily="Roboto Mono, monospace"
                textAnchor="middle"
              >
                Z
              </text>
            </svg>
          </div>

          <div
            className={`${hudSurfaceClass} rounded-xl px-3 py-2 font-mono text-[10px] space-y-0.5 tabular-nums`}
          >
            <div className="flex items-center gap-2">
              <span className="text-text-dim">STABILITY:</span>
              <span
                className={`font-bold ${
                  computedStats.staticMargin < 0
                    ? "text-accent-danger"
                    : computedStats.staticMargin < 1
                    ? "text-accent-warning"
                    : "text-accent-success"
                }`}
              >
                {computedStats.staticMargin.toFixed(2)} CAL ({computedStats.stabilityStatus})
              </span>
            </div>
            <div className="flex items-center gap-3 text-[9px] text-text-dim">
              <span>DRAG: {computedStats.dragForce} N</span>
              <span>PROFILE: {aeroInputs.noseconeType.toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* FLOATING BOTTOM-RIGHT TOOLBAR: Manipulation Handles & Overlays */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5">
          {/* Transform Handles */}
          <div
            className={`${hudSurfaceClass} rounded-xl p-1 flex items-center gap-0.5`}
          >
            <button
              type="button"
              onClick={() => setTransformMode("orbit")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                transformMode === "orbit"
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Orbit Camera Mode"
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTransformMode("translate")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                transformMode === "translate"
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Translate Manipulation Handle"
            >
              <Move className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTransformMode("rotate")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                transformMode === "rotate"
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Rotate Manipulation Handle"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTransformMode("scale")}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                transformMode === "scale"
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Scale Manipulation Handle"
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetTransform}
              className="p-1.5 rounded-lg text-text-dim hover:text-text-bright transition-colors cursor-pointer"
              title="Reset Pose & Camera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Toggle Measurements / Grid / Flow */}
          <div
            className={`${hudSurfaceClass} rounded-xl p-1 flex items-center gap-0.5`}
          >
            <button
              type="button"
              onClick={() => setShowMeasurements((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                showMeasurements
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Toggle Dimension & CG/CP Callouts"
            >
              <Ruler className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                showGrid
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Toggle Spatial Reference Grid"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowStreamlines((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                showStreamlines
                  ? "bg-sky-400/20 text-sky-200"
                  : "text-text-dim hover:text-text-bright"
              }`}
              title="Toggle Airflow Streamlines"
            >
              {showStreamlines ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
