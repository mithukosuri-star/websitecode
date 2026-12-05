/**
 * Dart — Paper Plane Send Button, a free piece by Code and Chill.
 * Full version: zero-dependency HTML/CSS/JS drop-in, press feedback and the frame-scrub rig: https://codeandchill.store/components/dart?utm_source=21st&utm_medium=code
 *
 * Adapted for Coders' Club forms (backwards-compatible extensions only):
 * - `onSend` may return `boolean | Promise<boolean>`; returning `false`
 *   (or rejecting) aborts the flight so validation / network errors never
 *   play a false "Sent". The fold starts only once `onSend` resolves truthy.
 * - `type`, `disabled`, `style` (e.g. `--u` size token) pass through.
 * - `onStateChange` fires on every state transition (used by modals to swap
 *   to their success panel as the button resets).
 * - Imperative `send()` via ref, so a form's Enter-key submit can run the
 *   same validate → send → fly flow as a click.
 * - Label font follows the site stack (Inter Tight / Inter) instead of Outfit.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
} from "react";

/* =========================================================================
   Dart: a Send button that folds itself into the plane it throws.

   The button does not hand off to an icon: its own face folds. The two top
   corners drop to a peak while the outline holds the button's full width and
   height, the tent waits a beat, the wings close about two creases that run
   from the nose, the dart turns into its flight attitude, draws back and is
   thrown out over the top-right corner on an arc, with two speed lines
   behind it. The seat stays empty for a sixth of a second, then the word
   "Sent" and a struck tick arrive in it, and later the button drops back in.

   Every number below was measured frame by frame off a 60fps reference.
   The face is four facets of one sheet, folded in 3D and projected; each
   facet's tone is its own normal against one light, and painter's order is
   depth order, recomputed every frame.

   One rAF, one writer: the script owns four path `d` strings, one `--l` per
   facet and a few custom properties. CSS owns every colour.
   ========================================================================= */

export type DartState = "idle" | "folding" | "sent" | "resetting";

export interface DartSendButtonProps {
  /** The button's visible text. Keep it short — the seat is a fixed 334×134 box. */
  label?: string;
  /** Accessible name. Should contain the visible label. */
  ariaLabel?: string;
  /** The word that arrives once the plane is gone, also announced. */
  sentLabel?: string;
  /** How long "Sent" holds before the button drops back, in ms. */
  holdMs?: number;
  /** Page colours around the paper. The paper itself is always ivory. */
  theme?: "dark" | "light";
  /**
   * Called on press. Run your own send code here. Return `false` (or reject)
   * to abort the flight — e.g. on validation or network failure. The paper
   * only folds once this resolves truthy/void, so an async submit can be
   * awaited first.
   */
  onSend?: () => void | boolean | Promise<boolean>;
  /** Fires on every state transition (`folding` → `sent` → `resetting` → `idle`). */
  onStateChange?: (state: DartState) => void;
  /** Native button type. Defaults to `"button"` so it never double-submits a form. */
  type?: "button" | "submit" | "reset";
  /** External disabled state (e.g. while a form submission is in flight). */
  disabled?: boolean;
  /** Extra inline style on the root — e.g. `{ "--u": "54px" }` to resize. */
  style?: CSSProperties;
  className?: string;
}

export interface DartSendButtonHandle {
  /** Run the same flow as a click: `onSend` first, then the flight on success. */
  send: () => void;
}

/* ---- the sheet ---------------------------------------------------------
   Button 334 x 134 in the reference, corner radius 20. Everything is in
   BUTTON WIDTHS, x right, y down, origin at the button's centre. */
const D = Math.PI / 180;
const A = 134 / 334; // 0.40120, the button's aspect
const RAD = 20 / 334; // 0.05988, its corner radius
const h = A / 2;

/* The wing creases splay 13.5° off the centre line (rms 0.24°). That one
   number also predicts the keel: the crease-feet separate as they fold. */
const SPLAY = 13.5 * D;
const CXo = 2 * h * Math.tan(SPLAY);

/* The corner flaps fold to 90°, edge-on, so the tent is the inscribed
   triangle exactly (area 0.5000 against 0.4914 measured). */
const A1 = 90 * D;

/* The flight attitude, fitted by rasterised IoU (0.811) against the
   reference's silhouette, not to summary numbers. */
