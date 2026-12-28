import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Maximize2, Minimize2, Rotate3d, X } from "lucide-react";
import { MODELS, assetUrl, defaultModelFor, meshForPart, modelUnavailable, modelUrl, type MeshName, type MockupModel } from "./models";
import { usePanelFrame, type Edge } from "./usePanelFrame";

const EDGES: Edge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/**
 * The Studio's live 3D preview: the design on a real T-shirt, repainted as the user edits.
 *
 * Each layout part is drawn by the Studio (`draw`) into a canvas that becomes that mesh's texture. Repaints are
 * throttled, and the scene renders only when something changed (a repaint, a turn, a zoom) or while it spins.
 */
export interface MockupPart {
  id: string;
  name: string;
}

interface Props {
  parts: MockupPart[];
  /** Changes whenever the artwork changes; any value works. */
  version: unknown;
  /** Draws a part's artwork edge to edge into the canvas (sized by the caller). False if it can't yet. */
  draw: (canvas: HTMLCanvasElement, partId: string) => boolean;
  /** Colour for the collar rib (no layout part paints it). */
  trim: string;
  layoutName: string;
  onClose: () => void;
}

const MODEL_KEY = "studio.mockup3d.model";
/** The model the user picked last (any design can be viewed on any model), else the layout's own. */
function startModel(layoutName: string, hasSleeves: boolean): MockupModel {
  try {
    const id = localStorage.getItem(MODEL_KEY);
    const m = MODELS.find((x) => x.id === id);
    if (m && !modelUnavailable(m, layoutName, hasSleeves)) return m;
  } catch {
    // Storage unavailable: fall back to the layout's model.
  }
  return defaultModelFor(layoutName);
}

type View = "front" | "back" | "left" | "right";
const VIEWS: { id: View; label: string; azimuth: number }[] = [
  { id: "front", label: "Front", azimuth: 0 },
  { id: "back", label: "Back", azimuth: Math.PI },
  { id: "left", label: "Left", azimuth: Math.PI / 2 },
  { id: "right", label: "Right", azimuth: -Math.PI / 2 },
];
const REPAINT_MS = 140;
/** How strongly the print shows on the inside of the shirt (1 = same as outside). */
const INSIDE_PRINT_OPACITY = 0.35;

