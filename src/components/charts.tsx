import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/*
 * Hand-rolled SVG charts. Colors validated for CVD separation and 3:1 contrast on the
 * dark surface (#0e0c26). Every chart has hover/focus tooltips and a table view.
 */
export const SERIES = { paid: '#338ced', outstanding: '#e76624', single: '#818cf8' } as const;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry?.contentRect.width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round "nice" upper bound for an axis. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** SVG path for a bar with only its data end rounded (4px), anchored square to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r: number, horizontal = false) {
  if (w <= 0 || h <= 0) return '';
  if (horizontal) {
    const rr = Math.min(r, h / 2, w);
    return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`;
  }
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 min-w-36 -translate-x-1/2 -translate-y-full rounded-lg border border-white/10 bg-ink-800 px-3 py-2 text-xs text-indigo-50 shadow-xl"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      {tip.content}
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  legend,
  table,
  children,
}: {
  title: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
  table: { head: string[]; rows: (string | number)[][] };
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="card flex h-full flex-col p-4 sm:p-5" aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={id} className="font-semibold text-white">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-indigo-300/70">{subtitle}</p>}
        </div>
        {legend && (
          <ul className="flex flex-wrap gap-3 text-xs text-indigo-100" aria-label="Legend">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: l.color }} />
                {l.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex-1">{children}</div>
      <details className="mt-3 text-xs text-indigo-200/80">
        <summary className="cursor-pointer select-none rounded text-indigo-300 hover:text-white">Show as table</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-indigo-300/70">
              <tr>
                {table.head.map((h, i) => (
                  <th key={h} scope="col" className={`py-1 pr-3 font-medium ${i ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-white/5">
                  {r.map((c, j) => (
                    <td key={j} className={`py-1 pr-3 ${j ? 'text-right' : ''}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/* ---------- vertical stacked bars (e.g. revenue by month) ---------- */

export interface StackDatum {
  label: string;
  /** values in the same order as `series` */
  values: number[];
}

export function StackedBars({
  data,
  series,
  format,
  formatAxis,
  height = 220,
  ariaLabel,
}: {
  data: StackDatum[];
  series: { label: string; color: string }[];
  format: (n: number) => string;
  formatAxis: (n: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const m = { top: 10, right: 4, bottom: 22, left: 44 };
  const w = Math.max(0, width - m.left - m.right);
  const h = height - m.top - m.bottom;
  const max = niceMax(Math.max(0, ...data.map((d) => d.values.reduce((a, b) => a + b, 0))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = data.length ? w / data.length : 0;
  const barW = Math.max(4, Math.min(36, band * 0.62));
  const showEvery = band < 30 ? 2 : 1;
  const y = (v: number) => h - (v / max) * h;

  const show = (i: number, d: StackDatum) => {
    setActive(i);
    setTip({
      x: m.left + band * i + band / 2,
      y: m.top + y(d.values.reduce((a, b) => a + b, 0)),
      content: (
        <>
          <p className="mb-1 font-semibold">{d.label}</p>
          {series.map((s, si) => (
            <p key={s.label} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-sm" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tabular-nums">{format(d.values[si] ?? 0)}</span>
            </p>
          ))}
        </>
      ),
    });
  };
  const hide = () => {
    setActive(null);
    setTip(null);
  };

  return (
    <div ref={ref} className="relative" onMouseLeave={hide}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={ariaLabel} className="block overflow-visible">
          <g transform={`translate(${m.left},${m.top})`}>
            {ticks.map((t) => (
              <g key={t} transform={`translate(0,${y(t)})`}>
                <line x2={w} stroke="rgb(255 255 255 / 0.07)" />
                <text x={-8} dy="0.32em" textAnchor="end" className="fill-indigo-300/60 text-[10px] tabular-nums">
                  {formatAxis(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = band * i + (band - barW) / 2;
              let acc = 0;
              const total = d.values.reduce((a, b) => a + b, 0);
              const nonZero = d.values.map((v, si) => (v > 0 ? si : -1)).filter((si) => si >= 0);
              const topIndex = nonZero[nonZero.length - 1];
              return (
                <g
                  key={d.label}
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.label}: ${series.map((s, si) => `${s.label} ${format(d.values[si] ?? 0)}`).join(', ')}`}
                  onMouseEnter={() => show(i, d)}
                  onFocus={() => show(i, d)}
                  onBlur={hide}
                  className="cursor-default outline-none"
                >
                  {/* oversized hit target */}
                  <rect x={band * i} y={0} width={band} height={h} fill="transparent" />
                  {active === i && <rect x={band * i + 1} y={0} width={band - 2} height={h} rx={4} fill="rgb(255 255 255 / 0.04)" />}
                  {d.values.map((v, si) => {
                    if (v <= 0) return null;
                    const top = y(acc + v);
                    const bh = y(acc) - top;
                    acc += v;
                    // 2px surface gap between stacked segments
                    const gap = si === topIndex ? 0 : 1;
                    return si === topIndex ? (
                      <path key={si} d={barPath(x, top, barW, bh, 4)} fill={series[si]?.color} />
                    ) : (
                      <rect key={si} x={x} y={top + gap} width={barW} height={Math.max(0, bh - gap * 2)} fill={series[si]?.color} />
                    );
                  })}
                  {total === 0 && <line x1={x} x2={x + barW} y1={h} y2={h} stroke="rgb(255 255 255 / 0.15)" strokeWidth={2} />}
                  {i % showEvery === 0 && (
                    <text x={band * i + band / 2} y={h + 15} textAnchor="middle" className="fill-indigo-300/70 text-[10px]">
                      {d.label}
                    </text>
                  )}
                </g>
              );
            })}
            <line x2={w} y1={h} y2={h} stroke="rgb(255 255 255 / 0.2)" />
          </g>
        </svg>
      )}
      <Tooltip tip={tip} />
    </div>
  );
}