const TH_MID = 52.95 * D; // wing fold when the crease beat ends
const TH_END = 83.1 * D; // wing fold in the air
const TY_END = 28.1 * D; // roll about the long axis
const TX_END = -40.0 * D; // pitch
const TZ_END = 104.2 * D; // turn into the flight line
const TURN_DX = -0.1658; // where the turn leaves the dart
const TURN_DY = 0.0783;
const NOSE0 = 28.46 * D; // the attitude's own nose angle

/* ---- the timeline, in ms from the press (frame counts over 60) -------- */
type Span = readonly [number, number];
const T_FOLD: Span = [0, 100]; // corners drop, then hold still to 183
const T_CREASE: Span = [183, 533]; // wings fold
const T_TURN: Span = [383, 650]; // dart turns
const T_DRAW: Span = [650, 833]; // drawn back
const T_THROW: Span = [833, 1100]; // thrown
const T_FADE: Span = [1017, 1100]; // it fades, it does not leave the frame
const T_SENT = 1283; // the empty seat ends
const T_WORD: Span = [1283, 1383]; // "Sent" arrives
const T_TICK: Span = [1383, 1533]; // the tick is struck
const T_REST = 1533; // then it holds for holdMs
const BACK_GAP = 67;
const BACK_LEN = 183; // the button drops in

/* draw: displacement from the formed dart to the loaded one */
const DRAW_X = -0.3545;
const DRAW_Y = 0.2739 * A;
/* throw: x is linear in time, y carries an upward acceleration: an arc */
const V_X = 7.918;
const V_Y = -2.954;
const ACC_Y = -7.032 * 2;
const REL_X = -0.4341;
const REL_Y = 0.2836 * A;
/* the wake: a 95ms tail, two lines 0.105 bw either side of the path */
const WAKE_LAG = 0.095;
const WAKE_SEP = 0.105;

/* ---- easing: fitted curves, clamped to [0, 1] so nothing overshoots ---- */
type Ease = (t: number) => number;
function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 8; i++) {
      const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3 - t;
      const d = 3 * (1 - u) ** 2 * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (Math.abs(d) < 1e-6) break;
      u = Math.min(1, Math.max(0, u - x / d));
    }
    const y = 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3;
    return Math.min(1, Math.max(0, y));
  };
}
const easeFold = bezier(0, 0.197, 0, 0.582); // rms .020
const easeCrease = bezier(0, 0.108, 0.369, 1.051); // rms .011
const easeTurn = bezier(1, 1.059, 0.988, 0.55); // rms .015
const easeDrawX = bezier(0.725, 0.681, 0.969, 0.997);
const easeDrawY = bezier(0.15, 0.24, 0.603, 0.838);
const easeOut = bezier(0.22, 1, 0.36, 1);
const span = ([a, b]: Span, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

/* ---- vectors ----------------------------------------------------------- */
interface V { x: number; y: number; z: number }
const vec = (x: number, y: number, z = 0): V => ({ x, y, z });
const sub = (a: V, b: V) => vec(a.x - b.x, a.y - b.y, a.z - b.z);
const add = (a: V, b: V) => vec(a.x + b.x, a.y + b.y, a.z + b.z);
const mul = (a: V, s: number) => vec(a.x * s, a.y * s, a.z * s);
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V) => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const unit = (a: V) => mul(a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));
function rotAxis(p: V, o: V, u: V, ang: number) {
  const d = sub(p, o), c = Math.cos(ang), s = Math.sin(ang);
  return add(o, add(add(mul(d, c), mul(cross(u, d), s)), mul(u, dot(u, d) * (1 - c))));
}
const rotZ = (p: V, a: number) => vec(p.x * Math.cos(a) - p.y * Math.sin(a), p.x * Math.sin(a) + p.y * Math.cos(a), p.z);
const rotX = (p: V, a: number) => vec(p.x, p.y * Math.cos(a) - p.z * Math.sin(a), p.y * Math.sin(a) + p.z * Math.cos(a));
const rotY = (p: V, a: number) => vec(p.x * Math.cos(a) + p.z * Math.sin(a), p.y, -p.x * Math.sin(a) + p.z * Math.cos(a));

/* one light, fixed in the room */
const LIGHT = unit(vec(-0.4, -0.62, -0.68));

/* ---- the fold ----------------------------------------------------------
   `ins` carries the corner radius as an inset: at rest the model is the
   button's rectangle shrunk by r and stroked back out by 2r, so the resting
   paper IS the button's rounded rectangle and the handover shows nothing. */
