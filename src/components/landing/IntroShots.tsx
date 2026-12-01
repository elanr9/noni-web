"use client";

import { Banknote, Captions, Check, ChevronLeft, Clock, Gauge, Image as ImageIcon, Music, Play, Sparkles, SwitchCamera, Type, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

/* The how it works pictures from the app's first run tutorial
   (components/creator/v2/setup/IntroShots.tsx in the app), drawn for the web
   at the same sizes with the same made up brands. Each is a slice of the real
   app on a tinted stage. Static: the page fade is the only motion. */

export type ShotName = "apply" | "connect" | "record" | "edit" | "paid";
export type ShotTone = "blue" | "pink" | "purple" | "green";

export const SHOT_TINT: Record<ShotTone, string> = { blue: "#E3F4FD", pink: "#FCE7EF", purple: "#EEE9FB", green: "#E2F5EA" };

const C = {
  ink: "#111114",
  grey4: "#6B6B76",
  grey2: "#E4E4E9",
  grey1: "#F2F3F5",
  blue: "#1BA6EE",
  green: "#1F9D5B",
  greenTint: "#E2F5EA",
  amber: "#D97E0B",
  amberTint: "#FDF1DC",
  tiktok: "#FE2C55",
};
const CARD_SHADOW = "0 1px 2px rgba(16,24,40,0.04), 0 6px 16px rgba(16,24,40,0.06)";
const FLOAT_SHADOW = "0 2px 6px rgba(16,24,40,0.08), 0 18px 40px rgba(16,24,40,0.18)";
const HANDLE = "@jakesmith";
const POST = "/brand/intro/elan-post.jpg";
const CAMERA = "/brand/intro/elan-camera.jpg";

const small: CSSProperties = { fontSize: 13, lineHeight: "17px", fontWeight: 500, color: C.grey4 };
const rowTitle: CSSProperties = { fontSize: 15, lineHeight: "19px", fontWeight: 700, color: C.ink };
const shade: CSSProperties = { filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.5))" };

function Panel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ background: "#fff", borderRadius: 16, boxShadow: CARD_SHADOW, ...style }}>{children}</div>;
}

function Chip({ label, tone, check = false }: { label: string; tone: "green" | "amber"; check?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        height: 24,
        padding: "0 9px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        color: tone === "green" ? C.green : C.amber,
        background: tone === "green" ? C.greenTint : C.amberTint,
      }}
    >
      {check ? <Check size={12} strokeWidth={3} /> : null}
      {label}
    </span>
  );
}

type Mark = "sun" | "leaf" | "peak" | "drop" | "bolt" | "ring" | "star" | "heart" | "wave" | "bean";
type Brand = { name: string; mark: Mark | { word: string }; tint: string; fill?: boolean };

const PATHS: Record<Exclude<Mark, "sun" | "ring">, string> = {
  leaf: "M20 4C10 4 4 9 4 16c0 2 .6 3.4 1.4 4.4C7 14 11 10.5 16 8.5 12 11.5 9 15 7.4 21 15 21 20 15 20 4z",
  peak: "M2 20 9 7l4 6 2.5-3.5L22 20z",
  drop: "M12 2.5C8 8 5.5 11.5 5.5 15a6.5 6.5 0 0 0 13 0C18.5 11.5 16 8 12 2.5z",
  bolt: "M13.5 2 4.5 13.5h6.5L10 22l9.5-12h-6.5z",
  star: "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z",
  heart: "M12 21s-8.5-5.4-8.5-11.2A4.6 4.6 0 0 1 12 7.1a4.6 4.6 0 0 1 8.5 2.7C20.5 15.6 12 21 12 21z",
  wave: "M2 13.5c2.5-3.5 5.5-3.5 8 0s5.5 3.5 8 0c1.4-2 2.8-2.6 4-2.4V21H2z",
  bean: "M15.5 3.5c3.5 2 4.5 7 2 11.5s-7.5 7-11 5-4.5-7-2-11.5 7.5-7 11-5zM8 18.5c3.5-1.5 4-5 5-7.5s2.5-4.5 4.5-5.5",
};

