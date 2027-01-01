import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Maximize2, Minimize2, Rotate3d, X } from "lucide-react";
import { MODELS, NECK_OF, SHIRTS, assetUrl, defaultModelFor, meshForPart, modelUnavailable, withShirt, type MeshName, type MockupModel } from "./models";
import { clothScale, knitTexture, shadeKnit } from "./knit";
import { CollarBar, type CollarPart, type CollarProps } from "./CollarBar";
import { collarCamera, collarPicking } from "./stageTools";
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

interface Props extends CollarProps {
  parts: MockupPart[];
  /** Changes whenever the artwork changes; any value works. */
  version: unknown;
  /** Draws a part's artwork edge to edge into the canvas (sized by the caller). False if it can't yet. */
  draw: (canvas: HTMLCanvasElement, partId: string) => boolean;
  layoutName: string;
  onClose: () => void;
}

const MODEL_KEY = "studio.mockup3d.model";
/** The model the user picked last (any design can be viewed on any model), else the layout's own. */
function startModel(layoutName: string, hasSleeves: boolean): MockupModel {
  try {
    const id = localStorage.getItem(MODEL_KEY);
    const m = MODELS.find((x) => x.id === id);
    if (m) return modelUnavailable(m, layoutName, hasSleeves) ? withShirt(m, defaultModelFor(layoutName).shirt) : m;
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

/** The thread of the twin rows along the hems: warm cream, as on the sewn jersey. */
const THREAD = 0xe9d9ae;
/** How deep the knit looks. */
const KNIT_DEPTH = 0.8;

/** Knitted cloth; where the vertex attribute `_inside` is 1 the print is blended toward plain white fabric. */
function dressCloth(mat: THREE.MeshPhysicalMaterial, inside: boolean, knit: THREE.Texture | null) {
  if (knit) {
    mat.normalMap = knit;
    mat.normalScale.set(KNIT_DEPTH, KNIT_DEPTH);
  }
  mat.onBeforeCompile = (shader) => {
    if (knit) shadeKnit(shader, knit);
    if (!inside) return;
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
  mat.customProgramCacheKey = () => `shuzee${inside ? "-inside" : ""}${knit ? "-knit" : ""}`;
}

/** The shared shirt body, parsed once while the preview is open: switching collars only loads the collar. */
const bodies = new Map<string, Promise<THREE.Group>>();
function loadBody(file: string): Promise<THREE.Group> {
  const known = bodies.get(file);
  if (known) return known;
  const p = new GLTFLoader().loadAsync(assetUrl(file)).then((g) => g.scene);
  p.catch(() => bodies.delete(file));
  bodies.set(file, p);
  return p;
}
async function loadShirt(model: MockupModel): Promise<THREE.Group> {
  const load = (file: string) => new GLTFLoader().loadAsync(assetUrl(file)).then((g) => g.scene);
  const [own, body, neck] = await Promise.all([load(model.file), model.body ? loadBody(model.body) : null, model.neck ? load(model.neck) : null]);
  const shirt = new THREE.Group();
  if (neck) {
    // The collar's file carries the T-shirt's cloth; this shirt brings its own.
    const mine = new Set(neck.children.map((o) => o.name));
    for (const o of [...own.children]) if (mine.has(o.name) || Object.values(NECK_OF).includes(o.name as MeshName)) own.remove(o);
    shirt.add(neck);
  }
  shirt.add(own);
  if (body) shirt.add(body.clone());
  return shirt;
}

/** Fine knitted ribs for the collars whose UVs are in metres (the ones on the shared body). */
const RIB_PITCH = 0.0016;
function ribTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 4;
  const x = canvas.getContext("2d");
  for (let i = 0; x && i < 64; i++) {
    const v = Math.round(255 * Math.sqrt(0.5 - 0.5 * Math.cos((i / 64) * Math.PI * 2)));
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.fillRect(i, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / RIB_PITCH, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

export default function Mockup3D({ parts, version, draw, layoutName, onClose, ...collar }: Props) {
  const { collarColor, frontColor, accentColor, panelArt, imageFor } = collar;
  // Opening the preview again reads the shirt from its file, so an updated body shows without restarting the app.
  useEffect(() => () => bodies.clear(), []);
  const trim = collarColor ?? frontColor;
  const second = accentColor ?? frontColor;
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorText, setErrorText] = useState("");
  const [big, setBig] = useState(false);
  const [spin, setSpin] = useState(false);
  const [view, setView] = useState<View>("front");
  const viewRef = useRef<View>("front");
  viewRef.current = view;
  const pf = usePanelFrame();
  /** The collar part being changed: its editor is open and the camera is close to the collar. */
  const [editing, setEditing] = useState<CollarPart | null>(null);
  const [editorHeight, setEditorHeight] = useState(0);
  const hasSleeves = parts.some((p) => meshForPart(p.name)?.endsWith("sleeve"));
  const [model, setModel] = useState<MockupModel>(() => startModel(layoutName, hasSleeves));
  const modelRef = useRef(model);
  modelRef.current = model;
  const pickModel = (m: MockupModel) => {
    setEditing(null);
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
    textures: Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: MeshName; painted?: boolean }>;
    collar: THREE.MeshPhysicalMaterial | null;
    accent: THREE.MeshPhysicalMaterial | null;
    root: THREE.Object3D | null;
    maxAniso: number;
    render: () => void;
    look: ReturnType<typeof collarCamera>;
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
      textures: new Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: MeshName; painted?: boolean }>(),
      collar: null as THREE.MeshPhysicalMaterial | null,
      accent: null as THREE.MeshPhysicalMaterial | null,
      root: null as THREE.Object3D | null,
      maxAniso: renderer.capabilities.getMaxAnisotropy(),
      render: () => renderer.render(scene, camera),
    };
    const look = collarCamera(state);
    sc.current = Object.assign(state, { look }); // the same object: the camera reads what the model load writes
    controls.addEventListener("change", state.render);
    const stopPicking = collarPicking(state, renderer.domElement, () => !!modelRef.current.second, setEditing);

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
      look.stop();
      stopPicking();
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
    let rib: THREE.Texture | null = null;
    const knits = new Map<string, THREE.Texture>();
    loadShirt(model).then(
      (shirt) => {
        if (disposed) return;
        const maxAniso = state.maxAniso;
        // The knit has one size on the whole shirt. A collar's neck pieces carry on their body's print, so also its knit.
        shirt.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || !/_(body|sleeve)$/.test(o.name)) return;
          const knit = knitTexture(clothScale(o.geometry), maxAniso);
          state.renderer.initTexture(knit);
          knits.set(o.name, knit);
          const neck = NECK_OF[o.name as MeshName];
          if (neck) knits.set(neck, knit);
          if (o.name === "front_body" && model.panelArt) knits.set("accent", knit); // the panel has the front's own UVs
        });
        shirt.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const name = o.name as MeshName;
          // Cotton jersey: rough, with a soft sheen at grazing angles.
          const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, sheen: 0.5, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xffffff) });
          // The inside of the shirt (the model marks it with _INSIDE) shows the print faintly, as sublimation does.
          dressCloth(mat, !!o.geometry.getAttribute("_inside"), knits.get(name) ?? null);
          o.material = mat;
          state.meshes.set(name, o);
          if (name === "accent") state.accent = mat;
          if (name === "stitches") {
            mat.color.set(THREAD);
            mat.roughness = 0.6;
            mat.sheen = 0.2;
          }
          if (name === "metal") {
            // Zip teeth and pull: brushed steel, whatever the design's colours.
            mat.color.set(0xa9adb3);
            mat.metalness = 0.85;
            mat.roughness = 0.34;
            mat.sheen = 0;
          }
          if (name !== "collar") return;
          state.collar = mat;
          if (model.body) {
            rib = ribTexture(maxAniso);
            state.renderer.initTexture(rib);
            mat.bumpMap = rib;
            mat.bumpScale = 1.2;
            mat.sheen = 0.15; // knitted rib is matt: dark collars stay dark
          }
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
        state.scene.add(shirt);
        state.root = shirt;
        const box = new THREE.Box3().setFromObject(shirt);
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        state.target.copy(sphere.center);
        state.radius = sphere.radius;
        state.controls.target.copy(sphere.center);
        state.look.forget();
        state.controls.maxDistance = sphere.radius * 5;
        placeCamera(state, VIEWS.find((x) => x.id === viewRef.current)?.azimuth ?? 0);
        setStatus("ready");
      },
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
      state.accent = null;
      rib?.dispose();
      for (const k of knits.values()) k.dispose();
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
        t.tex.needsUpdate = true;
        t.painted = true;
        // Upload before drawing: an upload in the middle of a frame breaks the edge smoothing
        // (Metal), and the shirt's inside shines through as dotted lines where pieces meet.
        state.renderer.initTexture(t.tex);
        for (const name of [t.mesh, NECK_OF[t.mesh]]) {
          const mat = name && (state.meshes.get(name)?.material as THREE.MeshPhysicalMaterial | undefined);
          if (mat && mat.map !== t.tex) {
            mat.map = t.tex;
            mat.needsUpdate = true;
          }
        }
      }
      dressPanel.current();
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
  const dressPanel = useRef<() => void>(() => {});

  /* ---------- collar colour ---------- */
  useEffect(() => {
    const state = sc.current;
    if (!state?.collar) return;
    state.collar.color.set(trim || "#ffffff");
    state.render();
  }, [trim, status]);

  /* ---------- its second colour, and the design in the panel ---------- */
  const panelTex = useRef<THREE.CanvasTexture | null>(null);
  useEffect(() => () => panelTex.current?.dispose(), []);
  const own = panelArt?.kind === "image" ? panelArt : undefined;
  const picture = own && imageFor(own.src);
  dressPanel.current = () => {
    const state = sc.current;
    const mat = state?.accent;
    if (!state || !mat || status !== "ready") return;
    const front = [...state.textures.values()].find((t) => t.mesh === "front_body" && t.painted); // unpainted, its canvas has another size: using it then turns the front black
    let map: THREE.Texture | null = null;
    if (model.panelArt && panelArt?.kind === "front") map = front?.tex ?? null;
    else if (model.panelArt && own && picture) {
      const mesh = state.meshes.get("accent");
      if (mesh) map = panelTex.current = paintPanel(panelTex.current, mesh.geometry, second || "#ffffff", picture, own.size, own.y, state.maxAniso);
      if (map) state.renderer.initTexture(map); // before drawing, like the shirt's own textures
    }
    // A texture brings its own colours; under it the cloth is white.
    mat.color.set(map ? "#ffffff" : second || "#ffffff");
    // The shirt's own sheen where it has to match the front; less for a colour of its own, so dark ones stay dark.
    mat.sheen = map ? (map === front?.tex ? 0.5 : 0.15) : accentColor ? 0.15 : 0.5;
    if (mat.map !== map) {
      mat.map = map;
      mat.needsUpdate = true;
    }
  };
  useEffect(() => {
    dressPanel.current();
    sc.current?.render();
  }, [second, accentColor, panelArt, picture, model, status]);

  /* ---------- auto-spin ---------- */
  useEffect(() => {
    const state = sc.current;
    if (!state || status !== "ready") return;
    state.controls.autoRotate = spin;
    state.controls.autoRotateSpeed = 2.4;
    state.renderer.setAnimationLoop(spin ? () => state.controls.update() : null);
    return () => state.renderer.setAnimationLoop(null);
  }, [spin, status]);

  /* ---------- a closer look at the collar while it is edited ---------- */
  useEffect(() => {
    const look = sc.current?.look;
    if (!look || status !== "ready") return;
    if (!editing) return look.back();
    if (!editorHeight) return; // not measured yet
    setSpin(false);
    // The editor hangs over the side buttons and the lower part of the stage.
    const stage = hostRef.current?.getBoundingClientRect();
    const editor = hostRef.current?.closest(".m3d-panel")?.querySelector(".m3d-editor")?.getBoundingClientRect();
    const covered = stage && editor ? Math.max(0, stage.bottom - editor.top) / stage.height : 0;
    look.near(covered, true);
  }, [editing, editorHeight, status]);

  const pickView = (v: View) => {
    sc.current?.look.forget();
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
      <div className="m3d-views m3d-shirts" role="group" aria-label="Shirt">
        {SHIRTS.map((s) => {
          const m = withShirt(model, s.id);
          const why = modelUnavailable(m, layoutName, hasSleeves);
          return (
            <button key={s.id} type="button" className={s.id === model.shirt ? "on" : ""} aria-pressed={s.id === model.shirt} disabled={!!why} title={why ?? undefined} onClick={() => s.id !== model.shirt && pickModel(m)}>
              {s.label}
            </button>
          );
        })}
      </div>
      <div className="m3d-body">
        <div className="m3d-models" role="radiogroup" aria-label="Collar">
          {MODELS.filter((m) => m.shirt === model.shirt).map((m) => {
            const why = modelUnavailable(m, layoutName, hasSleeves);
            return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={m.id === model.id}
              ref={m.id === model.id ? showPick : undefined}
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
      <CollarBar {...collar} model={model} open={editing} onOpen={setEditing} onEditorHeight={setEditorHeight} />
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

/** A canvas laid over just the panel: its colour, with the picture on it, as wide and as high as the cloth so nothing is stretched. */
function paintPanel(known: THREE.CanvasTexture | null, geometry: THREE.BufferGeometry, color: string, img: HTMLImageElement, size: number, y: number, maxAniso: number): THREE.CanvasTexture {
  const box = new THREE.Box2().makeEmpty();
  const uv = geometry.getAttribute("uv");
  for (let i = 0, p = new THREE.Vector2(); i < uv.count; i++) box.expandByPoint(p.set(uv.getX(i), uv.getY(i)));
  const span = box.getSize(new THREE.Vector2());
  const cloth = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute("position") as THREE.BufferAttribute).getSize(new THREE.Vector3());
  const tex = known ?? new THREE.CanvasTexture(document.createElement("canvas"));
  const canvas = tex.image as HTMLCanvasElement;
  const w = 1024;
  const h = Math.max(1, Math.round((w * Math.hypot(cloth.y, cloth.z)) / cloth.x));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    tex.dispose(); // a texture can't change size once it is on the graphics card
  }
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.repeat.set(1 / span.x, 1 / span.y);
  tex.offset.set(-box.min.x / span.x, -box.min.y / span.y);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const iw = w * size;
  const ih = (iw * (img.naturalHeight || 1)) / (img.naturalWidth || 1);
  ctx.drawImage(img, (w - iw) / 2, h * y - ih / 2, iw, ih);
  tex.needsUpdate = true;
  return tex;
}

/** The picked shirt is in sight when the preview opens, however far down the list it is. */
const showPick = (el: HTMLButtonElement | null) => el?.scrollIntoView({ block: "nearest" });

/** A model's picture on the picker; its name in a plain tile if the picture is missing. */
function ModelThumb({ model }: { model: MockupModel }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="m3d-model-fallback" aria-hidden="true">{model.label.slice(0, 1)}</span>;
  return <img className="neck" src={assetUrl(model.thumb)} alt="" draggable={false} onError={() => setFailed(true)} />;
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