/* ---------- horizontal bars (ranked categories) ---------- */

export function HBars({
  data,
  color,
  format,
  reference,
  ariaLabel,
  tooltip,
}: {
  data: { label: string; value: number; note?: string }[];
  color: string;
  format: (n: number) => string;
  reference?: { value: number; label: string };
  ariaLabel: string;
  tooltip?: (d: { label: string; value: number; note?: string }) => ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const row = 30;
  const labelW = Math.min(132, Math.max(84, width * 0.32));
  const valueW = 64;
  const m = { top: reference ? 18 : 4, bottom: 4 };
  const w = Math.max(0, width - labelW - valueW);
  const h = data.length * row;
  const max = Math.max(1, ...data.map((d) => d.value), reference?.value ?? 0);
  const x = (v: number) => (v / max) * w;

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setTip(null)}>
      {width > 0 && (
        <svg width={width} height={h + m.top + m.bottom} role="group" aria-label={ariaLabel} className="block overflow-visible">
          <g transform={`translate(${labelW},${m.top})`}>
            {data.map((d, i) => {
              const show = () =>
                setTip({
                  x: labelW + Math.min(x(d.value), w) / 2,
                  y: m.top + i * row + 4,
                  content: tooltip ? tooltip(d) : (
                    <>
                      <p className="font-semibold">{d.label}</p>
                      <p className="tabular-nums">{format(d.value)}</p>
                    </>
                  ),
                });
              return (
                <g
                  key={d.label}
                  transform={`translate(0,${i * row})`}
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.label}: ${format(d.value)}${d.note ? `, ${d.note}` : ''}`}
                  onMouseEnter={show}
                  onFocus={show}
                  onBlur={() => setTip(null)}
                  className="group cursor-default outline-none"
                >
                  <rect x={-labelW} y={0} width={width} height={row} fill="transparent" className="group-hover:fill-white/[0.03] group-focus:fill-white/[0.05]" />
                  <text x={-10} y={row / 2} dy="0.32em" textAnchor="end" className="fill-indigo-100 text-[12px]">
                    {d.label.length > 18 ? `${d.label.slice(0, 17)}…` : d.label}
                  </text>
                  <path d={barPath(0, 7, Math.max(2, x(d.value)), row - 14, 4, true)} fill={color} />
                  <text x={x(d.value) + 6} y={row / 2} dy="0.32em" className="fill-indigo-200 text-[11px] tabular-nums">
                    {format(d.value)}
                  </text>
                </g>
              );
            })}
            {reference && reference.value > 0 && (
              <g aria-hidden="true">
                <line x1={x(reference.value)} x2={x(reference.value)} y1={-6} y2={h} stroke="rgb(255 255 255 / 0.55)" strokeDasharray="3 3" />
                <text x={x(reference.value)} y={-8} textAnchor="middle" className="fill-indigo-200 text-[10px]">
                  {reference.label}
                </text>
              </g>
            )}
          </g>
        </svg>
      )}
      <Tooltip tip={tip} />
    </div>
  );
}
