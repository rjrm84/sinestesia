// Render del óleo en WebGL2: las pinceladas se dibujan como tiras de triángulos con textura de
// cerdas (color + mapa de altura en dos buffers a la vez) y una pasada final arma el cuadro:
// empaste con luz rasante, barniz, trama de lino en las sombras, craquelado, viñeta y grano.
// Un solo contexto compartido para toda la app (los navegadores limitan cuántos hay vivos).

const STROKE_VS = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUV;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aP;
layout(location=4) in vec3 aQ;
uniform vec2 uRes;
out vec2 vUV; out vec4 vCol; out vec4 vP; out vec3 vQ;
void main(){
  vUV = aUV; vCol = aCol; vP = aP; vQ = aQ;
  gl_Position = vec4(aPos.x / uRes.x * 2.0 - 1.0, 1.0 - aPos.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
`;

const STROKE_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vCol; in vec4 vP; in vec3 vQ;
layout(location=0) out vec4 oPaint;
layout(location=1) out vec4 oHeight;
${NOISE}
void main(){
  float u = vUV.x, v = vUV.y;
  float seed = vP.x, freq = vP.y, dry = vP.z, h = vP.w;
  float len = vQ.x, knife = vQ.y, bristle = vQ.z;
  // cerdas: vetas a lo largo del trazo, con una segunda frecuencia más fina
  float b1 = vnoise(vec2(v * freq + seed * 7.13, u * len / 46.0 + seed));
  float b2 = vnoise(vec2(v * freq * 2.7 + seed * 3.31, u * len / 17.0 + seed * 1.7));
  float b = mix(b1, b2, 0.4);
  float edgeSoft = mix(0.42, 0.9, knife);
  float edge = 1.0 - smoothstep(1.0 - edgeSoft * 0.9, 1.0, abs(v) + (b - 0.5) * mix(0.4, 0.06, knife));
  float ends = smoothstep(0.0, mix(0.05, 0.012, knife), u) * (1.0 - smoothstep(mix(0.7, 0.95, knife), 1.0, u + (b - 0.5) * 0.2));
  // pincel seco: hacia el final las cerdas se cortan y deja ver lo de abajo
  float dm = smoothstep(dry * u * 1.15 - 0.06, dry * u * 1.15 + 0.1, b + 0.1 * (1.0 - u));
  float a = vCol.a * edge * ends * dm;
  float shade = mix(1.0, 0.84 + 0.32 * b, bristle);
  vec3 col = vCol.rgb * shade;
  float ridge = mix(0.4 + 0.6 * b, 0.55 + 0.6 * smoothstep(0.55, 0.95, abs(v)) + 0.15 * b, knife);
  float dome = sqrt(max(0.0, 1.0 - v * v));
  float hh = clamp(h * ridge * mix(pow(dome, 0.8), 1.0, knife * 0.6) * (1.0 - 0.4 * u), 0.0, 1.0);
  oPaint = vec4(col * a, a);
  oHeight = vec4(vec3(hh) * a, a);
}`;

const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUV;
void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMP_FS = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 oColor;
uniform sampler2D uPaint, uHeight;
uniform vec2 uRes, uTex, uFocus, uLight;
uniform float uImp, uWeave, uVig, uGrain, uVarnish, uCrack, uYellow, uSeed, uGlaze;
uniform vec3 uShadowTint, uLightTint, uAccent;
${NOISE}
float weave(vec2 p){
  float s = 3.1 * max(1.0, min(uRes.x, uRes.y) / 720.0);
  vec2 q = p / s; vec2 i = floor(q), f = fract(q);
  float over = mod(i.x + i.y, 2.0);
  float tx = sin(f.x * 3.14159), ty = sin(f.y * 3.14159);
  float irr = 0.5 * vnoise(vec2(i.x * 0.37, i.y * 0.04)) + 0.5 * vnoise(vec2(i.x * 0.04, i.y * 0.37));
  return mix(0.8 * tx + 0.2 * ty, 0.8 * ty + 0.2 * tx, over) * (0.7 + 0.6 * irr);
}
float cracks(vec2 p){
  vec2 q = p / 34.0; vec2 i = floor(q), f = fract(q);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y); vec2 o = vec2(hash12(i + g), hash12(i + g + 19.7));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return 1.0 - smoothstep(0.0, 0.05, d2 - d1);
}
void main(){
  vec2 uv = vUV;
  vec2 tx = 1.0 / uTex;
  vec3 c = texture(uPaint, uv).rgb;
  float h  = texture(uHeight, uv).r;
  vec2 o1 = tx * 1.5, o2 = tx * 3.0;
  float hl = 0.5 * (texture(uHeight, uv - vec2(o1.x, 0.0)).r + texture(uHeight, uv - vec2(o2.x, 0.0)).r);
  float hr = 0.5 * (texture(uHeight, uv + vec2(o1.x, 0.0)).r + texture(uHeight, uv + vec2(o2.x, 0.0)).r);
  float hd = 0.5 * (texture(uHeight, uv - vec2(0.0, o1.y)).r + texture(uHeight, uv - vec2(0.0, o2.y)).r);
  float hu = 0.5 * (texture(uHeight, uv + vec2(0.0, o1.y)).r + texture(uHeight, uv + vec2(0.0, o2.y)).r);
  vec2 p = uv * uRes;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float shadowM = (1.0 - smoothstep(0.06, 0.5, lum)) * (1.0 - clamp(h * 5.0, 0.0, 1.0));
  float wv = weave(p);
  // normal del empaste (+ la trama de la tela, solo donde la pintura es fina)
  float wx = weave(p + vec2(1.0, 0.0)) - weave(p - vec2(1.0, 0.0));
  float wy = weave(p + vec2(0.0, 1.0)) - weave(p - vec2(0.0, 1.0));
  vec3 n = normalize(vec3((hl - hr) * uImp - wx * 0.05 * shadowM, (hd - hu) * uImp - wy * 0.05 * shadowM, 1.0));
  // luz rasante: la dirección de la emoción, curvada hacia el foco
  float aspect = uRes.x / uRes.y;
  vec2 toF = (uFocus - uv) * vec2(aspect, 1.0);
  float dF = length(toF);
  vec2 L2 = normalize(mix(uLight, toF / max(dF, 1e-3), 0.5) + 1e-4);
  vec3 L = normalize(vec3(L2 * 0.9, 0.42));
  float diff = dot(n, L) / L.z;
  float reach = exp(-dF * 1.6);
  c *= clamp(mix(1.0, diff, 0.6), 0.72, 1.3);
  // barniz: brillo especular leve en las crestas (óleo fresco)
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float sp = pow(max(dot(n, Hh), 0.0), 38.0) * uVarnish * smoothstep(0.03, 0.22, h) * (0.35 + 0.65 * reach);
  c += sp * uLightTint * 0.8;
  // lino visible en las sombras
  c *= 1.0 + (wv - 0.55) * uWeave * 2.2 * (0.25 + 0.75 * shadowM);
  // craquelado leve en las luces + barniz amarillento (nostalgia)
  if (uCrack > 0.0) c *= 1.0 - cracks(p) * uCrack * 0.16 * smoothstep(0.2, 0.6, lum);
  c = mix(c, c * vec3(1.05, 0.98, 0.8), uYellow * 0.6);
  // tono partido: sombras y luces con la temperatura de la emoción
  float l2 = dot(c, vec3(0.299, 0.587, 0.114));
  c *= mix(uShadowTint, uLightTint, smoothstep(0.15, 0.75, l2));
  // veladura final (al firmar): un poco de calidez en el foco y profundidad en las sombras
  c = mix(c, c * mix(vec3(0.92), vec3(1.04, 1.01, 0.96), reach), uGlaze);
  // viñeta ovalada, más fuerte abajo que arriba
  vec2 d = vec2(uv.x, 1.0 - uv.y) - vec2(0.5, 0.45);
  d.x *= 1.05; d.y *= d.y > 0.0 ? 1.12 : 0.82;
  float vig = smoothstep(0.22, 0.82, length(d)) * uVig;
  c *= 1.0 - vig * 0.88;
  // grano fino de película (fijo: no ensucia el video)
  float g = hash12(floor(p) + uSeed) - 0.5;
  c += g * uGrain * (0.55 + 0.45 * (1.0 - lum));
  oColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export const FLOATS_PER_VERTEX = 15;

class OilGL {
  constructor() {

    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sin WebGL2');
    this.gl = gl;
    this.lost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.stroke = program(gl, STROKE_VS, STROKE_FS);
    this.comp = program(gl, QUAD_VS, COMP_FS);
    this.vbo = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const S = FLOATS_PER_VERTEX * 4;
    [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 4, 8], [4, 3, 12]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, S, off * 4);
    });
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.W = this.P = this.TW = this.TP = 0;
  }

  _tex(w, h, src) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (src) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    return t;
  }

  /** Prepara un lienzo nuevo: W×P de salida, la pintura se guarda a escala q. */
  reset(W, P, q, imprimatura, gw, gh) {
    const gl = this.gl;
    this.W = W; this.P = P;
    this.TW = Math.max(16, Math.round(W * q)); this.TP = Math.max(16, Math.round(P * q));
    this.canvas.width = W; this.canvas.height = P;
    for (const t of [this.paintTex, this.heightTex, this.smallTex]) if (t) gl.deleteTexture(t);
    for (const f of [this.fbo, this.smallFbo]) if (f) gl.deleteFramebuffer(f);
    // la imprimatura se escala al tamaño de trabajo
    let src = imprimatura;
    if (imprimatura.width !== this.TW || imprimatura.height !== this.TP) {
      src = document.createElement('canvas'); src.width = this.TW; src.height = this.TP;
      src.getContext('2d').drawImage(imprimatura, 0, 0, this.TW, this.TP);
    }
    this.paintTex = this._tex(this.TW, this.TP, src);
    this.heightTex = this._tex(this.TW, this.TP, null);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.paintTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.heightTex, 0);
    gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, this.TW, this.TP);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    // copia chica para medir qué falta pintar
    this.gw = gw; this.gh = gh;
    this.smallTex = this._tex(gw, gh, null);
    this.smallFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.smallFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.smallTex, 0);
    this.pixels = new Uint8Array(gw * gh * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cap = 0;
  }

  /** Dibuja tiras de triángulos ya armadas (FLOATS_PER_VERTEX por vértice). */
  draw(data, count) {
    if (!count) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.TW, this.TP);
    gl.useProgram(this.stroke.p);
    gl.uniform2f(this.stroke.u.uRes, this.W, this.P);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const bytes = count * FLOATS_PER_VERTEX;
    if (bytes > this.cap) { this.cap = Math.max(bytes, this.cap * 2); gl.bufferData(gl.ARRAY_BUFFER, this.cap * 4, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, bytes);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  /** Lee una versión chica del color pintado (filas de arriba hacia abajo). */
  snapshot() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.smallFbo);
    gl.blitFramebuffer(0, 0, this.TW, this.TP, 0, 0, this.gw, this.gh, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.smallFbo);
    gl.readPixels(0, 0, this.gw, this.gh, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { data: this.pixels, flipY: true };
  }

  composite(o) {
    const gl = this.gl, u = this.comp.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.P);
    gl.useProgram(this.comp.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.paintTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.uniform1i(u.uPaint, 0); gl.uniform1i(u.uHeight, 1);
    gl.uniform2f(u.uRes, this.W, this.P);
    gl.uniform2f(u.uTex, this.TW, this.TP);
    gl.uniform2f(u.uFocus, o.focus[0], 1 - o.focus[1]);
    gl.uniform2f(u.uLight, o.light[0], -o.light[1]);
    gl.uniform1f(u.uImp, o.imp); gl.uniform1f(u.uWeave, o.weave); gl.uniform1f(u.uVig, o.vig);
    gl.uniform1f(u.uGrain, o.grain); gl.uniform1f(u.uVarnish, o.varnish); gl.uniform1f(u.uCrack, o.crack);
    gl.uniform1f(u.uYellow, o.yellow); gl.uniform1f(u.uSeed, o.seed); gl.uniform1f(u.uGlaze, o.glaze);
    gl.uniform3fv(u.uShadowTint, o.shadowTint); gl.uniform3fv(u.uLightTint, o.lightTint);
    if (u.uAccent) gl.uniform3fv(u.uAccent, o.accent);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    return this.canvas;
  }
}

let shared = null;
/** Devuelve el render WebGL2 compartido, o null si el equipo no lo soporta. */
export function getOilGL() {
  if (shared && !shared.lost) return shared;
  try { shared = new OilGL(); } catch { shared = null; }
  return shared;
}
