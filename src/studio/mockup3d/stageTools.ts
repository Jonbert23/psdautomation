import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CollarPart } from "./CollarBar";
import type { MeshName } from "./models";

interface Stage {
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  target: THREE.Vector3;
  radius: number;
  meshes: Map<MeshName, THREE.Mesh>;
  render: () => void;
}

/** The camera's closer look at the collar while it is being edited, and back to where the user had it. */
export function collarCamera(s: Stage) {
  let before: { target: THREE.Vector3; dist: number } | null = null;
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);
  // Same direction (unless the back was facing us: the panel is in front), new distance and centre.
  const fly = (target: THREE.Vector3, dist: number, front: boolean, done?: () => void) => {
    stop();
    const from = s.controls.target.clone();
    const a = new THREE.Spherical().setFromVector3(s.camera.position.clone().sub(from));
    const theta = front ? 0 : a.theta;
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320;
    const t0 = performance.now();
    const step = () => {
      const t = ms ? Math.min(1, (performance.now() - t0) / ms) : 1;
      const e = 1 - (1 - t) ** 3;
      s.controls.target.lerpVectors(from, target, e);
      s.camera.position.setFromSpherical(new THREE.Spherical(a.radius + (dist - a.radius) * e, a.phi, a.theta + (theta - a.theta) * e)).add(s.controls.target);
      s.controls.update();
      s.render();
      if (t < 1) frame = requestAnimationFrame(step);
      else done?.();
    };
    step();
  };
  // A hand on the shirt wins over the flight.
  s.controls.addEventListener("start", stop);
  return {
    /** `covered`: the share of the stage's height hidden by the editor at the bottom. */
    near(covered: number, front: boolean) {
      const collar = s.meshes.get("collar");
      if (!collar) return;
      before ??= { target: s.controls.target.clone(), dist: s.camera.position.distanceTo(s.controls.target) };
      const box = new THREE.Box3().setFromObject(collar);
      const size = box.getSize(new THREE.Vector3());
      const seen = Math.max(0.3, 1 - covered);
      const half = Math.tan(THREE.MathUtils.degToRad(s.camera.fov / 2));
      const dist = Math.max((size.y * 0.62) / (half * seen), (size.x * 0.66) / (half * s.camera.aspect)) + size.z / 2;
      const target = box.getCenter(new THREE.Vector3());
      target.y -= (1 - seen) * half * dist; // the collar sits in the middle of what stays visible
      s.controls.minDistance = dist * 0.5;
      fly(target, dist, front && s.camera.position.z < s.controls.target.z);
    },
    back() {
      if (!before) return;
      const b = before;
      before = null;
      fly(b.target, b.dist, false, () => (s.controls.minDistance = s.radius * 1.4));
    },
    /** Another shirt or a chosen side: nothing to go back to. */
    forget() {
      stop();
      before = null;
      s.controls.minDistance = s.radius * 1.4;
    },
    stop,
  };
}

/** Tells which collar part is under the pointer: a pointing hand over one, `onPick` when it is clicked (not dragged). */
export function collarPicking(s: Stage, el: HTMLCanvasElement, hasSecond: () => boolean, onPick: (part: CollarPart | null) => void): () => void {
  const ray = new THREE.Raycaster();
  const at = new THREE.Vector2();
  const partAt = (e: PointerEvent): CollarPart | null => {
    const r = el.getBoundingClientRect();
    at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(at, s.camera);
    const hit = ray.intersectObjects([...s.meshes.values()], false)[0]?.object.name as MeshName | undefined;
    return hit === "accent" && hasSecond() ? "second" : hit === "collar" || hit === "metal" || hit === "buttons" || hit === "accent" ? "collar" : null;
  };
  let down: { x: number; y: number } | null = null;
  let wait = 0;
  let last: PointerEvent;
  const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e: PointerEvent) => {
    const d = down;
    down = null;
    if (d && e.button === 0 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) onPick(partAt(e));
  };
  const onMove = (e: PointerEvent) => {
    last = e;
    if (down || wait) return;
    // At rest only: testing a detailed shirt on every move would make the page heavy.
    wait = window.setTimeout(() => {
      wait = 0;
      if (!down) el.style.cursor = partAt(last) ? "pointer" : "";
    }, 60);
  };
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointermove", onMove);
  return () => {
    window.clearTimeout(wait);
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointermove", onMove);
  };
}
