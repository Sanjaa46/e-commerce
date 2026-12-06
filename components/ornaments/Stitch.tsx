import { useId } from "react";

/** The hand saddle-stitch (docs/02 §2): a slightly irregular dashed path. */
export const STITCH_PATH = "M2 5 C 22 3.6, 42 6.4, 62 4.8 S 102 3.4, 122 5.6 S 152 6.2, 166 4.6";

type Props = {
  /** Sew itself when it enters the viewport (components/ornaments/StitchObserver). */
  sew?: boolean;
  className?: string;
  stretch?: boolean;
};

export function Stitch({ sew = true, className = "", stretch = false }: Props) {
  const maskId = `stitch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      className={`stitch ${className}`}
      viewBox="0 0 168 10"
      preserveAspectRatio={stretch ? "none" : undefined}
      aria-hidden="true"
      focusable="false"
      data-sew={sew ? "" : undefined}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="168" height="10">
          <path d={STITCH_PATH} stroke="#fff" strokeWidth="4" fill="none" className="sew" pathLength={1} />
        </mask>
      </defs>
      <path
        d={STITCH_PATH}
        stroke="currentColor"
        strokeWidth="1.6"
        fill="none"
        strokeDasharray="6 5"
        strokeLinecap="round"
        mask={`url(#${maskId})`}
        vectorEffect={stretch ? "non-scaling-stroke" : undefined}
      />
    </svg>
  );
}