/** A made up brand logo, drawn like a real logo tile. */
function Logo({ brand, size = 40 }: { brand: Brand; size?: number }) {
  const fg = brand.fill ? "#fff" : brand.tint;
  const m = brand.mark;
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: brand.fill ? brand.tint : "#fff",
        border: brand.fill ? "none" : `1px solid ${C.grey2}`,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {typeof m === "object" ? (
        <span style={{ fontSize: size * (m.word.length > 1 ? 0.3 : 0.5), fontWeight: 900, letterSpacing: -0.5, color: fg }}>{m.word}</span>
      ) : (
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" aria-hidden>
          {m === "sun" ? (
            <>
              <circle cx={12} cy={12} r={5.5} fill={fg} />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => (
                <rect key={d} x={11} y={1.5} width={2} height={4} rx={1} fill={fg} transform={`rotate(${d} 12 12)`} />
              ))}
            </>
          ) : m === "ring" ? (
            <>
              <circle cx={12} cy={12} r={8} stroke={fg} strokeWidth={3.2} fill="none" />
              <circle cx={18.5} cy={6} r={2.6} fill={fg} />
            </>
          ) : m === "bean" ? (
            <path d={PATHS.bean} fill="none" stroke={fg} strokeWidth={2.2} strokeLinecap="round" />
          ) : (
            <path d={PATHS[m]} fill={fg} />
          )}
        </svg>
      )}
    </span>
  );
}

function TikTokMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path
        fill={color}
        d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
      />
    </svg>
  );
}

/** Instagram's tile, gradient and camera in one drawing. */
function IgTile({ size, r }: { size: number; r: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.5" stopColor="#D62976" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect width={24} height={24} rx={(r / size) * 24} fill={`url(#${id})`} />
      <rect x={6} y={6} width={12} height={12} rx={3.6} stroke="#fff" strokeWidth={1.6} fill="none" />
      <circle cx={12} cy={12} r={2.9} stroke="#fff" strokeWidth={1.6} fill="none" />
      <circle cx={15.4} cy={8.6} r={0.85} fill="#fff" />
    </svg>
  );
}

/* ── Shots ── */

