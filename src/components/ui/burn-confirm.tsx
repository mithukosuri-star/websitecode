"use client";
// Burn Confirm by Louis Studios.
// 341 more hand-made React components at https://studios.lou15.com/?ref=21st-code
import * as React from "react"

/**
 * Burn Confirm: a hold to confirm screen for destructive actions. Holding the button charges it,
 * then a fire eats the page outwards from the button (WebGL) and reveals the screen behind it.
 * Both screens are real DOM. One file, React only.
 */

export interface BurnConfirmProps {
  /** Content of the confirm screen, shown above the hold button. Defaults to a small sample card (label, question, one line of detail). */
  children?: React.ReactNode
  /** Content revealed once the page has burned away. Defaults to a simple cleared card with an undo link. */
  after?: React.ReactNode
  /** Text on the hold button. */
  label?: string
  /** How long the button must be held before the burn starts, in milliseconds. */
  holdMs?: number
  /** How long the fire takes to cross the whole screen, in milliseconds. */
  burnMs?: number
  /** How long the reverse burn takes when the confirm screen comes back, in milliseconds. */
  restoreMs?: number
  /** Controlled state: true shows the revealed screen, false the confirm screen. Changing it plays the burn or the reverse burn. Leave undefined to let the component keep its own state. */
  burned?: boolean
  /** Starting state when uncontrolled. Defaults to false. */
  defaultBurned?: boolean
  /** Called with the new state when the hold completes (true) or the screen is restored (false). */
  onBurnedChange?: (burned: boolean) => void
  /** Called once when the hold completes and the burn starts. Run the destructive action here. */
  onConfirm?: () => void
  /** Called when the button is released before the hold completes. */
  onCancel?: () => void
  /** Called with the text of the field when the button on the default revealed card is pressed. */
  onAfterAction?: (value: string) => void
  /** Fire ramp from coolest to hottest, four colours: deep, flame, bright, core. Also paints the charge on the button. */
  colors?: [string, string, string, string]
  /** Colour of the cool halo that trails the fire on the dark side. */
  glow?: string
  /** Page colour of the confirm screen. */
  background?: string
  /** Page colour of the revealed screen. */
  afterBackground?: string
  /** Font stack for the default cards and the button. */
  font?: string
  /** Disables the hold button. Defaults to false. */
  disabled?: boolean
  /** Plays hold, burn and restore in a loop without input, for previews. Any touch takes over. Defaults to false. */
  demo?: boolean
  /** Class name for the root element. */
  className?: string
  /** Inline style for the root element. The root fills its parent and is never shorter than 360 px. */
  style?: React.CSSProperties
}

const UI = "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Inter\", \"Helvetica Neue\", Arial, sans-serif"
const U = (n: number) => `calc(var(--bc-u, 1px) * ${n})`

function rgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || "").trim())
  if (!m) return fallback
  let h = m[1]
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  const n = parseInt(h, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const css = (c: [number, number, number], a: number) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }"
const FRAG = `
precision highp float;
uniform vec2 u_res; uniform vec2 u_org; uniform float u_s; uniform float u_t; uniform float u_r;
uniform float u_heat; uniform float u_mode; uniform float u_fl; uniform float u_smoke; uniform float u_stars; uniform float u_seed;
uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3; uniform vec3 u_glow; uniform vec3 u_dark; uniform vec3 u_paper;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s / 0.9375; }
float speck(vec2 q, float sc, float sp, float sd, float dens, out float r2){
  vec2 g = q * sc + vec2(sin(u_t * 0.6 + sd) * 0.2, u_t * sp) + sd * 13.7;
  vec2 c = floor(g); vec2 f = fract(g) - 0.5;
  float r = hash(c + sd); r2 = hash(c * 1.7 + sd + 5.3);
  vec2 o = (vec2(hash(c + 1.3), hash(c + 7.9)) - 0.5) * 0.6;
  float sz = mix(0.045, 0.21, r2 * r2);
  float an = r * 6.2832 + u_t * (r2 - 0.5) * 2.0; vec2 v = f - o; v = mat2(cos(an), -sin(an), sin(an), cos(an)) * v;
  float chip = length(v * vec2(1.0, 1.0 + 0.7 * r)) + 0.16 * sz * sin(atan(v.y, v.x) * (2.0 + floor(r2 * 3.0)) + r * 21.0);
  float m = 1.0 - smoothstep(sz * 0.35, sz, chip);
  return m * step(r, dens);
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 q = (px - u_org) / u_s;
  vec2 qs = q * vec2(0.86, 1.0);
  float d = length(qs);
  vec2 dir = qs / max(d, 1e-4);
  float pxs = 1.0 / u_s;
  float lob = fbm(dir * 1.7 + u_seed + vec2(u_r * 0.9, -u_r * 0.5));
  float det = fbm(q * 7.0 + u_seed * 1.7 + vec2(0.0, u_t * 0.03));
  float fine = noise(q * 46.0 + 3.1 + u_t * 0.4);
  float grow = smoothstep(0.0, 0.1, u_r);
  float edge = u_r * (1.0 + 0.34 * (lob - 0.47)) + grow * (0.085 * (det - 0.47) + 0.014 * (fine - 0.5));
  float e = d - edge;
  float down = smoothstep(-0.3, 0.65, dir.y);
  vec3 hot = u_c3;
  vec3 pink = mix(u_c1, vec3(1.0, 0.72, 0.84), 0.45); // ls:keep
  vec3 col = vec3(0.0); float a = 0.0;
  if (e < 0.0) {
    float t = -e;
    float wob = fbm(q * 5.0 + vec2(u_seed, u_t * 0.35));
    float wh = (0.008 + 0.03 * wob) * mix(0.55 + 1.1 * down, 1.7 + 1.2 * down, u_mode) * grow;
    float f = t < wh ? 1.0 : exp(-(t - wh) / ((0.014 + 0.02 * lob) * (1.0 - 0.35 * u_mode)));
    vec3 rim = mix(u_dark, u_glow * 0.5, smoothstep(0.03, 0.4, f));
    rim = mix(rim, u_glow, smoothstep(0.35, 0.62, f));
    rim = mix(rim, pink, smoothstep(0.6, 0.84, f));
    rim = mix(rim, mix(hot, vec3(1.0), 0.6), smoothstep(0.84, 0.98, f)); // ls:keep
    // flames climbing from the lower rim
    float cn = fbm(vec2(q.x * 6.2 + u_seed, u_t * 0.45));
    float hF = (0.035 + 0.46 * u_r) * (0.04 + 2.5 * cn * cn);
    float lick = fbm(vec2(q.x * 7.5 + u_seed, q.y * 4.0 + u_t * 1.25));
    float lick2 = fbm(vec2(q.x * 15.0, q.y * 7.0 + u_t * 2.1));
    float fl = (1.0 - t / max(hF, 1e-3)) * 0.95 + (lick - 0.5) * 1.3 + (lick2 - 0.5) * 0.25;
    fl = clamp(fl, 0.0, 1.0) * down * u_fl;
    vec3 flame = mix(u_dark, u_c0, smoothstep(0.0, 0.16, fl));
    flame = mix(flame, u_c1, smoothstep(0.06, 0.3, fl));
    flame = mix(flame, pink, smoothstep(0.2, 0.42, fl));
    flame = mix(flame, mix(hot, vec3(1.0), 0.6), smoothstep(0.36, 0.56, fl)); // ls:keep
    col = mix(rim, flame, smoothstep(0.0, 0.16, fl) * (1.0 - smoothstep(0.9, 1.0, f) * 0.5));
    // stars and embers on the dark side
    float inner = smoothstep(0.0, 0.05, t);
    float up = 1.0 - down;
    float dens = inner * (0.035 + 0.07 * u_stars) + u_fl * exp(-t / 0.06) * (0.1 + 1.2 * up * up);
    float r2; float m;
    float lit = smoothstep(0.55, 0.9, dot(col, vec3(0.333))); // ash reads dark against the white heat
    vec3 ashc = vec3(0.3, 0.22, 0.1); // ls:keep
    m = speck(q, 30.0, 0.22, 1.0, dens * 1.3, r2); col = mix(col, mix(mix(u_c2, hot, r2), ashc, lit), m * mix(0.55 + 0.45 * sin(u_t * 3.0 + r2 * 40.0), 0.9, lit));
    m = speck(q, 52.0, 0.34, 2.0, dens, r2); col = mix(col, mix(mix(u_c2, hot, r2 * 0.8), ashc * 0.7, lit), m * 0.9);
    m = speck(q, 88.0, 0.15, 3.0, dens * 0.8, r2); col = mix(col, mix(hot, u_c2, r2 * 0.6), m * (0.5 + 0.5 * sin(u_t * 2.0 + r2 * 31.0)) * (1.0 - lit));
    a = 1.0;
  } else {
    // smoke left on the paper
    float sm = fbm(q * 2.2 + vec2(fbm(q * 3.0 + u_t * 0.08) * 1.6, -u_t * 0.12) + u_seed);
    float sa = u_smoke * smoothstep(0.3, 0.75, sm) * 0.55 * exp(-length(vec2(q.x * 2.0, (q.y - 0.16) * 1.05)) * 1.9);
    col = vec3(0.56, 0.56, 0.58) * sa; a = sa; // ls:keep
    // streaks thrown outwards while the page grows back
    float ang = atan(q.x, q.y);
    float st = fbm(vec2(ang * 4.2 + u_seed, d * 1.1 - u_t * 0.45) + 0.6 * fbm(q * 3.0 + u_t * 0.1));
    float sta = u_mode * u_fl * smoothstep(0.3, 0.85, st) * exp(-e / 0.34) * 0.42 * (0.08 + 0.92 * down * down);
    vec3 stc = mix(vec3(0.62, 0.62, 0.66), pink, smoothstep(0.55, 0.85, st) * exp(-e / 0.12)); // ls:keep
    col = col * (1.0 - sta) + stc * sta; a = a + sta * (1.0 - a);
    // plume drifting above the fire
    float pl = fbm(vec2(q.x * 3.2 + u_seed, q.y * 2.2 + u_t * 0.55));
    float pla = grow * u_fl * (1.0 - u_mode) * smoothstep(0.4, 0.75, pl) * exp(-e / 0.11) * (1.0 - down) * 0.34;
    vec3 plc = mix(pink, u_glow, 0.3 + 0.4 * noise(q * 4.0 + u_t * 0.2));
    col = col * (1.0 - pla) + plc * pla; a = a + pla * (1.0 - a);
    // scorched paper next to the edge
    float sc = grow * (0.07 + 1.7 * u_mode) * smoothstep(0.0, 0.006, e) * exp(-e / (0.05 + 0.04 * lob)) * (0.5 + 0.7 * det) * (1.0 - 0.6 * u_mode * down);
    sc = clamp(sc, 0.0, 0.96);
    vec3 scc = mix(u_c0 * 0.25 + vec3(0.1, 0.055, 0.015), mix(u_c2, vec3(0.8, 0.6, 0.38), 0.4), smoothstep(0.0, 0.1, e) * (0.5 + 0.7 * det)); // ls:keep
    col = col * (1.0 - sc) + scc * sc; a = a + sc * (1.0 - a);
    // white heat that washes the page out just ahead of the fire
    float bw = 0.016 + 0.012 * det + 0.03 * u_mode * down;
    float bl = exp(-e / bw) * grow * (1.0 - 0.8 * u_mode * (1.0 - down));
    // the first flare over the button, before the hole opens
    float dp = length(vec2(qs.x + 0.02 * sin(q.y * 26.0 - u_t * 7.0) * u_heat, qs.y * (qs.y < 0.0 ? 0.4 : 1.2)));
    float pw = 0.012 + 0.1 * u_heat * (0.75 + 0.5 * fbm(vec2(q.x * 6.0, q.y * 5.0 + u_t * 1.6)));
    float pre = u_heat * (1.0 - grow) * (1.0 - smoothstep(pw * 0.45, pw, dp));
    float tint = u_heat * (1.0 - grow) * (1.0 - smoothstep(pw * 0.8, pw * 1.35, dp)) * 0.3;
    vec3 tc = mix(u_glow, pink, 0.6 + 0.4 * sin(ang * 3.0 + u_t));
    col = col * (1.0 - tint) + mix(u_paper, tc, 0.55) * tint; a = a + tint * (1.0 - a);
    float w = clamp(max(bl, pre), 0.0, 1.0);
    col = col * (1.0 - w) + mix(u_paper, hot, 0.5) * w; a = a + w * (1.0 - a);
    // cool halo and the charred line at the paper's edge
    float halo = exp(-e / 0.011) * 0.45 * grow;
    col = col * (1.0 - halo) + mix(u_glow, pink, 0.35 * det) * halo; a = a + halo * (1.0 - a);
    float line = (1.0 - smoothstep(0.0, 1.8 * pxs, abs(e - 1.2 * pxs))) * grow * 0.9;
    vec3 lc = mix(u_glow * 0.7, u_c0 * 0.6, step(0.5, noise(q * 26.0 + u_seed)));
    col = col * (1.0 - line) + lc * line; a = a + line * (1.0 - a);
    // ash thrown up over the page
    float up = 1.0 - down;
    float dens = clamp(grow * u_fl * exp(-e / (0.03 + 0.06 * u_r)) * up * up * 2.2, 0.0, 0.85);
    float r2; float m;
    m = speck(q, 24.0, 0.3, 4.0, dens, r2); vec3 ac = mix(vec3(0.16, 0.11, 0.06), mix(u_c2, vec3(0.78, 0.66, 0.36), 0.7), r2 * r2); // ls:keep col = col * (1.0 - m) + ac * m; a = a + m * (1.0 - a);
    m = speck(q, 40.0, 0.42, 5.0, dens * 0.9, r2); ac = mix(vec3(0.12, 0.09, 0.07), mix(u_c2, vec3(0.7, 0.6, 0.34), 0.7), r2 * r2); col = col * (1.0 - m) + ac * m; a = a + m * (1.0 - a); // ls:keep
  }
  gl_FragColor = vec4(col, a);
}`

