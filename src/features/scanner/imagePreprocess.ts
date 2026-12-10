export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Default guide box covering a centered horizontal LCD strip in the camera frame.
 */
export const DEFAULT_GUIDE_RECT: NormalizedRect = {
  x: 0.1,
  y: 0.36,
  width: 0.8,
  height: 0.22,
};

/**
 * Computes the exact source rectangle in video pixel coordinates corresponding to
 * an onscreen guide box over an `object-fit: cover` <video> element, with optional digital zoom.
 */
export function computeCoverCropRect(
  videoWidth: number,
  videoHeight: number,
  videoClientRect: { left: number; top: number; width: number; height: number },
  guideClientRect: { left: number; top: number; width: number; height: number },
  zoomFactor = 1
): PixelRect {
  if (
    videoWidth <= 0 ||
    videoHeight <= 0 ||
    videoClientRect.width <= 0 ||
    videoClientRect.height <= 0
  ) {
    return {
      sx: Math.round(videoWidth * DEFAULT_GUIDE_RECT.x),
      sy: Math.round(videoHeight * DEFAULT_GUIDE_RECT.y),
      sw: Math.max(1, Math.round(videoWidth * DEFAULT_GUIDE_RECT.width)),
      sh: Math.max(1, Math.round(videoHeight * DEFAULT_GUIDE_RECT.height)),
    };
  }

  // `object-fit: cover` scales uniformly by max(scaleX, scaleY) and centers overflow
  const scale = Math.max(
    videoClientRect.width / videoWidth,
    videoClientRect.height / videoHeight
  );
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (renderedWidth - videoClientRect.width) / 2;
  const offsetY = (renderedHeight - videoClientRect.height) / 2;

  const relLeft = guideClientRect.left - videoClientRect.left + offsetX;
  const relTop = guideClientRect.top - videoClientRect.top + offsetY;

  let sx = relLeft / scale;
  let sy = relTop / scale;
  let sw = guideClientRect.width / scale;
  let sh = guideClientRect.height / scale;

  // Apply centered zoom crop if requested (> 1)
  const safeZoom = Math.max(1, zoomFactor);
  if (safeZoom > 1) {
    const newW = sw / safeZoom;
    const newH = sh / safeZoom;
    sx += (sw - newW) / 2;
    sy += (sh - newH) / 2;
    sw = newW;
    sh = newH;
  }

  const clampedSx = Math.max(0, Math.min(videoWidth - 1, Math.round(sx)));
  const clampedSy = Math.max(0, Math.min(videoHeight - 1, Math.round(sy)));
  const clampedSw = Math.max(1, Math.min(videoWidth - clampedSx, Math.round(sw)));
  const clampedSh = Math.max(1, Math.min(videoHeight - clampedSy, Math.round(sh)));

  return { sx: clampedSx, sy: clampedSy, sw: clampedSw, sh: clampedSh };
}

/**
 * Converts RGBA ImageData in-place to high-contrast grayscale suitable for 7-segment LCD OCR.
 * Stretches luminance range between 3rd and 97th percentiles and boosts contrast.
 */
export function applyGrayscaleAndContrast(
  imageData: ImageData,
  contrastFactor = 1.65
): ImageData {
  const { data } = imageData;
  const pixelCount = data.length / 4;
  if (pixelCount === 0) return imageData;

  const luminances = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const lum = Math.round(
      0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
    );
    luminances[i] = lum;
    hist[lum]++;
  }

  const lowTarget = Math.floor(pixelCount * 0.03);
  const highTarget = Math.floor(pixelCount * 0.97);
  let cumulative = 0;
  let minLum = 0;
  let maxLum = 255;

  for (let l = 0; l < 256; l++) {
    cumulative += hist[l];
    if (cumulative >= lowTarget) {
      minLum = l;
      break;
    }
  }

  cumulative = 0;
  for (let l = 255; l >= 0; l--) {
    cumulative += hist[l];
    if (cumulative >= pixelCount - highTarget) {
      maxLum = l;
      break;
    }
  }

  const span = Math.max(1, maxLum - minLum);

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    let v = ((luminances[i] - minLum) / span) * 255;
    v = (v - 128) * contrastFactor + 128;
    const clamped = Math.max(0, Math.min(255, Math.round(v)));
    data[idx] = clamped;
    data[idx + 1] = clamped;
    data[idx + 2] = clamped;
    data[idx + 3] = 255;
  }

  return imageData;
}

/**
 * Captures the guide-box region from a live video element into an in-memory canvas,
 * crops accurately, converts to grayscale, and boosts contrast.
 * Never writes files, downloads, or persists anything.
 */
export function captureAndPreprocessVideoRegion(
  video: HTMLVideoElement,
  targetCanvas: HTMLCanvasElement,
  guideElement: HTMLElement | null = null,
  digitalZoom = 1
): boolean {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;

  let crop: PixelRect;
  if (guideElement) {
    crop = computeCoverCropRect(
      vw,
      vh,
      video.getBoundingClientRect(),
      guideElement.getBoundingClientRect(),
      digitalZoom
    );
  } else {
    crop = {
      sx: Math.max(0, Math.round(vw * DEFAULT_GUIDE_RECT.x)),
      sy: Math.max(0, Math.round(vh * DEFAULT_GUIDE_RECT.y)),
      sw: Math.max(1, Math.round(vw * DEFAULT_GUIDE_RECT.width)),
      sh: Math.max(1, Math.round(vh * DEFAULT_GUIDE_RECT.height)),
    };
  }

  const scale = crop.sw < 560 ? Math.min(2.2, 560 / crop.sw) : 1;
  const outW = Math.round(crop.sw * scale);
  const outH = Math.round(crop.sh * scale);

  targetCanvas.width = outW;
  targetCanvas.height = outH;

  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outW, outH);
  const imgData = ctx.getImageData(0, 0, outW, outH);
  applyGrayscaleAndContrast(imgData);
  ctx.putImageData(imgData, 0, 0);
  return true;
}

/**
 * Scrubs canvas image buffers from memory for strict privacy cleanup.
 */
export function clearCanvasMemory(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  try {
    const ctx = canvas.getContext('2d');
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  } catch {
    // Non-DOM or mock environments without 2D canvas context
  }
  canvas.width = 0;
  canvas.height = 0;
}
