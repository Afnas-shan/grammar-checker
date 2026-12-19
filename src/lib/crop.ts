/**
 * Pure geometry helpers for "Select part" crop scanning.
 *
 * A selection is stored as fractions (0–1) of the image's natural size,
 * so it maps exactly to pixels no matter how the preview is displayed
 * (including object-contain letterboxing with side/top bars).
 */

export interface Selection {
  /** Left edge, as a fraction of image width (0–1). */
  x: number;
  /** Top edge, as a fraction of image height (0–1). */
  y: number;
  /** Width, as a fraction of image width (0–1). */
  w: number;
  /** Height, as a fraction of image height (0–1). */
  h: number;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Build a selection from two opposite corners, in any drag direction. */
export function selectionFromCorners(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Selection {
  const left = clamp01(Math.min(x1, x2));
  const top = clamp01(Math.min(y1, y2));
  const right = clamp01(Math.max(x1, x2));
  const bottom = clamp01(Math.max(y1, y2));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Convert a point inside a preview box to image fractions, accounting for
 * object-contain letterboxing: the image is centred inside the box with
 * bars on the sides or top/bottom when the aspect ratios differ. Points
 * in the bars clamp to the nearest image edge.
 */
export function displayPointToFraction(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
  naturalWidth: number,
  naturalHeight: number,
): { x: number; y: number } {
  const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
  const contentWidth = naturalWidth * scale;
  const contentHeight = naturalHeight * scale;
  const offsetX = box.left + (box.width - contentWidth) / 2;
  const offsetY = box.top + (box.height - contentHeight) / 2;
  return {
    x: clamp01((clientX - offsetX) / contentWidth),
    y: clamp01((clientY - offsetY) / contentHeight),
  };
}

/** Convert a selection to natural-image pixels, with optional padding. */
export function selectionToPixels(
  selection: Selection,
  naturalWidth: number,
  naturalHeight: number,
  paddingPx = 0,
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.max(
    0,
    Math.floor(selection.x * naturalWidth) - paddingPx,
  );
  const sy = Math.max(
    0,
    Math.floor(selection.y * naturalHeight) - paddingPx,
  );
  const right = Math.min(
    naturalWidth,
    Math.ceil((selection.x + selection.w) * naturalWidth) + paddingPx,
  );
  const bottom = Math.min(
    naturalHeight,
    Math.ceil((selection.y + selection.h) * naturalHeight) + paddingPx,
  );
  return {
    sx,
    sy,
    sw: Math.max(1, right - sx),
    sh: Math.max(1, bottom - sy),
  };
}

/** Move a selection by a fraction delta, keeping it inside the image. */
export function moveSelection(
  selection: Selection,
  dx: number,
  dy: number,
): Selection {
  return {
    ...selection,
    x: Math.min(1 - selection.w, Math.max(0, selection.x + dx)),
    y: Math.min(1 - selection.h, Math.max(0, selection.y + dy)),
  };
}
