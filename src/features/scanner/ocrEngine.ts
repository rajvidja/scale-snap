import { createWorker, PSM, type Worker } from 'tesseract.js';
import type { WeightUnit } from '../../data/db';
import { parseScaleReading, type ParsedScaleReading, type ScanReadingType } from './ocrParser';

type OcrModel = 'ssd_int' | 'eng';

let activeWorker: Worker | null = null;
let activeModel: OcrModel | null = null;
let workerInitPromise: Promise<Worker> | null = null;

async function getOcrWorker(model: OcrModel): Promise<Worker> {
  if (activeWorker && activeModel === model) {
    return activeWorker;
  }

  if (workerInitPromise) {
    const existing = await workerInitPromise;
    if (activeModel === model) return existing;
  }

  if (activeWorker) {
    await activeWorker.terminate();
    activeWorker = null;
    activeModel = null;
  }

  workerInitPromise = (async () => {
    const worker = await createWorker(model, 1, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract',
      langPath: '/tesseract/lang',
      workerBlobURL: false,
    });
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789.',
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
    });
    activeWorker = worker;
    activeModel = model;
    return worker;
  })();

  try {
    return await workerInitPromise;
  } finally {
    workerInitPromise = null;
  }
}

/**
 * Runs offline on-device OCR against an in-memory canvas using the 7-segment LCD model (`ssd_int`).
 * On manual capture (`allowFallback = true`), falls back to `eng` if `ssd_int` finds no valid reading
 * (useful for sans-serif LED smart scales).
 */
export async function recognizeScaleCanvas(
  canvas: HTMLCanvasElement,
  type: ScanReadingType,
  unit: WeightUnit,
  allowFallback = false
): Promise<{ reading: ParsedScaleReading | null; rawText: string }> {
  const primaryWorker = await getOcrWorker('ssd_int');
  const primaryResult = await primaryWorker.recognize(canvas);
  const primaryText = primaryResult.data.text ?? '';
  const parsedPrimary = parseScaleReading(primaryText, type, unit);
  if (parsedPrimary || !allowFallback) {
    return { reading: parsedPrimary, rawText: primaryText };
  }

  const fallbackWorker = await getOcrWorker('eng');
  const fallbackResult = await fallbackWorker.recognize(canvas);
  const fallbackText = fallbackResult.data.text ?? '';
  const parsedFallback = parseScaleReading(fallbackText, type, unit);
  return {
    reading: parsedFallback,
    rawText: parsedFallback ? fallbackText : primaryText || fallbackText,
  };
}

export async function preloadOcrWorker(): Promise<void> {
  await getOcrWorker('ssd_int');
}

export async function terminateOcrWorker(): Promise<void> {
  if (activeWorker) {
    await activeWorker.terminate();
    activeWorker = null;
    activeModel = null;
  }
}
