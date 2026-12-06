import { useId } from "react";

/** Өлзий хээ, the endless knot, as one geometric stroke (docs/02 §2). Used sparingly. */
export function Olzii({
  size = 96,
  turning = false,
  className = "",
}: {
  size?: number;
  turning?: boolean;
  className?: string;
}) {
  const knotId = `knot-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      className={`olzii ${turning ? "is-turning" : ""} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <g id={knotId}>
          <rect x="30" y="30" width="40" height="40" />
          <path d="M30 43.3h40M30 56.7h40M43.3 30v40M56.7 30v40" />
          <path d="M30 37 A 9 9 0 1 1 37 30 M63 30 A 9 9 0 1 1 70 37 M70 63 A 9 9 0 1 1 63 70 M37 70 A 9 9 0 1 1 30 63" />
        </g>
      </defs>
      <g transform="rotate(45 50 50)">
        <use href={`#${knotId}`} className="band" />
        <use href={`#${knotId}`} className="core" />
      </g>
    </svg>
  );
}
