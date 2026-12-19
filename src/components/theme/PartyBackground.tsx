// Party theme backdrop: a WebGL fragment shader of big, crisp, overlapping discs in
// stepped purples that drift and breathe, with the four answer shapes floating up
// through them. Flat colour, hard edges, a little grain. No blur, no glow.
import { useEffect, useRef } from 'react';

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPulse;

float hash(float n) { return fract(sin(n) * 43758.5453123); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}
// Rounded corners keep the shapes friendly.
float shape(int kind, vec2 p, float r) {
  if (kind == 0) return sdTri(p, r * 0.9) - r * 0.12;
  if (kind == 1) return sdBox(rot(0.785398) * p, vec2(r * 0.62)) - r * 0.1;
  if (kind == 2) return sdCircle(p, r * 0.78);
  return sdBox(p, vec2(r * 0.62)) - r * 0.1;
}
vec3 answerColour(int kind) {
  if (kind == 0) return vec3(0.886, 0.106, 0.235);
  if (kind == 1) return vec3(0.075, 0.408, 0.808);
  if (kind == 2) return vec3(1.0, 0.651, 0.008);
  return vec3(0.149, 0.537, 0.047);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float aspect = uRes.x / uRes.y;
  float aa = 1.5 / uRes.y;
  float t = uTime;

  // Base and four disc tones, darkest to lightest.
  vec3 col = vec3(0.157, 0.059, 0.345);
  vec3 tones[4];
  tones[0] = vec3(0.196, 0.075, 0.420);
  tones[1] = vec3(0.243, 0.090, 0.502);
  tones[2] = vec3(0.290, 0.110, 0.580);
  tones[3] = vec3(0.337, 0.137, 0.643);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 home = vec2((hash(fi * 7.1) - 0.5) * aspect * 1.1, (hash(fi * 3.7 + 1.0) - 0.5) * 0.9);
    vec2 drift = vec2(sin(t * (0.045 + fi * 0.011) + fi * 2.3), cos(t * (0.038 + fi * 0.009) + fi * 1.7)) * (0.12 + fi * 0.03);
    vec2 c = home + drift + uPointer * (0.012 + fi * 0.01);
    // Later (lighter) discs are smaller so the stack reads as layers.
    float r = (0.62 - fi * 0.1) * (1.0 + 0.025 * sin(t * 0.3 + fi)) * (1.0 + uPulse * 0.04 * (fi + 1.0));
    float d = sdCircle(p - c, r);
    col = mix(col, tones[i], 1.0 - smoothstep(-aa, aa, d));
  }

  // Answer shapes rising slowly through the scene.
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float speed = 0.012 + hash(fi * 5.3) * 0.018;
    float size = 0.018 + hash(fi * 9.1) * 0.026;
    float x = (hash(fi * 1.7) - 0.5) * aspect * 1.05 + sin(t * 0.2 + fi) * 0.02;
    float y = mod(hash(fi * 4.9) + t * speed, 1.2) - 0.6;
    vec2 q = rot(t * (hash(fi * 2.2) - 0.5) * 0.6 + fi) * (p - vec2(x, y) - uPointer * 0.03);
    int kind = int(mod(fi, 4.0));
    float d = shape(kind, q, size * (1.0 + uPulse * 0.25));
    float m = 1.0 - smoothstep(-aa, aa, d);
    col = mix(col, answerColour(kind), m * 0.55);
  }

  // Grain kills banding and makes the flat fills feel printed.
  float g = hash(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + fract(t * 7.0));
  col += (g - 0.5) * 0.035;

  // Gentle vignette so text near the edges stays readable.
  vec2 uv = gl_FragCoord.xy / uRes;
  col *= 1.0 - 0.25 * pow(length(uv - 0.5) * 1.25, 2.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error('Party shader failed to compile:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export default function PartyBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return; // CSS fallback colour shows through.

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Party shader failed to link:', gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uPointer = gl.getUniformLocation(prog, 'uPointer');
    const uPulse = gl.getUniformLocation(prog, 'uPulse');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let pulse = 0;
    let raf = 0;
    let last = performance.now();
    // Start mid-drift so the first frame is already composed.
    let time = 40;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const draw = () => {
      resize();
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uPointer, pointer.x, pointer.y);
      gl.uniform1f(uPulse, pulse);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      time += dt;
      pointer.x += (pointer.tx - pointer.x) * Math.min(dt * 3, 1);
      pointer.y += (pointer.ty - pointer.y) * Math.min(dt * 3, 1);
      pulse = Math.max(0, pulse - dt * 1.8);
      draw();
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduced.matches || document.hidden) {
        draw();
        return;
      }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onPointer = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onPulse = () => {
      pulse = 1;
    };
    const onResize = () => reduced.matches && draw();

    start();
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('boast:party-pulse', onPulse);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', start);
    reduced.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('boast:party-pulse', onPulse);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', start);
      reduced.removeEventListener('change', start);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