type Engine = {
  phase: "idle" | "burning" | "burned" | "restoring"
  c: number; p: number; hold: boolean; demoHold: boolean; demoT: number; since: number
  ox: number; oy: number; w: number; h: number; t0: number; last: number; raf: number; lastTouch: number; seed: number
}

/** Hold to confirm screen whose page burns away to reveal what comes after. */
export function BurnConfirm({
  children,
  after,
  label = "Hold to burn",
  holdMs = 1600,
  burnMs = 4000,
  restoreMs = 2400,
  burned,
  defaultBurned = false,
  onBurnedChange,
  onConfirm,
  onCancel,
  onAfterAction,
  colors = ["#6e0f14", "#ee4136", "#ff9a2e", "#fffaf2"],
  glow = "#5a3df2",
  background = "#ffffff",
  afterBackground = "#050507",
  font = UI,
  disabled = false,
  demo = false,
  className,
  style,
}: BurnConfirmProps) {
  const rootRef = React.useRef(null as (HTMLDivElement) | null)
  const beforeRef = React.useRef(null as (HTMLDivElement) | null)
  const afterRef = React.useRef(null as (HTMLDivElement) | null)
  const canvasRef = React.useRef(null as (HTMLCanvasElement) | null)
  const btnRef = React.useRef(null as (HTMLButtonElement) | null)
  const fillRef = React.useRef(null as (HTMLSpanElement) | null)
  const startBurned = burned !== undefined ? burned : defaultBurned
  const [stage, setStage] = React.useState((startBurned ? "after" : "before") as "before" | "moving" | "after")
  const [reduced, setReduced] = React.useState(false)
  const [noCanvas, setNoCanvas] = React.useState(false)
  const [field, setField] = React.useState("")
  const hintId = React.useId()
  const eng = React.useRef(({
    phase: startBurned ? "burned" : "idle", c: 0, p: startBurned ? 1 : 0, hold: false, demoHold: false, demoT: 0, since: 1e9,
    ox: 0, oy: 0, w: 0, h: 0, t0: 0, last: 0, raf: 0, lastTouch: -1e9, seed: 3.7,
  }) as Engine)
  const live = React.useRef({ holdMs, burnMs, restoreMs, onBurnedChange, onConfirm, onCancel, colors, glow, background, afterBackground, demo, disabled, controlled: burned !== undefined })
  React.useEffect(() => {
    live.current = { holdMs, burnMs, restoreMs, onBurnedChange, onConfirm, onCancel, colors, glow, background, afterBackground, demo, disabled, controlled: burned !== undefined }
  })
  const api = React.useRef(({ kick() {}, burn() {}, restore() {} }) as { kick: () => void; burn: () => void; restore: () => void })

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduced(mq.matches)
    on()
    mq.addEventListener?.("change", on)
    return () => mq.removeEventListener?.("change", on)
  }, [])

  React.useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current
    if (!root) return
    const E = eng.current
    let dead = false, visible = true, glLost = false
    let gl: WebGLRenderingContext | null = null
    let ctx2d: CanvasRenderingContext2D | null = null
    const uni: Record<string, WebGLUniformLocation | null> = {}
    let dpr = 1

    if (canvas && !reduced) {
      try {
        if (!(window as unknown as { __burnConfirm2d?: boolean }).__burnConfirm2d) {
          gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" })
        }
        if (gl) {
          const mk = (type: number, src: string) => { const s = gl!.createShader(type)!; gl!.shaderSource(s, src); gl!.compileShader(s); return s }
          const pr = gl.createProgram()!
          gl.attachShader(pr, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr)
          if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) gl = null
          else {
            gl.useProgram(pr)
            const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
            const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
            for (const n of ["u_res", "u_org", "u_s", "u_t", "u_r", "u_heat", "u_mode", "u_fl", "u_smoke", "u_stars", "u_seed", "u_c0", "u_c1", "u_c2", "u_c3", "u_glow", "u_dark", "u_paper"]) uni[n] = gl.getUniformLocation(pr, n)
          }
        }
      } catch { gl = null }
      if (!gl) { try { ctx2d = canvas.getContext("2d") } catch { ctx2d = null } }
      setNoCanvas(!gl && !ctx2d)
    } else setNoCanvas(true)
    const painted = !!(gl || ctx2d)
    const lost = (ev: Event) => { ev.preventDefault(); glLost = true }
    const back = () => { glLost = false; api.current.kick() }
    canvas?.addEventListener("webglcontextlost", lost)
    canvas?.addEventListener("webglcontextrestored", back)

    const measure = () => {
      const r = root.getBoundingClientRect()
      E.w = r.width; E.h = r.height
      const u = clamp(Math.min(r.width, r.height) / 600, 1, 1.6)
      root.style.setProperty("--bc-u", `${u}px`)
      const b = btnRef.current
      if (b) {
        const br = b.getBoundingClientRect()
        if (br.width) { E.ox = br.left - r.left + br.width / 2; E.oy = br.top - r.top + br.height / 2 }
      } else { E.ox = r.width / 2; E.oy = r.height * 0.56 }
      if (canvas && painted) {
        dpr = Math.min(window.devicePixelRatio || 1, 2)
        const cap = Math.sqrt(2.2e6 / Math.max(1, r.width * r.height))
        dpr = Math.max(0.75, Math.min(dpr, cap))
        const cw = Math.max(1, Math.round(r.width * dpr)), ch = Math.max(1, Math.round(r.height * dpr))
        if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
      }
    }
    measure()
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { measure(); api.current.kick() }) : null
    ro?.observe(root)

    const radius = (S: number) => {
      // far enough to clear the farthest corner, in units of the short side
      let m = 0
      for (const [cx, cy] of [[0, 0], [E.w, 0], [0, E.h], [E.w, E.h]]) m = Math.max(m, Math.hypot(((cx - E.ox) / S) * 0.86, (cy - E.oy) / S))
      const rmax = m * 1.12 + 0.05
      const p = E.p
      if (E.phase === "burning") return rmax * (0.11 * (1 - Math.pow(1 - Math.min(1, p / 0.12), 2)) + 0.6 * p + 0.29 * Math.pow(p, 8))
      if (E.phase === "restoring") return rmax * (0.65 * p + 0.35 * Math.pow(p, 10))
      return E.phase === "burned" ? rmax : 0
    }

    const paintDom = (now: number) => {
      const L = live.current
      const c0 = rgb(L.colors[0], [0.43, 0.06, 0.08]), c1 = rgb(L.colors[1], [0.93, 0.25, 0.21]), c2 = rgb(L.colors[2], [1, 0.6, 0.18])
      const gw = rgb(L.glow, [0.35, 0.24, 0.95])
      const fill = fillRef.current, btn = btnRef.current
      const after = afterRef.current, before = beforeRef.current
      const glowT = E.phase === "idle" ? clamp(1 - E.since / 950, 0, 1) : 0 // afterglow once the page is back
      if (fill && btn) {
        const c = E.phase === "idle" ? Math.max(E.c, 0) : 1
        const cut = glowT > 0 ? 0 : (1 - c) * 100
        fill.style.clipPath = `inset(0 ${cut.toFixed(2)}% 0 0)`
        fill.style.opacity = glowT > 0 ? String(Math.min(1, glowT * 1.6)) : c > 0.001 ? "1" : "0"
        const k = glowT > 0 ? 1 : c
        fill.style.background = glowT > 0
          ? `linear-gradient(90deg, ${css(c1, 1)}, ${css(c2, 1)} 60%, ${css([1, 0.84, 0.35], 1)})`
          : `linear-gradient(90deg, ${css(c0, 1)} 0%, ${css(c1, 1)} ${(k * 52).toFixed(1)}%, ${css(c2, 1)} ${(k * 93).toFixed(1)}%, ${css([1, 0.84, 0.35], 1)} ${(k * 99.5).toFixed(1)}%)`
        const hot = E.phase === "idle" ? Math.max(sstep(0.3, 1, E.c), glowT * 0.8) : 0
        btn.style.boxShadow = hot > 0.01 ? `0 0 ${(4 + 16 * hot).toFixed(1)}px ${css(c2, 0.55 * hot)}, 0 0 ${(10 + 30 * hot).toFixed(1)}px ${css(gw, 0.35 * hot)}` : "none"
        const press = E.hold || E.demoHold ? 1 : 0
        const j = reduced ? 0 : E.c * E.c * 0.9 * press
        const jx = Math.sin(now * 0.09) * j, jy = Math.cos(now * 0.13) * j
        btn.style.transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) scale(${(1 - 0.035 * press).toFixed(3)})`
      }
      if (after && before) {
        const S = Math.max(1, Math.min(E.w, E.h))
        if (reduced || !painted) {
          const o = E.phase === "burned" || E.phase === "burning" ? 1 : 0
          after.style.opacity = String(o); after.style.visibility = "visible"
          after.style.background = L.afterBackground
          after.style.webkitMaskImage = after.style.maskImage = "none"
          before.style.visibility = "visible"
        } else {
          after.style.opacity = "1"; after.style.background = "transparent"
          if (E.phase === "idle") { after.style.visibility = "hidden"; before.style.visibility = "visible" }
          else if (E.phase === "burned") { after.style.visibility = "visible"; after.style.webkitMaskImage = after.style.maskImage = "none"; before.style.visibility = "hidden" }
          else {
            const R = radius(S) * S
            const g = `radial-gradient(ellipse ${(R / 0.86 * 0.78).toFixed(1)}px ${(R * 0.76).toFixed(1)}px at ${E.ox.toFixed(1)}px ${E.oy.toFixed(1)}px, #000 84%, transparent 100%)` // ls:keep
            after.style.visibility = "visible"; before.style.visibility = "visible"
            after.style.webkitMaskImage = after.style.maskImage = g
          }
        }
      }
    }

    const draw = (now: number) => {
      if (!canvas || !painted || glLost) return
      const L = live.current
      const S = Math.max(1, Math.min(E.w, E.h))
      const R = radius(S)
      const idleHeat = E.phase === "idle" ? Math.max(sstep(0.6, 1, E.c), Math.pow(clamp(1 - E.since / 700, 0, 1), 2) * 0.55) : 1
      const smoke = E.phase === "restoring" ? sstep(0.05, 0.6, 1 - E.p) : E.phase === "idle" ? Math.pow(clamp(1 - E.since / 2600, 0, 1), 1.5) : 0
      const fl = E.phase === "burning" ? 1 - sstep(0.86, 1, E.p) : E.phase === "restoring" ? sstep(0, 0.08, 1 - E.p) : 0
      const quiet = E.phase === "idle" && idleHeat <= 0 && smoke <= 0
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        if (quiet) { E.t0 = now; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return }
        const v3 = (n: string, c: [number, number, number]) => gl!.uniform3f(uni[n], c[0], c[1], c[2])
        gl.uniform2f(uni.u_res, canvas.width, canvas.height)
        gl.uniform2f(uni.u_org, E.ox * dpr, E.oy * dpr)
        gl.uniform1f(uni.u_s, S * dpr)
        gl.uniform1f(uni.u_t, ((now - E.t0) % 600000) / 1000 + 4)
        gl.uniform1f(uni.u_r, R)
        gl.uniform1f(uni.u_heat, idleHeat)
        gl.uniform1f(uni.u_mode, E.phase === "restoring" ? 1 : 0)
        gl.uniform1f(uni.u_fl, fl)
        gl.uniform1f(uni.u_smoke, smoke)
        gl.uniform1f(uni.u_stars, E.phase === "burned" ? 0.35 : 1)
        gl.uniform1f(uni.u_seed, E.seed)
        v3("u_c0", rgb(L.colors[0], [0.43, 0.06, 0.08])); v3("u_c1", rgb(L.colors[1], [0.93, 0.25, 0.21]))
        v3("u_c2", rgb(L.colors[2], [1, 0.6, 0.18])); v3("u_c3", rgb(L.colors[3], [1, 0.96, 0.92]))
        v3("u_glow", rgb(L.glow, [0.35, 0.24, 0.95])); v3("u_dark", rgb(L.afterBackground, [0.02, 0.02, 0.03])); v3("u_paper", rgb(L.background, [1, 1, 1]))
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      } else if (ctx2d) {
        // plain canvas: a ragged hole with a hot rim, no flames
        const g = ctx2d
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.clearRect(0, 0, E.w, E.h)
        if (quiet) return
        const Rp = R * S
        const wob = (a: number) => 1 + 0.1 * Math.sin(a * 3 + E.seed) + 0.055 * Math.sin(a * 5 + 1.3 + now * 0.0005) + 0.03 * Math.sin(a * 9 + 2.1 - now * 0.0008)
        const path = (k: number) => {
          g.beginPath()
          for (let i = 0; i <= 200; i++) {
            const a = (i / 200) * Math.PI * 2, rr = Rp * wob(a) * k
            const x = E.ox + (Math.cos(a) * rr) / 0.86, y = E.oy + Math.sin(a) * rr
            if (i) g.lineTo(x, y); else g.moveTo(x, y)
          }
          g.closePath()
        }
        if (Rp < 2) {
          const hr = 10 + 60 * idleHeat
          const gr = g.createRadialGradient(E.ox, E.oy, 0, E.ox, E.oy, hr)
          gr.addColorStop(0, css(rgb(L.colors[3], [1, 0.96, 0.92]), idleHeat)); gr.addColorStop(0.6, css(rgb(L.colors[2], [1, 0.6, 0.18]), 0.35 * idleHeat)); gr.addColorStop(1, css(rgb(L.colors[2], [1, 0.6, 0.18]), 0))
          g.fillStyle = gr; g.fillRect(E.ox - hr, E.oy - hr, hr * 2, hr * 2)
          return
        }
        g.lineJoin = "round"
        const hotc = rgb(L.colors[3], [1, 0.98, 0.95]), glc = rgb(L.glow, [0.35, 0.24, 0.95])
        // white heat outside, the dark page, then a cool glow just inside the edge
        path(1); g.shadowColor = css(hotc, 1); g.shadowBlur = 34; g.fillStyle = css(hotc, 1); g.fill(); g.fill()
        g.shadowBlur = 0
        path(0.985); g.fillStyle = L.afterBackground; g.fill()
        g.save(); path(0.985); g.clip()
        path(0.985); g.shadowColor = css(glc, 1); g.shadowBlur = 30; g.strokeStyle = css(glc, 0.9); g.lineWidth = 10; g.stroke()
        g.shadowColor = css(rgb(L.colors[1], [0.93, 0.25, 0.21]), 1); g.shadowBlur = 10; g.strokeStyle = css(hotc, 1); g.lineWidth = 4; g.stroke()
        g.restore(); g.shadowBlur = 0
      }
    }

    const setPhase = (p: Engine["phase"]) => {
      E.phase = p
      setStage(p === "idle" ? "before" : p === "burned" ? "after" : "moving")
    }
    const startBurn = () => { measure(); E.c = 1; E.p = 0; E.hold = false; E.demoHold = false; E.demoT = 0; setPhase("burning") }
    const startRestore = () => { measure(); if (E.phase === "burned") E.p = 1; E.demoT = 0; setPhase("restoring") }

    const step = (dt: number) => {
      const L = live.current
      const auto = L.demo && !reduced && E.last - E.lastTouch > 3000
      if (!auto) E.demoHold = false
      let rem = dt, guard = 0
      E.since += dt
      while (rem > 0 && guard++ < 8) {
        if (E.phase === "idle") {
          if (E.hold || E.demoHold) {
            const need = (1 - E.c) * L.holdMs
            if (rem >= need) {
              rem -= need
              const byUser = E.hold
              startBurn()
              if (byUser) { L.onConfirm?.(); L.onBurnedChange?.(true) }
              continue
            }
            E.c += rem / L.holdMs; rem = 0
          } else if (auto && E.c <= 0) {
            const need = 2700 - E.demoT
            if (rem >= need) { rem -= need; E.demoT = 0; measure(); E.demoHold = true; continue }
            E.demoT += rem; rem = 0
          } else { E.c = Math.max(0, E.c - rem / 420); rem = 0 }
        } else if (E.phase === "burning") {
          const bm = reduced || !painted ? 260 : L.burnMs
          const need = (1 - E.p) * bm
          if (rem >= need) { rem -= need; E.p = 1; setPhase("burned"); continue }
          E.p += rem / bm; rem = 0
        } else if (E.phase === "burned") {
          if (auto) {
            const need = 900 - E.demoT
            if (rem >= need) { rem -= need; startRestore(); continue }
            E.demoT += rem
          }
          rem = 0
        } else {
          const rm = reduced || !painted ? 260 : L.restoreMs
          const need = E.p * rm
          if (rem >= need) { rem -= need; E.p = 0; E.c = 0; E.since = reduced || !painted ? 1e9 : rem; E.demoT = 0; setPhase("idle"); continue }
          E.p -= rem / rm; rem = 0
        }
      }
    }

    const busy = () => {
      const L = live.current
      if (E.phase === "burning" || E.phase === "restoring") return true
      if (E.phase === "burned") return painted || L.demo
      return E.hold || E.demoHold || E.c > 0 || E.since < 2700 || (L.demo && !reduced)
    }
    const frame = (now: number) => {
      E.raf = 0
      if (dead) return
      const dt = E.last ? clamp(now - E.last, 0, 100) : 0
      E.last = now
      step(dt)
      paintDom(now)
      draw(now)
      if (visible && !document.hidden && busy()) E.raf = requestAnimationFrame(frame)
      else E.last = 0
    }
    const kick = () => { if (!E.raf && !dead) E.raf = requestAnimationFrame(frame) }
    api.current = {
      kick,
      burn: () => { if (E.phase === "idle" || E.phase === "restoring") { const p = E.phase === "restoring" ? E.p : 0; startBurn(); E.p = p; kick() } },
      restore: () => { if (E.phase === "burned" || E.phase === "burning") { startRestore(); kick() } },
    }
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((en) => { visible = en[0]?.isIntersecting ?? true; if (visible) kick() }) : null
    io?.observe(root)
    const vis = () => { if (!document.hidden) kick() }
    document.addEventListener("visibilitychange", vis)
    paintDom(0); draw(0); kick()
    return () => {
      dead = true
      if (E.raf) cancelAnimationFrame(E.raf)
      E.raf = 0; E.last = 0
      ro?.disconnect(); io?.disconnect()
      document.removeEventListener("visibilitychange", vis)
      canvas?.removeEventListener("webglcontextlost", lost)
      canvas?.removeEventListener("webglcontextrestored", back)
    }
  }, [reduced])

  // controlled state plays the burn or the reverse burn
  React.useEffect(() => {
    if (burned === undefined) return
    if (burned) api.current.burn(); else api.current.restore()
  }, [burned])
  React.useEffect(() => { api.current.kick() }, [demo, colors, glow, background, afterBackground])

  React.useEffect(() => {
    const b = beforeRef.current, a = afterRef.current
    if (b) { if (stage === "before") b.removeAttribute("inert"); else b.setAttribute("inert", "") }
    if (a) { if (stage === "after") a.removeAttribute("inert"); else a.setAttribute("inert", "") }
  }, [stage])

  const touch = () => { eng.current.lastTouch = eng.current.last || performance.now(); eng.current.demoHold = false }
  const press = () => {
    if (disabled) return
    const E = eng.current
    touch()
    if (E.phase !== "idle") return
    E.hold = true
    api.current.kick()
  }
  const release = () => {
    const E = eng.current
    if (!E.hold) return
    E.hold = false
    if (E.phase === "idle" && E.c > 0.02 && E.c < 1) onCancel?.()
    api.current.kick()
  }
  const restore = () => {
    touch()
    if (burned === undefined) api.current.restore()
    onBurnedChange?.(false)
  }

  const muted = "#6f6f76"
  const defaultBefore = (
    <>
      <div style={{ fontSize: U(11), lineHeight: 1.3, color: muted, letterSpacing: "0.01em" }}>Project, Harbor Notes</div>
      <div role="heading" aria-level={2} style={{ fontSize: U(24), lineHeight: 1.2, fontWeight: 650, color: "#111113", letterSpacing: "-0.02em", marginTop: U(7) }}>Burn this project?</div>
      <div style={{ fontSize: U(12), lineHeight: 1.35, color: muted, marginTop: U(7) }}>Every page, draft and share link goes up in smoke.</div>
    </>
  )
  const defaultAfter = (
    <form
      onSubmit={(e) => { e.preventDefault(); onAfterAction?.(field) }}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", width: U(240), maxWidth: "100%", margin: 0 }}
    >
      <div role="heading" aria-level={2} style={{ fontSize: U(26), lineHeight: 1.2, fontWeight: 600, color: "#ffffff", letterSpacing: "-0.02em" }}>All clear</div>
      <div style={{ fontSize: U(12), lineHeight: 1.35, color: "#8e8e96", marginTop: U(6) }}>Nothing left but ash.</div>
      <input
        className="ls-bc-field"
        value={field}
        onChange={(e) => setField(e.target.value)}
        placeholder="Name the next one"
        aria-label="Name of the next project"
        style={{ marginTop: U(22), width: "100%", height: U(31), boxSizing: "border-box", borderRadius: U(10), border: "1px solid #232327", background: "#19191c", color: "#f2f2f4", font: "inherit", fontSize: U(12), textAlign: "center", padding: `0 ${U(12)}` }}
      />
      <button
        type="submit"
        className="ls-bc-go"
        style={{ marginTop: U(8), width: "100%", height: U(33), borderRadius: U(999), border: 0, background: "#ffffff", color: "#111113", font: "inherit", fontSize: U(11.5), fontWeight: 600, cursor: "pointer" }}
      >
        Start fresh
      </button>
      <button
        type="button"
        className="ls-bc-link"
        onClick={restore}
        style={{ marginTop: U(14), border: 0, background: "transparent", color: "#8e8e96", font: "inherit", fontSize: U(11), cursor: "pointer", padding: `${U(4)} ${U(8)}`, borderRadius: U(6) }}
      >
        Undo and restore
      </button>
    </form>
  )

  const layer: React.CSSProperties = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: U(20), boxSizing: "border-box" }
  return (
    <div
      ref={rootRef}
      className={className}
      onPointerDown={touch}
      onKeyDown={touch}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 360, overflow: "hidden", background, fontFamily: font, WebkitFontSmoothing: "antialiased", isolation: "isolate", ...style }}
    >
      <style>{`
        .ls-bc-hold { -webkit-tap-highlight-color: transparent; touch-action: none; user-select: none; -webkit-user-select: none; transition: transform 160ms cubic-bezier(.3,1.6,.5,1), background-color 200ms; }
        .ls-bc-hold:hover:not(:disabled) { background-color: #2a2a2e !important; }
        .ls-bc-hold:focus-visible { outline: 2px solid #111113; outline-offset: 3px; }
        .ls-bc-hold:disabled { opacity: 0.45; cursor: not-allowed; }
        .ls-bc-field::placeholder { color: #84848c; }
        .ls-bc-field:focus-visible { outline: 2px solid #ffffff; outline-offset: 2px; }
        .ls-bc-go { transition: transform 160ms cubic-bezier(.3,1.6,.5,1), background-color 160ms; }
        .ls-bc-go:hover { background-color: #e9e9ee !important; }
        .ls-bc-go:active { transform: scale(0.97); }
        .ls-bc-go:focus-visible, .ls-bc-link:focus-visible { outline: 2px solid #ffffff; outline-offset: 2px; }
        .ls-bc-link { transition: color 160ms; }
        .ls-bc-link:hover { color: #ffffff !important; }
        .ls-bc-fade { transition: opacity 260ms ease; }
      `}</style>
      <div ref={beforeRef} style={{ ...layer, zIndex: 1, background }}>
        {children ?? defaultBefore}
        <button
          ref={btnRef}
          type="button"
          className="ls-bc-hold"
          disabled={disabled}
          aria-describedby={hintId}
          onPointerDown={(e) => { if (e.button === 0) { try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* no capture */ } press() } }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press() } else if (e.key === " " || e.key === "Enter") e.preventDefault() }}
          onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") release() }}
          onBlur={release}
          style={{ position: "relative", marginTop: U(18), minWidth: U(126), height: U(33), padding: `0 ${U(22)}`, borderRadius: U(999), border: 0, background: "#18181b", color: "#ffffff", font: "inherit", fontSize: U(11.5), fontWeight: 600, letterSpacing: "0.005em", cursor: "pointer", overflow: "hidden", flex: "none" }}
        >
          <span style={{ position: "relative" }}>{label}</span>
          <span ref={fillRef} aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#2a0705", clipPath: "inset(0 100% 0 0)", opacity: 0, borderRadius: "inherit" }}>{label}</span>
        </button>
        <span id={hintId} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
          Press and hold for {Math.round(holdMs / 100) / 10} seconds to confirm. Release early to cancel.
        </span>
      </div>
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 2, pointerEvents: "none", display: reduced || noCanvas ? "none" : "block" }} />
      <div
        ref={afterRef}
        className={reduced || noCanvas ? "ls-bc-fade" : undefined}
        style={{ ...layer, zIndex: 3, color: "#ffffff", pointerEvents: stage === "after" ? "auto" : "none", visibility: startBurned ? "visible" : "hidden", background: reduced || noCanvas ? afterBackground : "transparent", opacity: reduced || noCanvas ? (stage === "before" ? 0 : 1) : 1 }}
      >
        {after ?? defaultAfter}
      </div>
      <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
        {stage === "after" ? "Confirmed." : ""}
      </span>
    </div>
  )
}

export default BurnConfirm
