/* Adapted from ThreeUI Community "halftone-flow" (https://threeui.com/backgrounds/halftone-flow) — MIT © 2026 Meng To.
   Changes: re-coloured to the SHUZEE accent, slower flow, DPR cap, pause when hidden,
   static frame under reduced motion, context-loss + no-WebGL fallback, full cleanup. */
import { useEffect, useRef, useState } from "react";

const VERT = `attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform float uCell;

mat2 rot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= uRes.x / uRes.y;

  vec2 f = p;
  float t = uTime * 0.18;
  for (float i = 1.0; i < 4.0; i++) {
    f *= rot(t * 0.1);
    f.x += sin(f.y * 2.0 * i + t) * 0.5;
    f.y += cos(f.x * 1.5 * i - t * 0.8) * 0.5;
  }
  float k = sin(f.x * 2.0 + f.y * 3.0) * 0.5 + 0.5;
  // fade toward the top so the copy at the bottom-left keeps contrast
  k *= mix(1.0, 0.55, uv.y);

  vec3 ink    = vec3(0.071, 0.031, 0.024);   // #120806
  vec3 accent = vec3(0.761, 0.255, 0.047);   // #C2410C
  vec3 light  = vec3(0.992, 0.729, 0.455);   // #FDBA74
  vec3 col = mix(ink, accent, smoothstep(0.25, 0.65, k));
  col = mix(col, light, smoothstep(0.78, 1.0, k));

  vec2 cell = fract(gl_FragCoord.xy / uCell) - 0.5;
  float r = k * 0.46;
  float dotMask = smoothstep(r, r - 0.12, length(cell));
  vec3 outCol = mix(ink, col, dotMask) + col * 0.06;
  gl_FragColor = vec4(outCol, 1.0);
}`;

export function HalftoneBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) {
      setFailed(true);
      return;
    }

    function compile(type: number, src: string) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, src);
      gl!.compileShader(shader);
      if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(shader);
        return null;
      }
      return shader;
    }
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      setFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFailed(true);
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, 1, 1, -1, -1, 1, -1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uCell = gl.getUniformLocation(program, "uCell");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let frame = 0;
    let running = true;
    const start = performance.now();

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      canvas!.width = Math.max(1, Math.round(rect.width * dpr));
      canvas!.height = Math.max(1, Math.round(rect.height * dpr));
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uCell, 7 * dpr);
      if (reduce.matches || !running) draw(12000);
    }

    function draw(ms: number) {
      gl!.uniform1f(uTime, ms / 1000);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    }

    function loop(now: number) {
      draw(now - start + 12000);
      frame = requestAnimationFrame(loop);
    }

    function play() {
      cancelAnimationFrame(frame);
      if (reduce.matches || document.hidden || !running) {
        draw(12000);
        return;
      }
      frame = requestAnimationFrame(loop);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    play();

    const onVisibility = () => play();
    const onLost = (event: Event) => {
      event.preventDefault();
      running = false;
      cancelAnimationFrame(frame);
      setFailed(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", onVisibility);
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return failed ? <div className="auth-art-fallback" aria-hidden="true" /> : <canvas ref={canvasRef} aria-hidden="true" />;
}