/** Explore: filter pills and a long list of campaigns that runs off the stage like a feed. */
function Apply() {
  const rows: { brand: Brand; line: string; state?: { label: string; tone: "green" | "amber" } }[] = [
    { brand: { name: "Volt Energy", mark: "bolt", tint: "#111114", fill: true }, line: "$10 a post", state: { label: "Approved", tone: "green" } },
    { brand: { name: "Nova AI", mark: "star", tint: "#7C5CE6", fill: true }, line: "$1 per 1K views", state: { label: "Applied", tone: "amber" } },
    { brand: { name: "Orbit Fitness", mark: "ring", tint: "#E0457B", fill: true }, line: "$8 a post" },
    { brand: { name: "Glow Skin", mark: "sun", tint: "#F29D38" }, line: "$10 a post" },
    { brand: { name: "Stride Run", mark: { word: "S" }, tint: "#1F9D5B", fill: true }, line: "$5 a post" },
    { brand: { name: "Luma", mark: { word: "luma" }, tint: "#111114", fill: true }, line: "$1 per 1K views" },
    { brand: { name: "Peak Gear", mark: "peak", tint: "#2F6FE4" }, line: "$6 a post" },
    { brand: { name: "Kind Bites", mark: "heart", tint: "#E5484D" }, line: "$5 a post" },
    { brand: { name: "Surf Club", mark: "wave", tint: "#0A7FC2", fill: true }, line: "$1 per 1K views" },
    { brand: { name: "Roast Coffee", mark: "bean", tint: "#8A5A3B" }, line: "$4 a post" },
  ];
  const pills = ["All", "Sports", "Fitness", "AI/tech"];
  return (
    // Laid out shorter than its rows, so the list keeps going past the stage edge.
    <div style={{ width: 300, height: 400 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {pills.map((p, i) => (
          <span
            key={p}
            style={{
              height: 32,
              padding: "0 14px",
              borderRadius: 999,
              display: "inline-flex",
              alignItems: "center",
              fontSize: 13,
              fontWeight: 700,
              background: i === 0 ? C.ink : "#fff",
              color: i === 0 ? "#fff" : C.ink,
              boxShadow: i === 0 ? undefined : CARD_SHADOW,
            }}
          >
            {p}
          </span>
        ))}
      </div>
      <Panel>
        {rows.map((r, i) => (
          <div key={r.brand.name}>
            {i ? <div style={{ height: 1, marginLeft: 66, background: C.grey1 }} /> : null}
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 14px" }}>
              <Logo brand={r.brand} />
              <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                <div style={rowTitle}>{r.brand.name}</div>
                <div style={small}>{r.line}</div>
              </div>
              {r.state ? (
                <Chip label={r.state.label} tone={r.state.tone} />
              ) : (
                <span style={{ height: 28, padding: "0 12px", borderRadius: 999, background: C.blue, display: "inline-flex", alignItems: "center", fontSize: 13, fontWeight: 700, color: "#fff" }}>
                  Apply
                </span>
              )}
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}

/** TikTok and Instagram, both linked. */
function Connect() {
  const rows = [
    {
      name: "TikTok",
      tile: (
        <span style={{ width: 44, height: 44, borderRadius: 12, background: "#000", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <TikTokMark size={24} color="#fff" />
        </span>
      ),
    },
    { name: "Instagram", tile: <IgTile size={44} r={12} /> },
  ];
  return (
    <div style={{ width: 296, display: "flex", flexDirection: "column", gap: 12 }}>
      {rows.map((r) => (
        <Panel key={r.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: 14 }}>
          {r.tile}
          <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
            <div style={rowTitle}>{r.name}</div>
            <div style={small}>{HANDLE}</div>
          </div>
          <Chip tone="green" check label="Linked" />
        </Panel>
      ))}
    </div>
  );
}

/** A phone screen: the dark record and edit screens sit in one of these. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div style={{ width: 214, height: 436, borderRadius: 34, padding: 6, background: "#1C1C1F", boxShadow: FLOAT_SHADOW }}>
      <div style={{ position: "relative", height: "100%", borderRadius: 28, overflow: "hidden", background: "#000" }}>{children}</div>
    </div>
  );
}

/** Record: the camera on the creator, the script on screen, the tools down the side. */
function Record() {
  const rail = [SwitchCamera, Gauge, Clock, Sparkles];
  return (
    <Phone>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CAMERA} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      <div style={{ position: "relative", height: 40, display: "flex", alignItems: "center", padding: "0 10px", marginTop: 8 }}>
        <X size={20} color="#fff" style={shade} />
        <div style={{ flex: 1, display: "flex", justifyContent: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, height: 26, padding: "0 10px", borderRadius: 999, background: "rgba(0,0,0,0.45)", fontSize: 11, fontWeight: 700, color: "#fff" }}>
            <Music size={12} />
            Add sound
          </span>
        </div>
        <span style={{ width: 20 }} />
      </div>
      <div style={{ position: "absolute", right: 9, top: 60, display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
        {rail.map((Icon, i) => (
          <Icon key={i} size={19} color="#fff" style={shade} />
        ))}
      </div>
      {/* The script, on screen while recording. */}
      <div style={{ position: "absolute", left: 10, right: 44, top: 60, borderRadius: 12, padding: 9, background: "rgba(20,20,24,0.55)", textAlign: "left" }}>
        <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 0.8, color: "rgba(255,255,255,0.6)" }}>SCRIPT</div>
        <div style={{ fontSize: 12, lineHeight: "16px", fontWeight: 700, color: "#fff", marginTop: 2 }}>
          Making highlight videos is the <span style={{ color: "rgba(255,255,255,0.45)" }}>easiest part of recruiting</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 16, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {["60s", "15s", "Photo"].map((m) => (
            <span
              key={m}
              style={
                m === "15s"
                  ? { height: 22, padding: "0 10px", borderRadius: 999, background: "#fff", display: "inline-flex", alignItems: "center", fontSize: 11, fontWeight: 700, color: C.ink }
                  : { fontSize: 11, fontWeight: 700, color: "#fff", textShadow: "0 1px 4px rgba(0,0,0,0.5)" }
              }
            >
              {m}
            </span>
          ))}
        </div>
        <span style={{ width: 62, height: 62, borderRadius: 999, border: "4px solid #fff", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 48, height: 48, borderRadius: 999, background: C.tiktok }} />
        </span>
      </div>
    </Phone>
  );
}

/** Edit: the post in the editor, with text, clips and sound on the timeline and the tools below. */
function Edit() {
  const tools = [
    { Icon: Type, label: "Text" },
    { Icon: ImageIcon, label: "Image" },
    { Icon: Music, label: "Sound", on: true },
    { Icon: Captions, label: "Captions" },
    { Icon: Sparkles, label: "Auto edit" },
  ];
  return (
    <Phone>
      <div style={{ height: 36, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px", marginTop: 6 }}>
        <ChevronLeft size={20} color="#fff" />
        <span style={{ fontSize: 11, fontWeight: 700, color: "#fff" }}>Recruiting tips</span>
        <span style={{ height: 22, padding: "0 10px", borderRadius: 999, background: C.blue, display: "inline-flex", alignItems: "center", fontSize: 11, fontWeight: 700, color: "#fff" }}>Next</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 4 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={POST} alt="" style={{ width: 128, height: 226, borderRadius: 10, objectFit: "cover" }} />
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px", marginTop: 6 }}>
        <span style={{ fontSize: 9, fontWeight: 700, color: "#fff", fontVariantNumeric: "tabular-nums", width: 56, whiteSpace: "nowrap", textAlign: "left" }}>
          0:03 <span style={{ color: "rgba(255,255,255,0.5)" }}>/ 0:14</span>
        </span>
        <Play size={15} color="#fff" fill="#fff" />
        <span style={{ width: 56 }} />
      </div>
      {/* Timeline: text lane, clip strip, sound lane, under the playhead. */}
      <div style={{ marginTop: 6, paddingLeft: 40, display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 3, height: 15, padding: "0 6px", borderRadius: 4, background: "#1E88F5", fontSize: 8, fontWeight: 700, color: "#fff" }}>
          <b style={{ fontWeight: 800 }}>T</b> 1. Making HL vids
        </span>
        <div style={{ display: "flex", gap: 1, height: 30, borderRadius: 5, overflow: "hidden", border: "1.5px solid #fff", boxSizing: "border-box" }}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={POST} alt="" style={{ width: 24, height: 27, objectFit: "cover", flexShrink: 0 }} />
          ))}
        </div>
        <span style={{ display: "flex", alignItems: "center", gap: 3, height: 15, padding: "0 6px", borderRadius: "4px 0 0 4px", background: "#1FA971", fontSize: 8, fontWeight: 700, color: "#fff" }}>
          <Music size={8} /> Golden hour
        </span>
      </div>
      <span style={{ position: "absolute", left: 39, top: 314, width: 1.5, height: 70, background: "#fff" }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 44, display: "flex", alignItems: "center", justifyContent: "space-around", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
        {tools.map((t) => (
          <span key={t.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, color: t.on ? C.blue : "#fff" }}>
            <t.Icon size={14} />
            <span style={{ fontSize: 7, fontWeight: 700 }}>{t.label}</span>
          </span>
        ))}
      </div>
    </Phone>
  );
}

/** The earnings hero and the payout that just landed. */
function Paid() {
  const num: CSSProperties = { fontSize: 30, lineHeight: "34px", fontWeight: 800, letterSpacing: -0.8, color: "#fff", fontVariantNumeric: "tabular-nums" };
  const label: CSSProperties = { fontSize: 13, lineHeight: "18px", fontWeight: 500, color: "#fff", opacity: 0.85 };
  return (
    <div style={{ width: 300, display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
      <div style={{ borderRadius: 16, background: C.blue, padding: 16, boxShadow: "0 8px 24px rgba(27,166,238,0.35)" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#fff", textAlign: "center" }}>This month</div>
        <div style={{ display: "flex", gap: 12, paddingTop: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={num}>182K</div>
            <div style={label}>views</div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={num}>$1,248</div>
            <div style={label}>paid out</div>
          </div>
        </div>
      </div>
      <Panel style={{ display: "flex", alignItems: "center", gap: 12, padding: 14 }}>
        <span style={{ width: 40, height: 40, borderRadius: 999, background: C.greenTint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Banknote size={21} color={C.green} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={rowTitle}>Payout sent</div>
          <div style={small}>To your bank</div>
        </div>
        <span style={{ fontSize: 17, fontWeight: 800, color: C.green, fontVariantNumeric: "tabular-nums" }}>+$186</span>
      </Panel>
    </div>
  );
}

const SHOTS: Record<ShotName, () => ReactNode> = { apply: Apply, connect: Connect, record: Record, edit: Edit, paid: Paid };

/** The shot on its tinted stage, scaled to fill it: measured at its own size,
    then grown or shrunk to fit with a margin. The stage's size comes in as
    pixels, like the phone beside it. */
export function ShotStage({ name, tone, width, height }: { name: ShotName; tone: ShotTone; width: number; height: number }) {
  const Shot = SHOTS[name];
  const own = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = own.current;
    if (!el) return;
    setSize({ w: el.offsetWidth, h: el.offsetHeight });
  }, [name]);
  const scale = size && width && height ? Math.min((width * 0.86) / size.w, (height * 0.86) / size.h, 1.6) : 1;
  return (
    <div
      className="relative shrink-0 overflow-hidden transition-colors duration-300"
      style={{ width, height, borderRadius: 28, background: SHOT_TINT[tone], visibility: width ? "visible" : "hidden" }}
    >
      <div
        ref={own}
        className="absolute left-1/2 top-1/2 w-max"
        style={{ transform: `translate(-50%, -50%) scale(${scale})`, opacity: size ? 1 : 0, fontFamily: "var(--font-poppins), system-ui, sans-serif" }}
      >
        <Shot />
      </div>
    </div>
  );
}
