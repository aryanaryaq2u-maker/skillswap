export interface CropViewportParams {
  imageWidth: number;
  imageHeight: number;
  viewportSize: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotationDeg?: number;
}

export interface CropDrawResult {
  baseScale: number;
  drawWidth: number;
  drawHeight: number;
  clampedOffsetX: number;
  clampedOffsetY: number;
}

/**
 * Computes cover-fit dimensions and clamped pan offsets for a square crop viewport.
 * At zoom=1, the shorter dimension fits the viewportSize exactly.
 */
export function computeCropDrawParams(params: CropViewportParams): CropDrawResult {
  const rotation = (((params.rotationDeg ?? 0) % 360) + 360) % 360;
  const swapped = rotation === 90 || rotation === 270;
  const effWidth = Math.max(1, swapped ? params.imageHeight : params.imageWidth);
  const effHeight = Math.max(1, swapped ? params.imageWidth : params.imageHeight);
  const viewport = Math.max(1, params.viewportSize);
  const zoom = Math.min(3, Math.max(1, params.zoom));

  const baseScale = Math.max(viewport / effWidth, viewport / effHeight);
  const drawWidth = effWidth * baseScale * zoom;
  const drawHeight = effHeight * baseScale * zoom;

  const maxPanX = Math.max(0, (drawWidth - viewport) / 2);
  const maxPanY = Math.max(0, (drawHeight - viewport) / 2);

  const clampedOffsetX = Math.max(-maxPanX, Math.min(maxPanX, params.offsetX));
  const clampedOffsetY = Math.max(-maxPanY, Math.min(maxPanY, params.offsetY));

  return {
    baseScale,
    drawWidth,
    drawHeight,
    clampedOffsetX,
    clampedOffsetY,
  };
}
