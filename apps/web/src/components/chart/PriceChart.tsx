import { addDays, type Currency, type PricePoint, type Verdict } from "@tagwatch/shared";
import { scaleLinear } from "d3-scale";
import { area as d3area, curveStepAfter, line as d3line } from "d3-shape";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  type AnimationPlaybackControls,
} from "motion/react";
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Range } from "@/components/RangeToggle";
import { formatAxisMoney, formatDay, formatDayLong, formatMoney } from "@/lib/format";
import { useElementWidth } from "@/lib/hooks";
import { dur, ease, spring } from "@/motion/tokens";

const HEIGHT = 260;
const M = { top: 20, right: 12, bottom: 28, left: 52 };
const DAY_MS = 86_400_000;

interface PriceChartProps {
  history: PricePoint[];
  currency: Currency;
  range: Range;
  verdict: Verdict | null;
  /** Prima vizită: linia se desenează, apoi punctul de azi apare (follow-through). */
  drawIn: boolean;
  dotColor: string;
}

/** Rubber banding: dincolo de capete, tragerea se întinde din ce în ce mai greu. */
function rubber(overshoot: number, dimension: number): number {
  const c = 0.55;
  return (1 - 1 / ((overshoot * c) / dimension + 1)) * dimension;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Istoricul prețului, un singur grafic în trepte (prețul rămâne valabil până se schimbă).
 * Specificații: linie de 2px, arie de 7%, grid hairline, banda de 30 de zile, linia „preț normal” cu
 * etichetă directă, punctul de azi de 8px cu inel. Fără legendă: o singură serie, titlul spune ce e.
 */
export function PriceChart({ history, currency, range, verdict, drawIn, dotColor }: PriceChartProps) {
  const clipId = useId();
  const axisClipId = useId();
  const [setContainer, width] = useElementWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const panX = useMotionValue(0);
  const [pan, setPan] = useState(0);
  useMotionValueEvent(panX, "change", setPan);
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef<{ startX: number; startPan: number; moved: boolean } | null>(null);
  const settle = useRef<AnimationPlaybackControls | null>(null);
  const drewOnce = useRef(false);
  const drawNow = drawIn && !drewOnce.current;

  const n = history.length;
  const days = range === "all" ? n : Math.min(Number(range), n);
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = HEIGHT - M.top - M.bottom;
  const step = days > 1 ? plotW / (days - 1) : plotW;
  const contentW = Math.max(0, (n - 1) * step);
  const minPan = Math.min(0, plotW - contentW);
  const pannable = minPan < 0;
  const xAt = (i: number) => i * step;

  const first = history[0]?.day ?? "";
  const indexOf = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS);

  // La schimbarea intervalului sau a lățimii, fereastra se așază pe zilele recente.
  useLayoutEffect(() => {
    settle.current?.stop();
    panX.set(minPan);
    setHover(null);
  }, [minPan, panX]);

  // Desenarea pornește la prima randare a graficului (după ce știm lățimea), apoi niciodată.
  useLayoutEffect(() => {
    if (width > 0) drewOnce.current = true;
  }, [width]);

  const y = useMemo(() => {
    const win = history.slice(n - days);
    const values = win.map((d) => d.priceBani).filter((v): v is number => v != null);
    if (verdict?.normalBani != null) values.push(verdict.normalBani);
    if (!values.length) values.push(0, 100);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.2 || hi * 0.06;
    return scaleLinear()
      .domain([Math.max(0, lo - pad), hi + pad])
      .range([plotH, 0])
      .nice(4);
  }, [history, n, days, verdict, plotH]);

  const paths = useMemo(() => {
    const defined = (d: PricePoint) => d.priceBani != null;
    const line = d3line<PricePoint>()
      .defined(defined)
      .x((_d, i) => i * step)
      .y((d) => y(d.priceBani!))
      .curve(curveStepAfter);
    const area = d3area<PricePoint>()
      .defined(defined)
      .x((_d, i) => i * step)
      .y0(plotH)
      .y1((d) => y(d.priceBani!))
      .curve(curveStepAfter);
    return { line: line(history) ?? "", area: area(history) ?? "" };
  }, [history, step, y, plotH]);

  // Banda de referință: cele 30 de zile dinaintea reducerii, sau ultimele 30 de zile.
  const band = useMemo(() => {
    const end = verdict ? indexOf(addDays(verdict.since, -1)) : n - 1;
    const start = verdict ? indexOf(addDays(verdict.since, -30)) : n - 30;
    return {
      start: clamp(start, 0, n - 1),
      end: clamp(end, 0, n - 1),
      label: verdict ? "30 de zile înainte de reducere" : "Ultimele 30 de zile",
    };
  }, [verdict, n, first]);

  const xTicks = useMemo(() => {
    const every = Math.max(1, Math.ceil(days / (plotW < 420 ? 3 : 5)));
    const out: number[] = [];
    for (let i = n - 1; i >= 0; i -= every) out.push(i);
    return out;
  }, [days, n, plotW]);

  const yTicks = y.ticks(4);
  const last = history[n - 1];
  const lastPrice = last?.priceBani ?? null;

  // ——— interacțiune: hover, tap, pan cu rubber banding, tastatură ———

  const indexAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = clientX - rect.left - M.left - panX.get();
    return clamp(Math.round(px / step), 0, n - 1);
  };

  const onPointerDown = (e: PointerEvent<SVGRectElement>) => {
    settle.current?.stop(); // Interruptible: o nouă atingere oprește revenirea în curs.
    if (!pannable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startPan: panX.get(), moved: false };
  };

  const onPointerMove = (e: PointerEvent<SVGRectElement>) => {
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.startX;
      if (Math.abs(dx) > 4) d.moved = true;
      if (!d.moved) return;
      let next = d.startPan + dx;
      if (next > 0) next = rubber(next, plotW);
      else if (next < minPan) next = minPan - rubber(minPan - next, plotW);
      panX.set(next);
      setHover(null);
      return;
    }
    if (e.pointerType === "mouse") setHover(indexAt(e.clientX));
  };

  const onPointerUp = (e: PointerEvent<SVGRectElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      const target = clamp(panX.get(), minPan, 0);
      if (target !== panX.get()) settle.current = animate(panX, target, spring.gentle);
      return;
    }
    setHover(indexAt(e.clientX));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 };
    let next: number | null = null;
    if (e.key in keys) next = clamp((hover ?? n - 1) + keys[e.key]!, 0, n - 1);
    else if (e.key === "Home") next = Math.max(0, n - days);
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") return setHover(null);
    if (next == null) return;
    e.preventDefault();
    setHover(next);
    // Ține punctul selectat în fereastra vizibilă.
    const px = xAt(next) + panX.get();
    if (px < 0) panX.set(clamp(-xAt(next), minPan, 0));
    else if (px > plotW) panX.set(clamp(plotW - xAt(next), minPan, 0));
  };

  const hovered = hover != null ? history[hover] : null;
  const win = history.slice(n - days).map((d) => d.priceBani).filter((v): v is number => v != null);
  const summary = win.length
    ? `Istoricul prețului pe ${days} de zile. Acum ${lastPrice != null ? formatMoney(lastPrice, currency) : "fără stoc"}, minim ${formatMoney(Math.min(...win), currency)}, maxim ${formatMoney(Math.max(...win), currency)}. Folosește săgețile pentru zile.`
    : "Istoricul prețului: încă nu avem date.";

  return (
    <div
      ref={setContainer}
      className="relative select-none rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link"
      tabIndex={0}
      role="group"
      aria-label={summary}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
    >
      {width > 0 && n > 0 && (
        <svg ref={svgRef} width={width} height={HEIGHT} aria-hidden="true" className="block">
          <defs>
            <clipPath id={clipId}>
              <rect x={-6} y={-8} width={plotW + 12} height={plotH + 12} />
            </clipPath>
            <clipPath id={axisClipId}>
              <rect x={-24} y={plotH} width={plotW + 36} height={M.bottom} />
            </clipPath>
          </defs>
          <g transform={`translate(${M.left},${M.top})`}>
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--c-line)" />
                <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-2 text-[11px] tabular-nums">
                  {formatAxisMoney(t)}
                </text>
              </g>
            ))}

            <g clipPath={`url(#${clipId})`}>
              <motion.g style={{ x: panX }}>
                <motion.g
                  key={range}
                  initial={drawNow ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: dur.fast, ease: ease.out }}
                >
                  <rect
                    x={xAt(band.start)}
                    y={0}
                    width={Math.max(0, xAt(band.end) - xAt(band.start))}
                    height={plotH}
                    fill="var(--c-surface-2)"
                  />
                  <text x={xAt(band.start) + 6} y={12} className="fill-ink-2 text-[11px]">
                    {band.label}
                  </text>
                  <path d={paths.area} fill="var(--c-ink)" fillOpacity={0.07} />
                  <motion.path
                    d={paths.line}
                    fill="none"
                    stroke="var(--c-ink)"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    initial={drawNow ? { pathLength: 0 } : false}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: dur.enter, ease: ease.inOut }}
                  />
                  {lastPrice != null && (
                    <motion.circle
                      cx={xAt(n - 1)}
                      cy={y(lastPrice)}
                      r={4}
                      fill={dotColor}
                      stroke="var(--c-surface)"
                      strokeWidth={2}
                      style={{ transformBox: "fill-box", transformOrigin: "center" }}
                      initial={drawNow ? { scale: 0 } : false}
                      animate={{ scale: 1 }}
                      transition={{ ...spring.bouncy, delay: drawNow ? dur.enter : 0 }}
                    />
                  )}
                </motion.g>
                {hovered && hover != null && (
                  <g pointerEvents="none">
                    <line x1={xAt(hover)} x2={xAt(hover)} y1={0} y2={plotH} stroke="var(--c-ink-2)" strokeOpacity={0.5} />
                    {hovered.priceBani != null && (
                      <circle
                        cx={xAt(hover)}
                        cy={y(hovered.priceBani)}
                        r={4}
                        fill="var(--c-surface)"
                        stroke="var(--c-ink)"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                )}
              </motion.g>
            </g>

            <line x1={0} x2={plotW} y1={plotH} y2={plotH} stroke="var(--c-line-strong)" />
            <g clipPath={`url(#${axisClipId})`}>
              <motion.g style={{ x: panX }}>
                {xTicks.map((i) => (
                  <text
                    key={i}
                    x={xAt(i)}
                    y={plotH + 18}
                    textAnchor={i === n - 1 ? "end" : i === 0 ? "start" : "middle"}
                    className="fill-ink-2 text-[11px]"
                  >
                    {formatDay(history[i]!.day)}
                  </text>
                ))}
              </motion.g>
            </g>

            {verdict?.normalBani != null && (
              <g pointerEvents="none">
                <line
                  x1={0}
                  x2={plotW}
                  y1={y(verdict.normalBani)}
                  y2={y(verdict.normalBani)}
                  stroke="var(--c-ink-2)"
                  strokeOpacity={0.7}
                />
                {/* Eticheta directă stă la stânga, departe de punctul de azi și de saltul prețului. */}
                <text
                  x={6}
                  y={y(verdict.normalBani) - 6}
                  textAnchor="start"
                  className="fill-ink-2 text-[11px]"
                  paintOrder="stroke"
                  stroke="var(--c-surface)"
                  strokeWidth={4}
                >
                  Preț normal · {formatMoney(verdict.normalBani, currency)}
                </text>
              </g>
            )}

            {/* Ținta pentru hover și pan: toată zona graficului, nu doar linia (Fitts). */}
            <rect
              x={0}
              y={0}
              width={plotW}
              height={plotH}
              fill="transparent"
              className={pannable ? "cursor-grab touch-pan-y active:cursor-grabbing" : "cursor-crosshair"}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (drag.current = null)}
              onPointerLeave={(e) => e.pointerType === "mouse" && !drag.current && setHover(null)}
            />
          </g>
        </svg>
      )}

      {hovered && hover != null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-36 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: clamp(M.left + pan + xAt(hover), 80, Math.max(80, width - 80)) }}
          role="status"
        >
          <p className="text-ink-2">{formatDayLong(hovered.day)}</p>
          <p className="font-semibold text-ink tabular-nums">
            {hovered.priceBani != null ? formatMoney(hovered.priceBani, currency) : "Fără stoc"}
          </p>
          {hovered.listPriceBani != null && (
            <p className="text-ink-2 tabular-nums">Preț tăiat: {formatMoney(hovered.listPriceBani, currency)}</p>
          )}
        </div>
      )}
    </div>
  );
}
