import { RotateCw, RotateCcw, ZoomIn, ZoomOut, X, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { sanitizePhotoUrl } from '../utils/activityHelpers';
import { computeCropDrawParams } from '../utils/imageCrop';

interface ImageCropModalProps {
  imageSrc: string;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

const VIEWPORT_SIZE = 240;
const EXPORT_SIZE = 256;

export function ImageCropModal({ imageSrc, onCancel, onApply }: ImageCropModalProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const [imgSize, setImgSize] = useState<{ width: number; height: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setImgSize(null);
    setLoadError(null);
    setZoom(1);
    setRotationDeg(0);
    setOffsetX(0);
    setOffsetY(0);
  }, [imageSrc]);

  const cropParams = imgSize
    ? computeCropDrawParams({
        imageWidth: imgSize.width,
        imageHeight: imgSize.height,
        viewportSize: VIEWPORT_SIZE,
        zoom,
        offsetX,
        offsetY,
        rotationDeg,
      })
    : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropParams) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: cropParams.clampedOffsetX,
      originOffsetY: cropParams.clampedOffsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !imgSize) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const clamped = computeCropDrawParams({
      imageWidth: imgSize.width,
      imageHeight: imgSize.height,
      viewportSize: VIEWPORT_SIZE,
      zoom,
      offsetX: drag.originOffsetX + dx,
      offsetY: drag.originOffsetY + dy,
      rotationDeg,
    });
    setOffsetX(clamped.clampedOffsetX);
    setOffsetY(clamped.clampedOffsetY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    if (imgSize) {
      const clamped = computeCropDrawParams({
        imageWidth: imgSize.width,
        imageHeight: imgSize.height,
        viewportSize: VIEWPORT_SIZE,
        zoom: clampedZoom,
        offsetX,
        offsetY,
        rotationDeg,
      });
      setOffsetX(clamped.clampedOffsetX);
      setOffsetY(clamped.clampedOffsetY);
    }
  };

  const handleRotate = () => {
    const nextRot = (rotationDeg + 90) % 360;
    setRotationDeg(nextRot);
    if (imgSize) {
      const clamped = computeCropDrawParams({
        imageWidth: imgSize.width,
        imageHeight: imgSize.height,
        viewportSize: VIEWPORT_SIZE,
        zoom,
        offsetX,
        offsetY,
        rotationDeg: nextRot,
      });
      setOffsetX(clamped.clampedOffsetX);
      setOffsetY(clamped.clampedOffsetY);
    }
  };

  const handleReset = () => {
    setZoom(1);
    setRotationDeg(0);
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !imgSize || !cropParams) return;
    setApplying(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoadError('Canvas cropping is unavailable in this browser.');
        return;
      }

      const ratio = EXPORT_SIZE / VIEWPORT_SIZE;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

      ctx.save();
      ctx.translate(
        EXPORT_SIZE / 2 + cropParams.clampedOffsetX * ratio,
        EXPORT_SIZE / 2 + cropParams.clampedOffsetY * ratio
      );
      ctx.rotate((rotationDeg * Math.PI) / 180);

      const unrotatedW = imgSize.width * cropParams.baseScale * zoom * ratio;
      const unrotatedH = imgSize.height * cropParams.baseScale * zoom * ratio;
      ctx.drawImage(img, -unrotatedW / 2, -unrotatedH / 2, unrotatedW, unrotatedH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const safe = sanitizePhotoUrl(dataUrl);
      if (!safe) {
        setLoadError('Cropped image exceeded size limit. Please try zooming or another photo.');
        return;
      }
      onApply(safe);
    } catch {
      setLoadError('Could not crop that image. Please try another file.');
    } finally {
      setApplying(false);
    }
  };

  const unrotatedDrawW = imgSize && cropParams ? imgSize.width * cropParams.baseScale * zoom : 0;
  const unrotatedDrawH = imgSize && cropParams ? imgSize.height * cropParams.baseScale * zoom : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-modal-title"
      data-testid="image-crop-modal"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121833] p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="crop-modal-title" className="font-display text-base sm:text-lg font-bold text-white">
              Crop Profile Picture
            </h2>
            <p className="text-xs text-slate-400">
              Drag to reposition and adjust zoom to frame your avatar.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0D132B] text-slate-300 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Square Crop Stage */}
        <div className="flex flex-col items-center gap-3">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            data-testid="crop-viewport"
            className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#090D1E] touch-none select-none cursor-grab active:cursor-grabbing"
            style={{ width: `${VIEWPORT_SIZE}px`, height: `${VIEWPORT_SIZE}px` }}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setImgSize({
                  width: target.naturalWidth || 256,
                  height: target.naturalHeight || 256,
                });
              }}
              onError={() => setLoadError('Could not load this image for cropping.')}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={
                cropParams && imgSize
                  ? {
                      width: `${unrotatedDrawW}px`,
                      height: `${unrotatedDrawH}px`,
                      transform: `translate(calc(-50% + ${cropParams.clampedOffsetX}px), calc(-50% + ${cropParams.clampedOffsetY}px)) rotate(${rotationDeg}deg)`,
                    }
                  : { opacity: 0 }
              }
            />

            {/* Circular Avatar Mask Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 rounded-full ring-2 ring-violet-400 shadow-[0_0_0_9999px_rgba(9,13,30,0.68)]"
            />
          </div>

          {loadError && (
            <p role="alert" className="text-xs text-amber-300 text-center">
              {loadError}
            </p>
          )}
        </div>

        {/* Zoom + Rotate Controls */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0D132B] p-3.5 space-y-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              aria-label="Zoom out"
              disabled={zoom <= 1}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090D1E] text-slate-300 hover:text-white disabled:opacity-40"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>

            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Zoom level"
              data-testid="crop-zoom-slider"
              className="flex-1 accent-violet-500 cursor-pointer"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              aria-label="Zoom in"
              disabled={zoom >= 3}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090D1E] text-slate-300 hover:text-white disabled:opacity-40"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRotate}
                data-testid="crop-rotate-btn"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#090D1E] px-3 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:text-white transition-colors"
              >
                <RotateCw className="h-3.5 w-3.5 text-violet-300" />
                <span>Rotate 90°</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                data-testid="crop-reset-btn"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#090D1E] px-3 text-xs font-medium text-slate-300 hover:text-white transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[42px] rounded-full border border-white/15 bg-[#0D132B] px-4 text-sm font-semibold text-slate-200 hover:border-white/30 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!imgSize || applying || Boolean(loadError)}
            data-testid="apply-crop-btn"
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 transition-all"
          >
            <Check className="h-4 w-4" />
            <span>{applying ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
