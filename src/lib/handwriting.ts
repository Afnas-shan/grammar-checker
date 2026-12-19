/**
 * Handwriting scan helpers.
 *
 * Microsoft's TrOCR model (microsoft/trocr-small-handwritten, MIT) reads
 * ONE line of English handwriting at a time, so a photo with several lines
 * is split into line images first. This file holds the pure line-finding
 * logic (horizontal projection profile) so it can be unit-tested; the
 * canvas work lives in ScanTab.
 */

export interface LineBand {
  /** First row (inclusive) of the band. */
  top: number;
  /** Last row (exclusive) of the band. */
  bottom: number;
}

/**
 * Find text-line bands from per-row ink pixel counts.
 *
 * Rows with ink form bands; small vertical gaps (between the dots of an
 * "i" and its body, or inside tall letters) are bridged, and tiny noise
 * bands are dropped. Returns bands top-to-bottom.
 */
export function findLineBands(
  rowInk: ArrayLike<number>,
  options: { minInkPerRow?: number; maxGap?: number; minBandHeight?: number } = {},
): LineBand[] {
  const minInkPerRow = options.minInkPerRow ?? 2;
  const maxGap = options.maxGap ?? 6;
  const minBandHeight = options.minBandHeight ?? 8;

  const raw: LineBand[] = [];
  let start = -1;
  let gap = 0;
  for (let y = 0; y < rowInk.length; y += 1) {
    if (rowInk[y] >= minInkPerRow) {
      if (start === -1) start = y;
      gap = 0;
    } else if (start !== -1) {
      gap += 1;
      if (gap > maxGap) {
        raw.push({ top: start, bottom: y - gap + 1 });
        start = -1;
        gap = 0;
      }
    }
  }
  if (start !== -1) raw.push({ top: start, bottom: rowInk.length - gap });

  // Drop specks, then merge bands that are very close together relative to
  // their height (e.g. a dotted "i" row separated from the main line).
  const bands = raw.filter((band) => band.bottom - band.top >= minBandHeight);
  const merged: LineBand[] = [];
  for (const band of bands) {
    const prev = merged[merged.length - 1];
    if (prev) {
      const gapBetween = band.top - prev.bottom;
      const typicalHeight = Math.min(prev.bottom - prev.top, band.bottom - band.top);
      if (gapBetween <= Math.max(4, typicalHeight * 0.35)) {
        prev.bottom = band.bottom;
        continue;
      }
    }
    merged.push({ ...band });
  }
  return merged;
}
