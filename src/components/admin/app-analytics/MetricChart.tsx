"use client";

/* The big chart, as in the app (MetricChart.tsx): one metric as a smooth line
   on a soft fill with round numbers on its axis, or two or three lines each on
   its own scale. Moving the pointer over it reads any day; a click pins that
   day, a click on the pinned day lets it go. The line draws in from the left
   whenever the span or the lines change. */

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { C, EASE, SHADOW_RAISED, niceTicks } from "./series";

const GUTTER = 44;
const RIGHT = 8;
const TOP = 30;
const AXIS = 24;

export function smoothPath(pts: readonly (readonly [number, number])[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0][0]} ${pts[0][1]}`;
  const s: number[] = [];
  for (let i = 0; i < n - 1; i++) s.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  const m: number[] = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) continue;
    const h0 = pts[i][0] - pts[i - 1][0];
    const h1 = pts[i + 1][0] - pts[i][0];
    const p = (s[i - 1] * h1 + s[i] * h0) / (h0 + h1);
    m[i] = Math.sign(s[i]) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(p)) * 2;
  }
  m[0] = n > 2 ? (3 * s[0] - m[1]) / 2 : s[0];
  m[n - 1] = n > 2 ? (3 * s[n - 2] - m[n - 2]) / 2 : s[n - 2];
  if (m[0] * s[0] < 0) m[0] = 0;
  if (m[n - 1] * s[n - 2] < 0) m[n - 1] = 0;
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1][0] - pts[i][0]) / 3;
    d += ` C${(pts[i][0] + dx).toFixed(2)} ${(pts[i][1] + dx * m[i]).toFixed(2)} ${(pts[i + 1][0] - dx).toFixed(2)} ${(pts[i + 1][1] - dx * m[i + 1]).toFixed(2)} ${pts[i + 1][0].toFixed(2)} ${pts[i + 1][1].toFixed(2)}`;
  }
  return d;
}

export type ChartSeries = { key: string; values: number[]; color: string; format: (n: number) => string };

export function MetricChart({
  series,
  labels,
  sel,
  hover,
  onSel,
  onHover,
  pickable = true,
  k,
}: {
  series: ChartSeries[];
  labels: string[];
  /** The pinned point. */
  sel: number | null;
  /** The point under the pointer. */
  hover: number | null;
  onSel: (i: number | null) => void;
  onHover: (i: number | null) => void;
  pickable?: boolean;
  /** Changes with the span or the lines; replays the draw in. */
  k: string;
}) {
  const id = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [drawnKey, setDrawnKey] = useState<string | null>(null);
  const drawn = drawnKey === k;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let inner = 0;
    const r = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setDrawnKey(k));
    });
    return () => {
      cancelAnimationFrame(r);
      cancelAnimationFrame(inner);
    };
  }, [k]);

  const { w: width, h: height } = size;
  const n = labels.length;
  const solo = series.length === 1;
  const gutter = solo ? GUTTER : 8;
  const plotW = Math.max(1, width - gutter - RIGHT);
  const plotH = Math.max(1, height - TOP - AXIS);
  const base = TOP + plotH;
  const x = (i: number) => gutter + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);

  const lines = series.map((s) => {
    const ticks = niceTicks(Math.max(0, ...s.values));
    const top = ticks[ticks.length - 1] || 1;
    const y = (v: number) => base - (Math.max(0, v) / top) * plotH;
    const pts = s.values.map((v, i) => [x(i), y(v)] as const);
    return { ...s, ticks, y, pts, line: smoothPath(pts) };
  });
  const first = lines[0];
  const area = solo && first && n > 1 ? `${first.line} L${first.pts[n - 1][0].toFixed(2)} ${base} L${first.pts[0][0].toFixed(2)} ${base} Z` : "";
  const rules =
    solo && first && first.ticks.length > 1
      ? first.ticks.map((t) => ({ y: first.y(t), label: first.format(t), zero: t === 0 }))
      : [0, 1, 2, 3].map((j) => ({ y: base - (j / 3) * plotH, label: solo && j === 0 ? "0" : null, zero: j === 0 }));

  const at = (px: number) => Math.max(0, Math.min(n - 1, Math.round(((px - gutter) / plotW) * (n - 1))));
  const local = (e: React.MouseEvent) => e.clientX - (box.current?.getBoundingClientRect().left ?? 0);

  const marks = n <= 4 ? labels.map((_, i) => i) : [0, 1, 2, 3, 4].map((j) => Math.round((j / 4) * (n - 1)));
  const shown = hover ?? sel;
  const cur = pickable && shown != null && shown < n ? shown : null;
  const cx = cur != null ? x(cur) : 0;
  const pillW = cur != null ? Math.max(56, (labels[cur]?.length ?? 6) * 6.6 + 20) : 0;

  return (
    <div
      ref={box}
      className="relative h-full w-full select-none"
      style={{ cursor: pickable && n > 0 ? "crosshair" : "default" }}
      onMouseMove={(e) => pickable && n > 0 && onHover(at(local(e)))}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => {
        if (!pickable || n === 0) return;
        const i = at(local(e));
        onSel(sel === i ? null : i);
      }}
      role="img"
      aria-label="Chart"
    >
      {width > 0 && height > 0 ? (
        <svg width={width} height={height} className="absolute left-0 top-0 overflow-visible">
          <defs>
            <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={first?.color} stopOpacity={0.24} />
              <stop offset="1" stopColor={first?.color} stopOpacity={0} />
            </linearGradient>
            <clipPath id={`c${id}`}>
              <rect
                x={0}
                y={0}
                width={width}
                height={height}
                style={{
                  transformOrigin: `${gutter}px 0px`,
                  transform: drawn ? "scaleX(1)" : "scaleX(0)",
                  transition: drawn ? `transform 620ms ${EASE}` : "none",
                }}
              />
            </clipPath>
          </defs>
          {rules.map((r, j) => (
            <line key={j} x1={gutter} x2={width} y1={r.y} y2={r.y} stroke={r.zero ? C.grey2 : C.grey1} strokeWidth={1} />
          ))}
          {rules.map((r, j) =>
            r.label != null ? (
              <text key={`l${j}`} x={gutter - 10} y={r.y + 4} textAnchor="end" fontSize={11} fontWeight={600} fill={C.grey3} style={{ fontVariantNumeric: "tabular-nums" }}>
                {r.label}
              </text>
            ) : null,
          )}
          <g clipPath={`url(#c${id})`}>
            {area ? <path d={area} fill={`url(#f${id})`} /> : null}
            {lines.map((s) => (
              <path key={s.key} d={s.line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {n > 0 && cur == null
              ? lines.map((s) => <circle key={s.key} cx={s.pts[n - 1][0]} cy={s.pts[n - 1][1]} r={4.5} fill={s.color} stroke={C.card} strokeWidth={2} />)
              : null}
          </g>
          {marks.map((i, j) => {
            const edge = j === 0 ? "start" : j === marks.length - 1 && marks.length > 1 ? "end" : "middle";
            const today = n > 1 && i === n - 1;
            return (
              <text
                key={`m${i}`}
                x={edge === "start" ? x(i) - 2 : edge === "end" ? x(i) + 2 : x(i)}
                y={base + 17}
                textAnchor={edge}
                fontSize={11.5}
                fontWeight={today ? 700 : 600}
                fill={today ? C.ink : C.grey3}
              >
                {today ? "Today" : labels[i]?.split(" to ")[0]}
              </text>
            );
          })}
          {cur != null ? (
            <g pointerEvents="none">
              <line x1={cx} x2={cx} y1={TOP - 4} y2={base} stroke={C.grey3} strokeWidth={1} />
              {lines.map((s) => (
                <circle
                  key={s.key}
                  cx={cx}
                  cy={s.pts[cur][1]}
                  r={6}
                  fill={s.color}
                  stroke={C.card}
                  strokeWidth={2.5}
                  style={{ filter: "drop-shadow(0 2px 4px rgba(16,24,40,0.18))" }}
                />
              ))}
            </g>
          ) : null}
        </svg>
      ) : null}
      {cur != null ? (
        <div
          className="pointer-events-none absolute top-0 flex h-[22px] items-center whitespace-nowrap rounded-full px-[9px] text-[11.5px] font-bold text-white"
          style={{
            left: Math.max(-8, Math.min(width + 8 - pillW, cx - pillW / 2)),
            width: pillW,
            justifyContent: "center",
            background: sel === cur ? C.ink : "rgba(17,17,20,0.78)",
            boxShadow: SHADOW_RAISED,
          }}
        >
          {labels[cur]}
        </div>
      ) : null}
    </div>
  );
}
