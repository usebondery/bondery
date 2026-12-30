import type { ReactElement } from "react";

interface BustProps {
  className?: string;
  fill?: string;
  /** Radius of the head. The shoulders follow from it. */
  radius: number;
  top: number;
  x: number;
}

/** Head and shoulders. `x` is the middle and `top` is the top of the head. */
function Bust({ className, fill, radius, top, x }: BustProps): ReactElement {
  const left = x - radius * 1.75;
  const right = x + radius * 1.75;
  const neck = top + radius * 2.35;
  const curve = neck + radius * 0.5;
  const bottom = neck + radius * 1.75 - 3;

  return (
    <g className={className} fill={fill}>
      <circle cx={x} cy={top + radius} r={radius} />
      <path
        d={`M${left} ${bottom}C${left} ${curve} ${x - radius} ${neck} ${x} ${neck}S${right} ${curve} ${right} ${bottom}a3 3 0 0 1-3 3H${left + 3}a3 3 0 0 1-3-3z`}
      />
    </g>
  );
}

export { Bust };