interface Pose {
  a1: number; th: number; ty: number; tx: number; tz: number; ins: number;
  x: number; y: number; nose: number; flap: number; fade: number;
}
interface Facet { flap: boolean; pts: V[] }

function facets({ a1, th, ty, tx, tz, ins }: Pose): Facet[] {
  const N = vec(0, -h + ins);
  const TL = vec(-0.5 + ins, -h + ins), TR = vec(0.5 - ins, -h + ins);
  const BL = vec(-0.5 + ins, h - ins), BR = vec(0.5 - ins, h - ins);
  const CL = vec(CXo, h - ins), CR = vec(-CXo, h - ins);
  const uL = unit(sub(BL, N)), uR = unit(sub(BR, N));
  const wL = unit(sub(CL, N)), wR = unit(sub(CR, N));
  /* the flaps turn away from the camera; closing wings carry them under */
  const TLf = rotAxis(TL, N, uL, -a1);
  const TRf = rotAxis(TR, N, uR, a1);
  const L = (p: V) => rotAxis(p, N, wL, -th);
  const Rt = (p: V) => rotAxis(p, N, wR, th);
  const att = (p: V) => rotZ(rotX(rotY(p, ty), tx), tz);
  const mk = (fn: (p: V) => V, pts: V[]) => pts.map((p) => att(fn(p)));
  return [
    { flap: true, pts: mk(L, [N, TLf, BL]) },
    { flap: true, pts: mk(Rt, [N, BR, TRf]) },
    { flap: false, pts: mk(L, [N, BL, CL]) },
    { flap: false, pts: mk(Rt, [N, CR, BR]) },
  ];
}

/* the state of the paper at one instant */
function sample(t: number): Pose {
  const a1 = easeFold(span(T_FOLD, t)) * A1;
  const ins = RAD * (1 - Math.min(1, a1 / (32 * D)));
  const kCrease = easeCrease(span(T_CREASE, t));
  const kTurn = easeTurn(span(T_TURN, t));
  const th = TH_MID * kCrease + (TH_END - TH_MID) * kTurn;
  let x = TURN_DX * kTurn, y = TURN_DY * kTurn, nose = NOSE0;

  if (t >= T_DRAW[0]) {
    const k = span(T_DRAW, t);
    x = TURN_DX + DRAW_X * easeDrawX(k);
    y = TURN_DY + DRAW_Y * easeDrawY(k);
    nose = NOSE0 + (20.7 * D - NOSE0) * k; // it noses down as it is drawn back
  }
  if (t >= T_THROW[0]) {
    const s = (t - T_THROW[0]) / 1000;
    x = REL_X + V_X * s;
    y = REL_Y + V_Y * s + 0.5 * ACC_Y * s * s;
    nose = Math.atan2(-(V_Y + ACC_Y * s), V_X); // it points where it is going
  }
  return {
    a1, th, ins, x, y, nose,
    ty: TY_END * kTurn, tx: TX_END * kTurn, tz: TZ_END * kTurn,
    flap: 1 - Math.min(1, th / (20 * D)), // flaps retire once edge-on
    fade: 1 - span(T_FADE, t),
  };
}

/* two speed lines riding the same arc a beat behind the dart */
function wakePath(t: number, side: 1 | -1) {
  if (t < T_THROW[0]) return "";
  const pts: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const s = (t - T_THROW[0]) / 1000 - WAKE_LAG * (i / 10);
    if (s < 0) break;
    const x = REL_X + V_X * s, y = REL_Y + V_Y * s + 0.5 * ACC_Y * s * s;
    const a = Math.atan2(-(V_Y + ACC_Y * s), V_X);
    const px = x - Math.sin(a) * WAKE_SEP * side - Math.cos(a) * 0.16;
    const py = y - Math.cos(a) * WAKE_SEP * side + Math.sin(a) * 0.16;
    pts.push(`${px.toFixed(4)} ${py.toFixed(4)}`);
  }
  return pts.length < 3 ? "" : `M${pts.join("L")}`; // a two-point wake is a dot
}

const prefersReduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const STYLES = `
.dt-root{
  /* --u is the one size token: the button's height. Width and radius are the
     reference's measured 334 x 134, r 20. */
  --u:clamp(56px,6.2vw,74px); --w:calc(var(--u) / .40120); --r:calc(var(--w) * .0599);
  --dt-paper:#f5f1e8; --dt-paper-lit:#fffdf7; --dt-paper-dim:#bdb5a3; --dt-ink:#16130e;
  --dt-ease-soft:cubic-bezier(.4,0,.2,1);
  position:relative; display:flex; flex-direction:column; align-items:center;
  font-family:"Inter Tight","Inter",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
}
.dt-dark{ --dt-text:#f4f1ea; --dt-accent:#e6c07f; --dt-wake:rgba(255,253,247,.55);
  --dt-drop:0 1px 2px rgba(0,0,0,.5),0 12px 26px -10px rgba(0,0,0,.78),0 0 44px -18px rgba(230,192,127,.5);
  --dt-drop-hi:0 1px 2px rgba(0,0,0,.5),0 16px 34px -10px rgba(0,0,0,.8),0 0 60px -14px rgba(230,192,127,.78); }
.dt-light{ --dt-text:#16130e; --dt-accent:#8a5d14; --dt-wake:rgba(74,68,55,.5);
  --dt-drop:0 0 0 1px rgba(22,19,14,.07),0 1px 2px rgba(60,45,20,.18),0 12px 26px -12px rgba(60,45,20,.38);
  --dt-drop-hi:0 0 0 1px rgba(22,19,14,.08),0 1px 2px rgba(60,45,20,.2),0 16px 34px -12px rgba(60,45,20,.46); }

/* the seat is the button's box and never changes size */
.dt-seat{ position:relative; width:var(--w); height:var(--u); }

.dt-btn{
  position:absolute; inset:0; display:grid; place-items:center; margin:0; padding:0; border:0;
  border-radius:var(--r); cursor:pointer; font:inherit; color:var(--dt-ink);
  -webkit-tap-highlight-color:transparent;
  background:linear-gradient(180deg,var(--dt-paper-lit) 0%,var(--dt-paper) 52%,#ece6d9 100%);
  box-shadow:0 1px 0 0 rgba(255,255,255,.85) inset,0 -1px 0 0 rgba(22,19,14,.07) inset,var(--dt-drop);
  transition:box-shadow .26s var(--dt-ease-soft);
}
.dt-btn:disabled{ cursor:default; }
/* hover is a lift in light, not in position */
@media (hover:hover){
  .dt-root[data-state="idle"] .dt-btn:hover{
    box-shadow:0 1px 0 0 rgba(255,255,255,.95) inset,0 -1px 0 0 rgba(22,19,14,.07) inset,var(--dt-drop-hi);
  }
}
.dt-btn:focus-visible{ outline:2px solid var(--dt-accent); outline-offset:4px; }
.dt-label{ font-weight:600; font-size:calc(var(--u) * .368); letter-spacing:-.012em; color:var(--dt-ink);
  transition:opacity .1s linear; }

/* the face hands over to the paper on the first frame of the fold */
.dt-root[data-state="folding"] .dt-btn,.dt-root[data-state="sent"] .dt-btn{ opacity:0; pointer-events:none; transition:none; }
.dt-root:not([data-state="idle"]) .dt-label{ opacity:0; }
/* the reset: the button drops back into its seat from 13px above a 134px one */
.dt-root[data-state="resetting"] .dt-btn{
  opacity:var(--btn-in,1); transform:translateY(calc(var(--drop,0) * var(--u))); transition:none;
}

/* the field the dart flies through, in button widths around the seat */
.dt-air{
  position:absolute; left:calc(50% - 1.5 * var(--w)); top:calc(50% - 1.9 * var(--w));
  width:calc(4.2 * var(--w)); height:calc(2.9 * var(--w));
  overflow:visible; pointer-events:none; opacity:0;
}
.dt-root[data-state="folding"] .dt-air{ opacity:var(--air,1); }
.dt-facet{
  --l:.7;
  fill:color-mix(in oklab,var(--dt-paper-lit) calc(var(--l) * 100%),var(--dt-paper-dim));
  stroke:color-mix(in oklab,var(--dt-paper-lit) calc(var(--l) * 100%),var(--dt-paper-dim));
  stroke-width:.026; stroke-linejoin:round; paint-order:stroke fill;
}
.dt-wake path{ fill:none; stroke:var(--dt-wake); stroke-width:.023; stroke-linecap:round; opacity:.5; }

/* the answer arrives in the seat the question was asked in */
.dt-verdict{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  gap:calc(var(--u) * .26); opacity:0; pointer-events:none; }
.dt-root[data-state="sent"] .dt-verdict,.dt-root[data-state="resetting"] .dt-verdict{ opacity:var(--verdict,1); }
.dt-tick{ width:calc(var(--u) * .30); height:calc(var(--u) * .30); overflow:visible; flex:none; }
.dt-tick path{ fill:none; stroke:var(--dt-accent); stroke-width:3; stroke-linecap:round; stroke-linejoin:round;
  stroke-dasharray:100; stroke-dashoffset:calc(100 - var(--tick,0) * 100);
  /* not a fade: a round cap on a fully offset dash still paints a dot */
  opacity:calc(var(--tick,0) * 6); }
.dt-word{ font-weight:600; font-size:calc(var(--u) * .368); letter-spacing:-.012em; color:var(--dt-text);
  transform:translateX(calc(var(--w) * -.051 * (1 - var(--word,0)))); opacity:var(--word,0); }

.dt-sr{ position:absolute; width:1px; height:1px; margin:-1px; padding:0; overflow:hidden;
  clip-path:inset(50%); white-space:nowrap; }

@media (forced-colors:active){
  .dt-btn{ background:ButtonFace; border:1px solid ButtonText; box-shadow:none; }
  .dt-label{ color:ButtonText; }
}
/* reduced motion: no paper, because paper that teleports is not paper.
   The face fades out, "Sent" fades in, and back. */
@media (prefers-reduced-motion:reduce){
  .dt-air{ display:none; }
  .dt-root[data-state] .dt-btn,.dt-root[data-state] .dt-verdict{ transition:opacity .18s linear; }
  .dt-word{ transform:none; }
  .dt-tick path{ stroke-dashoffset:0; }
}
`;

