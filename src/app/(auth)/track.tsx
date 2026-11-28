const lanes = 6;
const laneGap = 22;
const width = 760;
const height = 420;

function stadium(inset: number) {
  const x = inset;
  const y = inset;
  const w = width - inset * 2;
  const h = height - inset * 2;
  const r = h / 2;
  return `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;
}

/** A running track drawn in lane lines, with a lime runner lapping lane three. */
export function Track({ className }: { className?: string }) {
  return (
    <svg viewBox={`-10 -10 ${width + 20} ${height + 20}`} className={className} aria-hidden="true">
      <path d={stadium(lanes * laneGap)} className="fill-ink-2" />
      {Array.from({ length: lanes + 1 }, (_, i) => (
        <path key={i} d={stadium(i * laneGap)} className="fill-none stroke-ink-3" strokeWidth={1.5} />
      ))}
      <path
        d={stadium(2.5 * laneGap)}
        className="animate-lap fill-none stroke-lime"
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray="140 1360"
      />
      {Array.from({ length: lanes }, (_, i) => (
        <text key={i} x={width / 2 - 34} y={height - i * laneGap - 6} className="fill-fog font-mono text-[13px]">
          {i + 1}
        </text>
      ))}
      <line
        x1={width / 2 - 14}
        y1={height - lanes * laneGap}
        x2={width / 2 - 14}
        y2={height}
        className="stroke-chalk/70"
        strokeWidth={3}
      />
    </svg>
  );
}