/** Blends the print toward plain white fabric where the vertex attribute `_inside` is 1. */
function fadeInside(mat: THREE.MeshPhysicalMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _inside;\nvarying float vInside;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInside = _inside;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vInside;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), vInside * ${(1 - INSIDE_PRINT_OPACITY).toFixed(3)});`,
      );
  };
  mat.customProgramCacheKey = () => "shuzee-inside";
}

export default function Mockup3D({ parts, version, draw, trim, layoutName, onClose }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorText, setErrorText] = useState("");
  const [big, setBig] = useState(false);
  const [spin, setSpin] = useState(false);
  const [view, setView] = useState<View>("front");
  const viewRef = useRef<View>("front");
  viewRef.current = view;
  const pf = usePanelFrame();
  const hasSleeves = parts.some((p) => meshForPart(p.name)?.endsWith("sleeve"));
  const [model, setModel] = useState<MockupModel>(() => startModel(layoutName, hasSleeves));
  const pickModel = (m: MockupModel) => {
    setModel(m);
    try {
      localStorage.setItem(MODEL_KEY, m.id);
    } catch {
      // Not remembered; the pick still applies now.
    }
  };

  // Everything the effects below share. Kept in a ref: the scene lives outside React.
  const sc = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    target: THREE.Vector3;
    radius: number;
    meshes: Map<MeshName, THREE.Mesh>;
    textures: Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: MeshName }>;
    collar: THREE.MeshPhysicalMaterial | null;
    root: THREE.Object3D | null;
    maxAniso: number;
    render: () => void;
  } | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  /* ---------- scene, once ---------- */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral tone mapping keeps the design's colours true (made for product colour).
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.className = "m3d-canvas";
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "3D preview of the design on a T-shirt. Drag to turn it, scroll to zoom.");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.6;
    room.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(1.2, 2.2, 2.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.7);
    fill.position.set(-1.6, 1.2, -2.4);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.rotateSpeed = 0.8;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.82;

    const state = {
      renderer,
      scene,
      camera,
      controls,
      target: new THREE.Vector3(),
      radius: 1,
      meshes: new Map<MeshName, THREE.Mesh>(),
      textures: new Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: MeshName }>(),
      collar: null as THREE.MeshPhysicalMaterial | null,
      root: null as THREE.Object3D | null,
      maxAniso: renderer.capabilities.getMaxAnisotropy(),
      render: () => renderer.render(scene, camera),
    };
    sc.current = state;
    controls.addEventListener("change", state.render);

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      state.render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    return () => {
      ro.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      for (const t of state.textures.values()) t.tex.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sc.current = null;
    };
    // The part list is fixed while the panel is open; the model loads in the effect below.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- the shirt model: loads on open and whenever the user picks another ---------- */
  useEffect(() => {
    const state = sc.current;
    if (!state) return;
    let disposed = false;
    setStatus("loading");
    setErrorText("");
    new GLTFLoader().load(
      modelUrl(model),
      (gltf) => {
        if (disposed) return;
        const maxAniso = state.maxAniso;
        gltf.scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const name = o.name as MeshName;
          // Cotton jersey: rough, with a soft sheen at grazing angles.
          const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, sheen: 0.5, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xffffff) });
          // The inside of the shirt (the model marks it with _INSIDE) shows the print faintly, as sublimation does.
          if (o.geometry.getAttribute("_inside")) fadeInside(mat);
          (o.material as THREE.Material).dispose();
          o.material = mat;
          state.meshes.set(name, o);
          if (name === "collar") state.collar = mat;
        });
        for (const p of parts) {
          const mesh = meshForPart(p.name);
          if (!mesh || !state.meshes.has(mesh)) continue;
          const canvas = document.createElement("canvas");
          const tex = new THREE.CanvasTexture(canvas);
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          state.textures.set(p.id, { canvas, tex, mesh });
        }
        state.scene.add(gltf.scene);
        state.root = gltf.scene;
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        state.target.copy(sphere.center);
        state.radius = sphere.radius;
        state.controls.target.copy(sphere.center);
        state.controls.minDistance = sphere.radius * 1.4;
        state.controls.maxDistance = sphere.radius * 5;
        placeCamera(state, VIEWS.find((x) => x.id === viewRef.current)?.azimuth ?? 0);
        setStatus("ready");
      },
      undefined,
      (err) => {
        if (disposed) return;
        setErrorText(err instanceof Error ? err.message : String(err));
        setStatus("error");
      },
    );
    return () => {
      disposed = true;
      // Drop this model and everything made for it before the next one loads.
      for (const t of state.textures.values()) t.tex.dispose();
      state.textures.clear();
      state.meshes.clear();
      state.collar = null;
      if (state.root) {
        state.scene.remove(state.root);
        state.root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
        });
        state.root = null;
      }
      state.render();
    };
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- repaint the textures when the artwork changes (throttled) ---------- */
  useEffect(() => {
    if (status !== "ready") return;
    const state = sc.current;
    if (!state) return;
    const paint = () => {
      for (const [partId, t] of state.textures) {
        if (!drawRef.current(t.canvas, partId)) continue;
        const mesh = state.meshes.get(t.mesh);
        const mat = mesh?.material as THREE.MeshPhysicalMaterial | undefined;
        t.tex.needsUpdate = true;
        if (mat && mat.map !== t.tex) {
          mat.map = t.tex;
          mat.needsUpdate = true;
        }
      }
      state.render();
    };
    const since = performance.now() - lastPaint.current;
    const wait = since > REPAINT_MS ? 0 : REPAINT_MS - since;
    const timer = window.setTimeout(() => {
      lastPaint.current = performance.now();
      paint();
    }, wait);
    return () => window.clearTimeout(timer);
  }, [version, status]);
  const lastPaint = useRef(0);

  /* ---------- collar colour ---------- */
  useEffect(() => {
    const state = sc.current;
    if (!state?.collar) return;
    state.collar.color.set(trim || "#ffffff");
    state.render();
  }, [trim, status]);

  /* ---------- auto-spin ---------- */
  useEffect(() => {
    const state = sc.current;
    if (!state || status !== "ready") return;
    state.controls.autoRotate = spin;
    state.controls.autoRotateSpeed = 2.4;
    state.renderer.setAnimationLoop(spin ? () => state.controls.update() : null);
    return () => state.renderer.setAnimationLoop(null);
  }, [spin, status]);

  const pickView = (v: View) => {
    setView(v);
    setSpin(false);
    const state = sc.current;
    if (state) placeCamera(state, VIEWS.find((x) => x.id === v)!.azimuth);
  };

  const exact = model.fits.test(layoutName);

  return (
    <section
      ref={pf.panelRef}
      className={"m3d-panel" + (big && !pf.frame ? " big" : "") + (pf.dragging ? " dragging" : "")}
      style={pf.style}
      aria-label="3D preview"
    >
      <header className="m3d-head" onPointerDown={pf.onMoveStart} onDoubleClick={(e) => !(e.target as HTMLElement).closest("button") && pf.reset()} title="Drag to move. Double-click to put it back.">
        <strong>3D preview</strong>
        <span className="m3d-head-tools">
          <button
            type="button"
            className={spin ? "m3d-icon on" : "m3d-icon"}
            aria-pressed={spin}
            aria-label={spin ? "Stop turning" : "Turn the shirt"}
            title={spin ? "Stop turning" : "Turn the shirt"}
            onClick={() => setSpin((s) => !s)}
          >
            <Rotate3d aria-hidden="true" />
          </button>
          <button type="button" className="m3d-icon" aria-label={big && !pf.frame ? "Make smaller" : "Make larger"} title={big && !pf.frame ? "Make smaller" : "Make larger"} onClick={() => { if (pf.frame) { pf.reset(); setBig(true); } else setBig((b) => !b); }}>
            {big && !pf.frame ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
          <button type="button" className="m3d-icon" aria-label="Close 3D preview" title="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </span>
      </header>
      <div className="m3d-body">
        <div className="m3d-models" role="radiogroup" aria-label="Shirt model">
          {MODELS.map((m) => {
            const why = modelUnavailable(m, layoutName, hasSleeves);
            return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={m.id === model.id}
              aria-disabled={why ? true : undefined}
              disabled={!!why}
              className={m.id === model.id ? "m3d-model on" : "m3d-model"}
              title={why ? `${m.label}: ${why.toLowerCase()}` : m.label}
              onClick={() => pickModel(m)}
            >
              <ModelThumb model={m} />
              <span>{m.label}</span>
            </button>
            );
          })}
        </div>
        <div className="m3d-stage" ref={hostRef}>
          {status === "loading" ? <p className="m3d-msg">Loading the shirt…</p> : null}
          {status === "error" ? (
            <p className="m3d-msg bad">
              The 3D shirt couldn't load. {errorText ? <small>{errorText}</small> : null}
            </p>
          ) : null}
        </div>
      </div>
      <div className="m3d-views" role="group" aria-label="Show side">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className={view === v.id && !spin ? "on" : ""} aria-pressed={view === v.id && !spin} onClick={() => pickView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {EDGES.map((edge) => (
        <span key={edge} className={`m3d-edge m3d-edge-${edge}`} onPointerDown={pf.onResizeStart(edge)} aria-hidden="true" />
      ))}
      <button
        type="button"
        className="m3d-grip"
        aria-label="Resize 3D preview. Arrow keys resize, Shift and arrow keys move."
        title="Drag to resize"
        onPointerDown={pf.onResizeStart("sw")}
        onKeyDown={pf.onGripKey}
      />
      {exact ? null : <p className="m3d-note">Shaped for {model.fittedTo}. On this layout the placement is approximate.</p>}
    </section>
  );
}

/** A model's picture on the picker; its name in a plain tile if the picture is missing. */
function ModelThumb({ model }: { model: MockupModel }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="m3d-model-fallback" aria-hidden="true">{model.label.slice(0, 1)}</span>;
  return <img src={assetUrl(model.thumb)} alt="" draggable={false} onError={() => setFailed(true)} />;
}

/** Puts the camera on a slightly raised orbit at the given azimuth (0 = facing the front). */
function placeCamera(state: { camera: THREE.PerspectiveCamera; controls: OrbitControls; target: THREE.Vector3; radius: number; render: () => void }, azimuth: number) {
  const fov = (state.camera.fov * Math.PI) / 180;
  const dist = (state.radius / Math.sin(fov / 2)) * 0.8;
  const el = 0.1;
  state.camera.position.set(
    state.target.x + Math.sin(azimuth) * Math.cos(el) * dist,
    state.target.y + Math.sin(el) * dist,
    state.target.z + Math.cos(azimuth) * Math.cos(el) * dist,
  );
  state.controls.target.copy(state.target);
  state.controls.update();
  state.render();
}