const DartSendButton = forwardRef<DartSendButtonHandle, DartSendButtonProps>(
  function DartSendButton(
    {
      label = "Send",
      ariaLabel = "Send message",
      sentLabel = "Sent",
      holdMs = 1500,
      theme = "dark",
      onSend,
      onStateChange,
      type = "button",
      disabled = false,
      style,
      className = "",
    }: DartSendButtonProps,
    ref,
  ) {
    const [state, setState] = useState<DartState>("idle");
    const [announce, setAnnounce] = useState("");

    const rootRef = useRef<HTMLDivElement>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const slotRefs = useRef<(SVGPathElement | null)[]>([]);
    const wakeARef = useRef<SVGPathElement>(null);
    const wakeBRef = useRef<SVGPathElement>(null);
    const refocus = useRef(false);

    /* latest props, read by the engine without restarting it */
    const opts = useRef({ holdMs, sentLabel, onSend, onStateChange });
    opts.current = { holdMs, sentLabel, onSend, onStateChange };

    const api = useRef<{ send: () => void } | null>(null);

    useImperativeHandle(ref, () => ({
      send: () => api.current?.send(),
    }));

    useEffect(() => {
      const node = rootRef.current;
      if (!node) return;
      const el: HTMLDivElement = node;
      let raf = 0, t0 = 0, timer = 0, flying = false, st: DartState = "idle";
      let backAt = T_REST + 1500 + BACK_GAP;

      const prop = (k: string, v: string) => el.style.setProperty(k, v);
      const set = (v: DartState) => {
        st = v;
        setState(v);
        opts.current.onStateChange?.(v);
      };

      function paint(t: number) {
        const s = sample(t);
        const F = facets(s);
        /* painter's order is depth order, recomputed every frame */
        const order = F.map((f, i) => [i, (f.pts[0].z + f.pts[1].z + f.pts[2].z) / 3] as const)
          .sort((a, b) => b[1] - a[1]).map((r) => r[0]);
        const c = Math.cos(s.nose - NOSE0), sn = Math.sin(s.nose - NOSE0);
        order.forEach((fi, slot) => {
          const e = slotRefs.current[slot];
          if (!e) return;
          const f = F[fi];
          const n = cross(sub(f.pts[1], f.pts[0]), sub(f.pts[2], f.pts[0]));
          const l = 0.45 + 0.55 * Math.min(1, Math.abs(dot(unit(n), LIGHT)));
          const d = f.pts.map((p) => {
            const x = p.x * c + p.y * sn + s.x, y = -p.x * sn + p.y * c + s.y;
            return `${x.toFixed(4)} ${y.toFixed(4)}`;
          });
          e.setAttribute("d", `M${d[0]}L${d[1]}L${d[2]}Z`);
          e.style.setProperty("--l", l.toFixed(3));
          e.style.setProperty("stroke-width", (2 * s.ins).toFixed(4));
          e.style.setProperty("opacity", f.flap ? s.flap.toFixed(3) : "1");
        });
        wakeARef.current?.setAttribute("d", wakePath(t, 1));
        wakeBRef.current?.setAttribute("d", wakePath(t, -1));
        prop("--air", s.fade.toFixed(3));
        prop("--word", easeOut(span(T_WORD, t)).toFixed(3));
        prop("--tick", easeOut(span(T_TICK, t)).toFixed(3));
        const back: Span = [backAt, backAt + BACK_LEN];
        prop("--verdict", (1 - span(back, t)).toFixed(3));
        if (t >= backAt) {
          const k = easeOut(span(back, t));
          prop("--drop", (-0.097 * (1 - k)).toFixed(4));
          prop("--btn-in", k.toFixed(3));
        }
      }

      function finish(reduced = false) {
        flying = false;
        raf = 0;
        /* reduced motion: the verdict fades out as a whole, so keep its parts */
        if (reduced) { set("idle"); return; }
        for (const k of ["--word", "--tick", "--verdict", "--air", "--drop", "--btn-in"]) el.style.removeProperty(k);
        set("idle");
        paint(0); // the paper back in its seat for the next first frame
      }

      function tick(now: number) {
        const t = now - t0;
        paint(t);
        if (t >= T_SENT && st === "folding") { set("sent"); setAnnounce(opts.current.sentLabel); }
        if (t >= backAt && st === "sent") set("resetting");
        if (t >= backAt + BACK_LEN) { finish(); return; }
        raf = requestAnimationFrame(tick);
      }

      async function send() {
        if (flying) return;
        flying = true;
        refocus.current = document.activeElement === btnRef.current;
        /* The caller's send runs first. Only a truthy/void resolution earns
           the flight — `false` or a rejection means nothing was sent, so
           the paper stays folded in its seat and the button stays usable. */
        let ok = true;
        try {
          ok = (await opts.current.onSend?.()) !== false;
        } catch {
          ok = false;
        }
        if (!ok) {
          flying = false;
          return;
        }
        backAt = T_REST + Math.max(0, opts.current.holdMs) + BACK_GAP;
        setAnnounce("");
        if (prefersReduced()) {
          prop("--word", "1");
          prop("--tick", "1");
          prop("--verdict", "1");
          set("sent");
          setAnnounce(opts.current.sentLabel);
          timer = window.setTimeout(() => finish(true), Math.max(0, opts.current.holdMs));
          return;
        }
        set("folding");
        t0 = performance.now();
        paint(0);
        raf = requestAnimationFrame(tick);
      }

      api.current = { send };
      paint(0);

      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        api.current = null;
      };
    }, []);

    /* the button is disabled in flight, which drops its focus; give it back */
    useEffect(() => {
      if (state === "idle" && refocus.current) {
        refocus.current = false;
        const a = document.activeElement;
        if (!a || a === document.body) btnRef.current?.focus({ preventScroll: true });
      }
    }, [state]);

    const onClick = useCallback(() => api.current?.send(), []);

    return (
      <div
        ref={rootRef}
        style={style}
        className={`dt-root ${theme === "light" ? "dt-light" : "dt-dark"} ${className}`}
        data-state={state}
      >
        <style>{STYLES}</style>
        <div className="dt-seat">
          <button
            ref={btnRef}
            type={type}
            className="dt-btn"
            aria-label={ariaLabel}
            disabled={disabled || state !== "idle"}
            onClick={onClick}
          >
            <span className="dt-label">{label}</span>
          </button>

          {/* the paper sits beside the button, not inside it: the dart flies a
              long way outside the button's box */}
          <svg className="dt-air" viewBox="-1.5 -1.9 4.2 2.9" aria-hidden="true" focusable="false">
            <g className="dt-wake">
              <path ref={wakeARef} />
              <path ref={wakeBRef} />
            </g>
            <g>
              {[0, 1, 2, 3].map((i) => (
                <path key={i} className="dt-facet" ref={(n) => { slotRefs.current[i] = n; }} />
              ))}
            </g>
          </svg>

          <span className="dt-verdict" aria-hidden="true">
            <svg className="dt-tick" viewBox="0 0 24 24" focusable="false">
              <path d="M3.4 12.6 9.4 18.4 20.6 5.8" pathLength={100} />
            </svg>
            <span className="dt-word">{sentLabel}</span>
          </span>
        </div>
        <p className="dt-sr" role="status" aria-live="polite">{announce}</p>
      </div>
    );
  },
);

DartSendButton.displayName = "DartSendButton";

export default DartSendButton;
