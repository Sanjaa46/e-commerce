import type { ImageLoaderProps } from "next/image";
import { renditionPath } from "./renditions";

/**
 * next/image loader (next.config.ts `images.loaderFile`): product pictures come from the
 * WebP renditions made at build time; anything else is served as it is. Next's own
 * resizer is not used — see docs/DECISIONS.md D-019 for why.
 */
export default function imageLoader({ src, width }: ImageLoaderProps): string {
  return renditionPath(src, width) ?? src;
}
