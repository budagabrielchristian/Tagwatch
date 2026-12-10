import { curveStepAfter, line } from "d3-shape";
import { useMemo } from "react";

interface SparklineProps {
  values: Array<number | null>;
  width?: number;
  height?: number;
  /** Culoarea punctului curent (de regulă, cea a verdictului). */
  dotColor?: string;
}

/**
 * Ultimele 30 de zile, în gri, cu prețul de azi în negru. Linia e în trepte, pentru că un preț
 * rămâne valabil până se schimbă. Golurile sunt zile fără stoc.
 */
export function Sparkline({ values, width = 88, height = 28, dotColor = "var(--c-ink)" }: SparklineProps) {
  const geo = useMemo(() => {
    const nums = values.filter((v): v is number => v != null);
    if (nums.length < 2) return null;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const pad = 4;
    const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = (v: number) =>
      max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - pad * 2);
    const path = line<number | null>()
      .defined((v) => v != null)
      .x((_v, i) => x(i))
      .y((v) => y(v!))
      .curve(curveStepAfter)(values);
    const lastIdx = values.length - 1;
    const last = values[lastIdx];
    return { path, dot: last != null ? { cx: x(lastIdx), cy: y(last) } : null };
  }, [values, width, height]);

  if (!geo) return <span className="block" style={{ width, height }} aria-hidden="true" />;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="overflow-visible">
      <path d={geo.path ?? ""} fill="none" stroke="var(--c-ink-2)" strokeOpacity={0.55} strokeWidth={1.5} strokeLinejoin="round" />
      {geo.dot && (
        <circle cx={geo.dot.cx} cy={geo.dot.cy} r={3} fill={dotColor} stroke="var(--c-surface)" strokeWidth={2} />
      )}
    </svg>
  );
}
