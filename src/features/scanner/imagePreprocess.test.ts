import { describe, expect, it } from 'vitest';
import {
  applyGrayscaleAndContrast,
  clearCanvasMemory,
  computeCoverCropRect,
} from './imagePreprocess';

describe('imagePreprocess', () => {
  it('converts color pixels to high-contrast grayscale', () => {
    const data = new Uint8ClampedArray([
      240, 240, 240, 255,
      20, 30, 40, 255,
      128, 128, 128, 255,
    ]);
    const mockImageData = { data, width: 3, height: 1 } as unknown as ImageData;

    applyGrayscaleAndContrast(mockImageData, 1.6);

    expect(data[0]).toBe(data[1]);
    expect(data[1]).toBe(data[2]);
    expect(data[4]).toBe(data[5]);
    expect(data[5]).toBe(data[6]);

    expect(data[0]).toBeGreaterThan(200);
    expect(data[4]).toBeLessThan(60);
  });

  it('computes object-fit cover crop accurately on tall phone viewports', () => {
    // 1280x720 video displayed full-screen on a 390x844 portrait phone
    const crop = computeCoverCropRect(
      1280,
      720,
      { left: 0, top: 0, width: 390, height: 844 },
      { left: 39, top: 320, width: 312, height: 140 },
      1
    );

    expect(crop.sx).toBeGreaterThan(300);
    expect(crop.sw).toBeLessThan(400);
    expect(crop.sy).toBeGreaterThan(200);
    expect(crop.sh).toBeLessThan(200);

    // 2x digital zoom halves the crop region around center
    const zoomed = computeCoverCropRect(
      1280,
      720,
      { left: 0, top: 0, width: 390, height: 844 },
      { left: 39, top: 320, width: 312, height: 140 },
      2
    );
    expect(zoomed.sw).toBeCloseTo(crop.sw / 2, -1);
    expect(zoomed.sh).toBeCloseTo(crop.sh / 2, -1);
  });

  it('zeros dimensions when clearing canvas memory', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 120;
    clearCanvasMemory(canvas);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });
});
