"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CopyButton from "./CopyButton";
import { newId } from "@/lib/api-client";
import {
  formatScanText,
  normalizeScanLanguage,
  SCAN_LANGUAGES,
  type ScanMode,
} from "@/lib/scan";
import { findLineBands } from "@/lib/handwriting";
import {
  displayPointToFraction,
  moveSelection,
  selectionFromCorners,
  selectionToPixels,
  type Selection,
} from "@/lib/crop";
import { loadScans, saveScans } from "@/lib/storage";
import { getTextStats } from "@/lib/stats";
import type { SavedScan } from "@/lib/types";

/**
 * Scan tab: fully standalone OCR.
 *
 * Text is read in the browser by the open-source Tesseract.js engine
 * (dynamically imported only when a scan runs). No AI API, no API key, no
 * cost and no limit per scan; the image never leaves the browser. Only the
 * OCR engine + language files download once from the Tesseract.js CDN on
 * first use, then the browser caches them.
 */

const MAX_DIMENSION = 2560;
const REENCODE_ABOVE_BYTES = 6_000_000;
const THUMBNAIL_DIMENSION = 320;
const SUPPORTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const LANGUAGE_STORAGE_KEY = "grammar-checker:scan-language";
const SCAN_TYPE_STORAGE_KEY = "grammar-checker:scan-type";

/**
 * Handwriting mode: Microsoft TrOCR (microsoft/trocr-small-handwritten,
 * MIT) running in the browser via Transformers.js. Both the library and
 * the model (~68 MB quantized, plus the ~22 MB ONNX runtime) download
 * ONLY when a handwriting scan is actually run, then the browser caches
 * them. Printed scans never download any of this.
 */
const TRANSFORMERS_CDN =
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";
const TROCR_MODEL = "Xenova/trocr-small-handwritten";
const TROCR_DOWNLOAD_BYTES = 68_500_000;

type ScanType = "printed" | "handwriting";

interface TrocrModule {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
    backends?: { onnx?: { wasm?: { numThreads?: number } } };
  };
  RawImage: { fromCanvas: (canvas: HTMLCanvasElement) => unknown };
  pipeline: (
    task: string,
    model: string,
    options: Record<string, unknown>,
  ) => Promise<
    (image: unknown) => Promise<
      Array<{ generated_text?: string }> | { generated_text?: string }
    >
  >;
}

type TrocrPipeline = Awaited<ReturnType<TrocrModule["pipeline"]>>;

type OcrWorker = Awaited<
  ReturnType<typeof import("tesseract.js").createWorker>
>;

interface ProcessedImage {
  /** Preview image (original when small enough, else re-encoded). */
  image: string;
  /** Preprocessed image actually fed to the OCR engine. */
  ocrImage: string;
  thumbnail: string;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("read failed"));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

async function loadDrawable(
  file: Blob,
): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return { source: bitmap, width: bitmap.width, height: bitmap.height };
    } catch {
      try {
        const bitmap = await createImageBitmap(file);
        return { source: bitmap, width: bitmap.width, height: bitmap.height };
      } catch {
        /* fall through to <img> decoding */
      }
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("decode failed"));
      img.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawToDataUrl(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxDimension: number,
  quality: number,
): string {
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  // White background so transparent screenshots stay readable as JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Prepare the image for OCR: upscale small images (Tesseract reads bigger
 * text far better), convert to greyscale, stretch contrast, and invert
 * dark-mode screenshots (light text on a dark background) to the dark-on-
 * light form OCR expects. Mild enough not to damage clean screenshots.
 */
function makeOcrImage(
  source: CanvasImageSource,
  width: number,
  height: number,
): string {
  let scale = width < 1600 ? Math.min(2, 1600 / width) : 1;
  const maxDimension = Math.max(width, height) * scale;
  if (maxDimension > 3400) scale *= 3400 / maxDimension;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const pixelCount = canvas.width * canvas.height;
  const grey = new Uint8ClampedArray(pixelCount);
  const histogram = new Uint32Array(256);
  let sum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const value = Math.round(
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2],
    );
    grey[p] = value;
    histogram[value] += 1;
    sum += value;
  }
  const invert = sum / pixelCount < 110;
  // Contrast stretch between the 0.5% and 99.5% brightness points.
  let low = 0;
  let high = 255;
  let seen = 0;
  for (let v = 0; v < 256; v += 1) {
    seen += histogram[v];
    if (seen >= pixelCount * 0.005) {
      low = v;
      break;
    }
  }
  seen = 0;
  for (let v = 255; v >= 0; v -= 1) {
    seen += histogram[v];
    if (seen >= pixelCount * 0.005) {
      high = v;
      break;
    }
  }
  const range = high - low;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    let value = grey[p];
    if (range > 40) {
      value = Math.min(255, Math.max(0, ((value - low) / range) * 255));
    }
    if (invert) value = 255 - value;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png");
}

async function processImage(file: File): Promise<ProcessedImage> {
  const { source, width, height } = await loadDrawable(file);
  if (!width || !height) throw new Error("decode failed");
  // A thumbnail failure must never abort the scan or its history save:
  // the copied text is saved with an empty thumbnail instead.
  let thumbnail = "";
  try {
    thumbnail = drawToDataUrl(source, width, height, THUMBNAIL_DIMENSION, 0.72);
  } catch {
    thumbnail = "";
  }
  const keepOriginal =
    SUPPORTED_TYPES.includes(file.type) &&
    Math.max(width, height) <= MAX_DIMENSION &&
    file.size <= REENCODE_ABOVE_BYTES;
  const image = keepOriginal
    ? await readAsDataUrl(file)
    : drawToDataUrl(source, width, height, MAX_DIMENSION, 0.92);
  const ocrImage = makeOcrImage(source, width, height);
  if (source instanceof ImageBitmap) source.close();
  return { image, ocrImage, thumbnail };
}

/**
 * Split a preprocessed (greyscale, dark-on-light) image into one canvas
 * per handwriting line, using a horizontal projection profile. Falls back
 * to the whole image as a single line when no clear lines are found.
 */
async function segmentHandwritingLines(
  ocrImage: string,
): Promise<{ lines: HTMLCanvasElement[]; truncated: boolean }> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("decode failed"));
    img.src = ocrImage;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rowInk = new Uint32Array(canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    let ink = 0;
    const rowStart = y * canvas.width * 4;
    for (let x = 0; x < canvas.width; x += 1) {
      if (data[rowStart + x * 4] < 180) ink += 1;
    }
    rowInk[y] = ink;
  }
  const bands = findLineBands(rowInk, {
    maxGap: Math.max(4, Math.round(canvas.height * 0.008)),
  });
  if (bands.length <= 1) return { lines: [canvas], truncated: false };

  const maxLines = 30;
  const lines: HTMLCanvasElement[] = [];
  for (const band of bands.slice(0, maxLines)) {
    // Ink bounding box inside this band, so each line is cropped tight.
    let minX = canvas.width;
    let maxX = 0;
    for (let y = band.top; y < band.bottom; y += 1) {
      const rowStart = y * canvas.width * 4;
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[rowStart + x * 4] < 180) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    if (maxX <= minX) continue;
    const padY = Math.round((band.bottom - band.top) * 0.35) + 4;
    const padX = 12;
    const sx = Math.max(0, minX - padX);
    const sy = Math.max(0, band.top - padY);
    const sw = Math.min(canvas.width - sx, maxX - minX + padX * 2);
    const sh = Math.min(canvas.height - sy, band.bottom - band.top + padY * 2);
    // TrOCR likes a reasonably tall line image; upscale short lines.
    const scale = sh < 64 ? Math.min(3, 64 / sh) : 1;
    const line = document.createElement("canvas");
    line.width = Math.max(1, Math.round(sw * scale));
    line.height = Math.max(1, Math.round(sh * scale));
    const lineCtx = line.getContext("2d");
    if (!lineCtx) continue;
    lineCtx.fillStyle = "#ffffff";
    lineCtx.fillRect(0, 0, line.width, line.height);
    lineCtx.imageSmoothingEnabled = true;
    lineCtx.imageSmoothingQuality = "high";
    lineCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, line.width, line.height);
    lines.push(line);
  }
  return {
    lines: lines.length > 0 ? lines : [canvas],
    truncated: bands.length > maxLines,
  };
}

function progressLabel(status: string): string {
  if (status.includes("core")) return "Downloading the free OCR engine (first scan only)…";
  if (status.includes("language") || status.includes("traineddata"))
    return "Downloading language data (first scan only)…";
  if (status.includes("initializ")) return "Starting the OCR engine…";
  if (status.includes("recognizing")) return "Reading all the text…";
  return "Working…";
}

export default function ScanTab({
  active,
  onSendToCheck,
  onSendToRewrite,
}: {
  active: boolean;
  onSendToCheck: (text: string) => void;
  onSendToRewrite: (text: string) => void;
}) {
  const [image, setImage] = useState("");
  const [ocrImage, setOcrImage] = useState("");
  const [thumbnail, setThumbnail] = useState("");
  const [restoredOnly, setRestoredOnly] = useState(false);
  const [mode, setMode] = useState<ScanMode>("exact");
  const [language, setLanguage] = useState("eng+ara");
  const [scanType, setScanType] = useState<ScanType>("printed");
  const [rawText, setRawText] = useState("");
  const [resultText, setResultText] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [currentScanId, setCurrentScanId] = useState<string | null>(null);
  const [scans, setScans] = useState<SavedScan[]>([]);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(
    null,
  );
  const [dragOver, setDragOver] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [imageNatural, setImageNatural] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const scansRef = useRef<SavedScan[]>([]);
  const editTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workerRef = useRef<OcrWorker | null>(null);
  const workerLanguageRef = useRef("");
  const progressHandlerRef = useRef<(status: string, pct: number) => void>(
    () => {},
  );
  const trocrRef = useRef<{ module: TrocrModule; pipe: TrocrPipeline } | null>(
    null,
  );
  const trocrLoadingRef = useRef<Promise<{
    module: TrocrModule;
    pipe: TrocrPipeline;
  }> | null>(null);
  const dragRef = useRef<{
    mode: "new" | "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    orig: Selection | null;
  } | null>(null);

  useEffect(() => {
    const loaded = loadScans();
    scansRef.current = loaded;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScans(loaded);
    try {
      setLanguage(
        normalizeScanLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)),
      );
      if (window.localStorage.getItem(SCAN_TYPE_STORAGE_KEY) === "handwriting") {
        setScanType("handwriting");
      }
    } catch {
      /* keep default */
    }
  }, []);

  // Terminate the OCR worker when this tab is removed from the page.
  useEffect(() => {
    return () => {
      const worker = workerRef.current;
      workerRef.current = null;
      workerLanguageRef.current = "";
      if (worker) void worker.terminate().catch(() => {});
    };
  }, []);

  const persistScans = useCallback((next: SavedScan[]): SavedScan[] => {
    const saved = saveScans(next);
    scansRef.current = saved;
    setScans(saved);
    return saved;
  }, []);

  const getWorker = useCallback(async (lang: string): Promise<OcrWorker> => {
    if (workerRef.current && workerLanguageRef.current === lang) {
      return workerRef.current;
    }
    if (workerRef.current) {
      const old = workerRef.current;
      workerRef.current = null;
      workerLanguageRef.current = "";
      await old.terminate().catch(() => {});
    }
    // Dynamic import: the OCR engine code loads only when Scan is used,
    // so the other tabs stay light. Worker/core/language files come from
    // the pinned Tesseract.js CDN defaults and are cached by the browser.
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker(lang.split("+"), 1, {
      logger: (message) => {
        progressHandlerRef.current(
          message.status,
          Math.round((message.progress ?? 0) * 100),
        );
      },
    });
    await worker.setParameters({
      // PSM.AUTO: fully automatic page segmentation, best for screenshots
      // and photos of pages. Keep the spaces between words as shown.
      tessedit_pageseg_mode: "3" as never,
      preserve_interword_spaces: "1",
    });
    workerRef.current = worker;
    workerLanguageRef.current = lang;
    return worker;
  }, []);

  const runScan = useCallback(
    async (
      imageToScan: string,
      thumb: string,
      scanMode: ScanMode,
      lang: string,
    ) => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setError("");
      setNotice("");
      setConfidence(null);
      setProgress({ label: "Starting the OCR engine…", pct: 0 });
      progressHandlerRef.current = (status, pct) => {
        if (requestRef.current === requestId) {
          setProgress({ label: progressLabel(status), pct });
        }
      };
      try {
        const worker = await getWorker(lang);
        if (requestRef.current !== requestId) return;
        const { data } = await worker.recognize(imageToScan);
        if (requestRef.current !== requestId) return;
        const raw = data.text ?? "";
        const text = formatScanText(raw, scanMode);
        if (!text.trim()) {
          setRawText("");
          setResultText("");
          setCurrentScanId(null);
          setNotice(
            "No readable text was found in this image. Try a clearer, closer photo with good light, and check the language above matches the text.",
          );
          return;
        }
        setRawText(raw);
        setResultText(text);
        setConfidence(
          typeof data.confidence === "number"
            ? Math.round(data.confidence)
            : null,
        );
        const scan: SavedScan = {
          id: newId(),
          createdAt: Date.now(),
          text,
          thumbnail: thumb,
          mode: scanMode,
          kind: "printed",
        };
        setCurrentScanId(scan.id);
        const saved = persistScans([scan, ...scansRef.current]);
        if (!saved.some((s) => s.id === scan.id)) {
          setNotice(
            "Text copied below, but browser storage is full so this scan could not be saved in All Scans.",
          );
        } else if (thumb && !saved.find((s) => s.id === scan.id)?.thumbnail) {
          setNotice(
            "Saved in All Scans without the photo because browser storage is nearly full. The text is saved.",
          );
        }
      } catch {
        if (requestRef.current !== requestId) return;
        setError(
          "Scanning failed. Check your internet connection for the first scan (the free OCR engine downloads once), then try again.",
        );
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setProgress(null);
        }
      }
    },
    [getWorker, persistScans],
  );

  const getTrocr = useCallback(
    async (
      onDownloadProgress: (pct: number) => void,
    ): Promise<{ module: TrocrModule; pipe: TrocrPipeline }> => {
      if (trocrRef.current) return trocrRef.current;
      if (trocrLoadingRef.current) return trocrLoadingRef.current;
      const loading = (async () => {
        // Loaded from the pinned CDN only now — never on page load and
        // never for printed scans — so it costs no bundle or install size.
        const mod = (await import(
          /* webpackIgnore: true */ TRANSFORMERS_CDN
        )) as TrocrModule;
        mod.env.allowLocalModels = false;
        mod.env.useBrowserCache = true;
        try {
          const wasm = mod.env.backends?.onnx?.wasm;
          if (wasm) {
            wasm.numThreads =
              typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
                ? Math.min(4, navigator.hardwareConcurrency || 1)
                : 1;
          }
        } catch {
          /* keep defaults */
        }
        const loadedByFile = new Map<string, number>();
        const pipe = await mod.pipeline("image-to-text", TROCR_MODEL, {
          dtype: "q8",
          progress_callback: (event: {
            status?: string;
            file?: string;
            loaded?: number;
          }) => {
            if (event.file && typeof event.loaded === "number") {
              loadedByFile.set(event.file, event.loaded);
              const total = [...loadedByFile.values()].reduce(
                (sum, value) => sum + value,
                0,
              );
              onDownloadProgress(
                Math.min(99, Math.round((total / TROCR_DOWNLOAD_BYTES) * 100)),
              );
            }
          },
        });
        const ready = { module: mod, pipe };
        trocrRef.current = ready;
        return ready;
      })();
      trocrLoadingRef.current = loading;
      try {
        return await loading;
      } catch (err) {
        trocrLoadingRef.current = null;
        throw err;
      }
    },
    [],
  );

  const runHandwritingScan = useCallback(
    async (imageToScan: string, thumb: string) => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setError("");
      setNotice("");
      setConfidence(null);
      setProgress({
        label: trocrRef.current
          ? "Starting handwriting reader…"
          : "Downloading handwriting model (first time only, about 90 MB)…",
        pct: 0,
      });
      try {
        const { module: mod, pipe } = await getTrocr((pct) => {
          if (requestRef.current === requestId) {
            setProgress({
              label:
                "Downloading handwriting model (first time only, about 90 MB)…",
              pct,
            });
          }
        });
        if (requestRef.current !== requestId) return;
        const { lines, truncated } = await segmentHandwritingLines(imageToScan);
        if (requestRef.current !== requestId) return;
        const texts: string[] = [];
        for (let i = 0; i < lines.length; i += 1) {
          if (requestRef.current !== requestId) return;
          setProgress({
            label: `Reading handwriting — line ${i + 1} of ${lines.length}…`,
            pct: Math.round((i / lines.length) * 100),
          });
          const output = await pipe(mod.RawImage.fromCanvas(lines[i]));
          const lineText = (
            Array.isArray(output) ? output[0]?.generated_text : output?.generated_text
          )?.trim();
          if (lineText) texts.push(lineText);
        }
        if (requestRef.current !== requestId) return;
        const text = formatScanText(texts.join("\n"), "exact");
        if (!text.trim()) {
          setRawText("");
          setResultText("");
          setCurrentScanId(null);
          setNotice(
            "No handwriting could be read. Try one clear English line, big in the photo, with good light.",
          );
          return;
        }
        setRawText(text);
        setResultText(text);
        const scan: SavedScan = {
          id: newId(),
          createdAt: Date.now(),
          text,
          thumbnail: thumb,
          mode: "exact",
          kind: "handwriting",
        };
        setCurrentScanId(scan.id);
        const saved = persistScans([scan, ...scansRef.current]);
        if (truncated) {
          setNotice("Only the first 30 lines were read. Scan the rest in a second photo.");
        } else if (!saved.some((s) => s.id === scan.id)) {
          setNotice(
            "Text copied below, but browser storage is full so this scan could not be saved in All Scans.",
          );
        } else if (thumb && !saved.find((s) => s.id === scan.id)?.thumbnail) {
          setNotice(
            "Saved in All Scans without the photo because browser storage is nearly full. The text is saved.",
          );
        }
      } catch {
        if (requestRef.current !== requestId) return;
        setError(
          "Handwriting scanning failed. The first handwriting scan downloads the model, so check your internet connection and try again — or use Printed / Screenshot mode.",
        );
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setProgress(null);
        }
      }
    },
    [getTrocr, persistScans],
  );

  function cancelScan() {
    requestRef.current += 1;
    const worker = workerRef.current;
    workerRef.current = null;
    workerLanguageRef.current = "";
    if (worker) void worker.terminate().catch(() => {});
    setLoading(false);
    setProgress(null);
    setNotice("Scan cancelled.");
  }

  const handleFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setError("That is not an image. Please choose a photo or screenshot.");
        return;
      }
      if (file.size > 30_000_000) {
        setError("That image is very large. Please choose a smaller one.");
        return;
      }
      const requestId = ++requestRef.current;
      setProcessing(true);
      setError("");
      setNotice("");
      setResultText("");
      setRawText("");
      setConfidence(null);
      setCurrentScanId(null);
      setRestoredOnly(false);
      setSelection(null);
      setImageNatural(null);
      try {
        const processed = await processImage(file);
        // Cleared (or replaced) while preparing: do not bring it back.
        if (requestRef.current !== requestId) return;
        setImage(processed.image);
        setOcrImage(processed.ocrImage);
        setThumbnail(processed.thumbnail);
        setProcessing(false);
        if (scanType === "handwriting") {
          await runHandwritingScan(processed.ocrImage, processed.thumbnail);
        } else {
          await runScan(processed.ocrImage, processed.thumbnail, mode, language);
        }
      } catch {
        if (requestRef.current !== requestId) return;
        setImage("");
        setOcrImage("");
        setThumbnail("");
        setError(
          "This image could not be opened here. Try a screenshot, or a JPEG or PNG photo.",
        );
      } finally {
        setProcessing(false);
      }
    },
    [language, mode, runHandwritingScan, runScan, scanType],
  );

  // Paste an image from the clipboard — only while the Scan tab is open,
  // so pasting in other tabs is never hijacked.
  useEffect(() => {
    if (!active) return;
    function onPaste(event: ClipboardEvent) {
      const file = Array.from(event.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith("image/"),
      );
      if (file) {
        event.preventDefault();
        void handleFile(file);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [active, handleFile]);

  async function pasteFromClipboard() {
    setError("");
    try {
      if (!navigator.clipboard?.read) throw new Error("unsupported");
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await item.getType(type);
          await handleFile(
            new File([blob], "pasted-image", { type: blob.type || type }),
          );
          return;
        }
      }
      setNotice("No image was found in the clipboard. Copy a screenshot first, then tap Paste image.");
    } catch {
      setNotice(
        "Paste is not allowed in this browser. Use Camera or Gallery, or copy an image and paste it on this tab.",
      );
    }
  }

  function changeMode(next: ScanMode) {
    setMode(next);
    // Re-format the raw OCR text locally — no re-scan needed. This replaces
    // any manual edits, so only do it when we still have the raw text.
    if (rawText) {
      const text = formatScanText(rawText, next);
      setResultText(text);
      if (currentScanId) {
        persistScans(
          scansRef.current.map((scan) =>
            scan.id === currentScanId ? { ...scan, text, mode: next } : scan,
          ),
        );
      }
    }
  }

  function changeLanguage(next: string) {
    const lang = normalizeScanLanguage(next);
    setLanguage(lang);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
    // If an image is already loaded, re-scan it in the new language.
    if (ocrImage && !loading && !processing) {
      void runScan(ocrImage, thumbnail, mode, lang);
    }
  }

  function changeScanType(next: ScanType) {
    setScanType(next);
    try {
      window.localStorage.setItem(SCAN_TYPE_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    // Do not auto-scan on switching: handwriting's first scan downloads a
    // large model, so it should only start when the user taps Scan or
    // chooses an image while in that mode.
    if (ocrImage && !busy) {
      setNotice(
        next === "handwriting"
          ? "Handwriting mode ready. Tap Scan text to read this image as handwriting."
          : "Printed mode ready. Tap Scan text to read this image again.",
      );
    }
  }

  function handleResultEdit(value: string) {
    setResultText(value);
    if (!currentScanId) return;
    if (editTimerRef.current) clearTimeout(editTimerRef.current);
    const scanId = currentScanId;
    editTimerRef.current = setTimeout(() => {
      persistScans(
        scansRef.current.map((scan) =>
          scan.id === scanId ? { ...scan, text: value } : scan,
        ),
      );
    }, 600);
  }

  /**
   * Clear the current image and copied text so the user can start fresh.
   * Keeps the chosen scan type, language and Exact/Clean mode, and never
   * touches All Scans history. Any in-flight OCR is cancelled/ignored.
   */
  function clearCurrent() {
    requestRef.current += 1;
    if (editTimerRef.current) {
      clearTimeout(editTimerRef.current);
      editTimerRef.current = null;
    }
    if (loading) {
      const worker = workerRef.current;
      workerRef.current = null;
      workerLanguageRef.current = "";
      if (worker) void worker.terminate().catch(() => {});
    }
    setImage("");
    setOcrImage("");
    setThumbnail("");
    setRestoredOnly(false);
    setResultText("");
    setRawText("");
    setConfidence(null);
    setCurrentScanId(null);
    setError("");
    setNotice("");
    setLoading(false);
    setProgress(null);
    setProcessing(false);
    setDragOver(false);
    setSelection(null);
    setImageNatural(null);
    dragRef.current = null;
    // Reset the file inputs so the same image can be chosen again.
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  }

  /** Pointer position on the preview, as image fractions (letterbox-safe). */
  function previewPoint(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return displayPointToFraction(
      event.clientX,
      event.clientY,
      rect,
      imageNatural?.width ?? rect.width,
      imageNatural?.height ?? rect.height,
    );
  }

  function onSelectionPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (busy || !ocrImage) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = previewPoint(event);
    const handle = (event.target as HTMLElement).dataset.handle;
    if (handle && selection) {
      dragRef.current = {
        mode: handle as "move" | "nw" | "ne" | "sw" | "se",
        startX: point.x,
        startY: point.y,
        orig: selection,
      };
    } else {
      dragRef.current = {
        mode: "new",
        startX: point.x,
        startY: point.y,
        orig: null,
      };
      setSelection(selectionFromCorners(point.x, point.y, point.x, point.y));
    }
  }

  function onSelectionPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    event.preventDefault();
    const point = previewPoint(event);
    if (drag.mode === "new") {
      setSelection(
        selectionFromCorners(drag.startX, drag.startY, point.x, point.y),
      );
    } else if (drag.orig) {
      const orig = drag.orig;
      if (drag.mode === "move") {
        setSelection(
          moveSelection(orig, point.x - drag.startX, point.y - drag.startY),
        );
      } else {
        // Resize: the opposite corner stays fixed.
        const fixedX =
          drag.mode === "nw" || drag.mode === "sw" ? orig.x + orig.w : orig.x;
        const fixedY =
          drag.mode === "nw" || drag.mode === "ne" ? orig.y + orig.h : orig.y;
        setSelection(selectionFromCorners(point.x, point.y, fixedX, fixedY));
      }
    }
  }

  function onSelectionPointerUp() {
    const drag = dragRef.current;
    dragRef.current = null;
    // A plain tap (no real drag) clears the selection.
    if (drag?.mode === "new") {
      setSelection((current) =>
        current && current.w < 0.01 && current.h < 0.01 ? null : current,
      );
    }
  }

  /** OCR only the selected part of the image, at natural resolution. */
  async function scanSelectedPart() {
    if (!selection || !image || busy) return;
    const img = new Image();
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("decode failed"));
        img.src = image;
      });
    } catch {
      setError("This image could not be opened here. Choose it again.");
      return;
    }
    const { sx, sy, sw, sh } = selectionToPixels(
      selection,
      img.naturalWidth,
      img.naturalHeight,
      12,
    );
    if (sw < 40 || sh < 16) {
      setNotice(
        "That selection is too small to read. Drag a bigger box around the text you want.",
      );
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Scanning the selected part failed here. Try Re-scan instead.");
      return;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    let cropThumbnail = "";
    try {
      cropThumbnail = drawToDataUrl(canvas, sw, sh, THUMBNAIL_DIMENSION, 0.72);
    } catch {
      cropThumbnail = "";
    }
    const cropOcrImage = makeOcrImage(canvas, sw, sh);
    if (scanType === "handwriting") {
      await runHandwritingScan(cropOcrImage, cropThumbnail);
    } else {
      await runScan(cropOcrImage, cropThumbnail, mode, language);
    }
  }

  function restoreScan(scan: SavedScan) {
    requestRef.current += 1;
    setImage("");
    setOcrImage("");
    setThumbnail(scan.thumbnail);
    setSelection(null);
    setImageNatural(null);
    setRestoredOnly(true);
    setMode(scan.mode);
    setScanType(scan.kind === "handwriting" ? "handwriting" : "printed");
    setResultText(scan.text);
    setRawText("");
    setConfidence(null);
    setCurrentScanId(scan.id);
    setError("");
    setNotice("");
    setLoading(false);
    setProgress(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function downloadText() {
    const blob = new Blob([resultText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bayanly-scan.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function shareText() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Scanned text", text: resultText });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(resultText);
      setNotice("Sharing is not available here, so the text was copied instead.");
    } catch {
      setNotice("Sharing is not available here. Use Copy instead.");
    }
  }

  const stats = getTextStats(resultText);
  const visibleScans = scans.filter((scan) =>
    scan.text.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const busy = processing || loading;
  const preview = image || thumbnail;

  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400";
  const secondaryButton =
    "rounded-full border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200 transition hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60";
  const clearButton =
    "rounded-full border border-red-300 dark:border-red-800 px-5 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400 transition hover:bg-red-50 dark:hover:bg-red-950";

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void handleFile(e.dataTransfer.files?.[0]);
      }}
    >
      <section
        className={`rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5 ${
          dragOver ? "outline-2 outline-dashed outline-emerald-500" : ""
        }`}
      >
        <h2 className="text-lg font-bold">📷 Scan — copy text from any image</h2>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Take a photo or choose a screenshot, paper or book. The text is read
          right here in your browser —{" "}
          <strong className="text-emerald-700 dark:text-emerald-400">
            free, no AI key and no limit
          </strong>
          . Keep the text big, straight and well lit.
        </p>
        <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          First scan downloads the free OCR engine once, then it is cached in
          your browser.
        </p>

        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-neutral-100 dark:bg-neutral-800 p-1"
          role="tablist"
          aria-label="Scan type"
        >
          {(
            [
              ["printed", "🖨️ Printed / Screenshot"],
              ["handwriting", "✍️ Handwriting"],
            ] as Array<[ScanType, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={scanType === key}
              disabled={busy}
              onClick={() => changeScanType(key)}
              className={`rounded-full px-2 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                scanType === key
                  ? "bg-emerald-600 text-white"
                  : "text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {scanType === "handwriting" ? (
          <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-950 p-3 text-sm text-amber-800 dark:text-amber-200">
            ✍️ English handwriting only, read line by line with
            Microsoft&apos;s TrOCR model in your browser — still free, no AI
            key or limit. <strong>First handwriting scan downloads about
            90 MB</strong> (Wi-Fi is best), then it is cached. Clear, big
            writing works best.
          </p>
        ) : (
          <>
        <label className="mt-4 block">
          <span className={labelClass}>Text language</span>
          <select
            value={language}
            disabled={busy}
            onChange={(e) => changeLanguage(e.target.value)}
            className="w-full rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-transparent dark:bg-neutral-800/40 p-3 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900 disabled:opacity-60"
          >
            {SCAN_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </label>

        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-neutral-100 dark:bg-neutral-800 p-1"
          role="tablist"
          aria-label="Scan mode"
        >
          {(
            [
              ["exact", "Exact copy"],
              ["clean", "Clean text"],
            ] as Array<[ScanMode, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => changeMode(key)}
              className={`rounded-full px-3 py-2.5 text-sm font-semibold transition ${
                mode === key
                  ? "bg-emerald-600 text-white"
                  : "text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          {mode === "exact"
            ? "Keeps the lines as shown in the image."
            : "Joins wrapped lines into full sentences for easy pasting."}
        </p>
          </>
        )}

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          aria-label="Take a photo"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Choose an image"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
            className="rounded-2xl bg-emerald-600 px-2 py-3.5 font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            📷 Camera
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => galleryRef.current?.click()}
            className="rounded-2xl bg-neutral-100 dark:bg-neutral-800 px-2 py-3.5 font-semibold text-neutral-700 dark:text-neutral-200 transition hover:bg-emerald-50 dark:hover:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            🖼️ Gallery
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void pasteFromClipboard()}
            className="rounded-2xl bg-neutral-100 dark:bg-neutral-800 px-2 py-3.5 font-semibold text-neutral-700 dark:text-neutral-200 transition hover:bg-emerald-50 dark:hover:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            📋 Paste
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-neutral-400 dark:text-neutral-500">
          Or drag an image here, or paste a copied screenshot on this tab.
        </p>

        {preview && (
          <div className="mt-4">
            {ocrImage && (
              <p className="mb-2 text-center text-sm font-medium text-neutral-600 dark:text-neutral-300">
                ✂️ Drag on the image to select only the part you want — no
                need to copy the whole page.
              </p>
            )}
            <div
              className="relative mx-auto overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60"
              style={
                imageNatural
                  ? {
                      width: `min(100%, ${Math.round(
                        (320 * imageNatural.width) / imageNatural.height,
                      )}px)`,
                      aspectRatio: `${imageNatural.width} / ${imageNatural.height}`,
                    }
                  : undefined
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview}
                alt="Image to scan"
                draggable={false}
                onLoad={(e) => {
                  const { naturalWidth, naturalHeight } = e.currentTarget;
                  if (
                    naturalWidth &&
                    naturalHeight &&
                    (imageNatural?.width !== naturalWidth ||
                      imageNatural?.height !== naturalHeight)
                  ) {
                    setImageNatural({
                      width: naturalWidth,
                      height: naturalHeight,
                    });
                  }
                }}
                className={
                  imageNatural
                    ? "h-full w-full object-contain"
                    : "max-h-80 w-full object-contain"
                }
              />
              {ocrImage && (
                <div
                  role="application"
                  aria-label="Drag to select part of the image to copy"
                  className="absolute inset-0 touch-none select-none"
                  style={{ cursor: busy ? "default" : "crosshair" }}
                  onPointerDown={onSelectionPointerDown}
                  onPointerMove={onSelectionPointerMove}
                  onPointerUp={onSelectionPointerUp}
                  onPointerCancel={onSelectionPointerUp}
                >
                  {selection && selection.w > 0 && selection.h > 0 && (
                    <div
                      data-handle="move"
                      className="absolute cursor-move border-2 border-emerald-400"
                      style={{
                        left: `${selection.x * 100}%`,
                        top: `${selection.y * 100}%`,
                        width: `${selection.w * 100}%`,
                        height: `${selection.h * 100}%`,
                        boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                      }}
                    >
                      {(
                        [
                          ["nw", "-left-2.5 -top-2.5 cursor-nwse-resize"],
                          ["ne", "-right-2.5 -top-2.5 cursor-nesw-resize"],
                          ["sw", "-bottom-2.5 -left-2.5 cursor-nesw-resize"],
                          ["se", "-bottom-2.5 -right-2.5 cursor-nwse-resize"],
                        ] as Array<[string, string]>
                      ).map(([handle, position]) => (
                        <span
                          key={handle}
                          data-handle={handle}
                          aria-hidden="true"
                          className={`absolute h-5 w-5 touch-none rounded-full border-2 border-emerald-500 bg-white shadow ${position}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {busy && (
          <div className="mt-4" role="status">
            <p className="flex items-center gap-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
              {processing
                ? "Preparing image…"
                : `${progress?.label ?? "Reading all the text…"}${
                    progress ? ` ${progress.pct}%` : ""
                  }`}
            </p>
            {loading && progress && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, progress.pct))}%` }}
                />
              </div>
            )}
            {loading && (
              <button
                type="button"
                onClick={cancelScan}
                className={`${secondaryButton} mt-3`}
              >
                Cancel scan
              </button>
            )}
          </div>
        )}

        {(preview || resultText) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {selection && ocrImage && !busy && (
              <>
                <button
                  type="button"
                  onClick={() => void scanSelectedPart()}
                  className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
                >
                  ✂️ Scan selected part
                </button>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  className={secondaryButton}
                >
                  Clear selection
                </button>
              </>
            )}
            {ocrImage && !busy && (
              <button
                type="button"
                onClick={() =>
                  void (scanType === "handwriting"
                    ? runHandwritingScan(ocrImage, thumbnail)
                    : runScan(ocrImage, thumbnail, mode, language))
                }
                className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
              >
                {resultText
                  ? selection
                    ? "↻ Re-scan whole image"
                    : "↻ Re-scan"
                  : "Scan text"}
              </button>
            )}
            <button
              type="button"
              onClick={clearCurrent}
              aria-label="Clear current image and text"
              className={clearButton}
            >
              🗑️ Clear
            </button>
          </div>
        )}
        {restoredOnly && (
          <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
            This is a saved scan. Only a small photo is kept in this browser,
            so choose the image again if you want to re-scan it.
          </p>
        )}
        {notice && (
          <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-950 p-3 text-sm text-amber-800 dark:text-amber-200">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <p className="mt-4 text-xs leading-relaxed text-neutral-400 dark:text-neutral-500">
          🔒 Privacy: your image never leaves this browser for scanning — no
          AI provider sees it and it uses none of your AI limit. Only the
          free OCR engine and language files download once (the larger
          handwriting model only if you use Handwriting mode). Scans are
          saved only in this browser.
        </p>
      </section>

      {resultText && (
        <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Copied text
            </h3>
            <span className="text-xs text-neutral-400 dark:text-neutral-500">
              {stats.words} words · {stats.characters} characters
              {confidence !== null && ` · reading confidence ${confidence}%`}
            </span>
          </div>
          <label className="mt-3 block">
            <span className={labelClass}>Tap to edit before copying</span>
            <textarea
              value={resultText}
              onChange={(e) => handleResultEdit(e.target.value)}
              rows={10}
              className="w-full resize-y rounded-2xl border bg-transparent dark:bg-neutral-800/40 border-neutral-300 dark:border-neutral-700 p-3 leading-relaxed outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
            />
          </label>
          <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
            Free OCR can make small mistakes — quickly check names and numbers
            before you use the text.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={resultText} label="Copy text" />
            <button type="button" onClick={downloadText} className={secondaryButton}>
              ⬇ Download .txt
            </button>
            <button
              type="button"
              onClick={() => void shareText()}
              className={secondaryButton}
            >
              Share
            </button>
            <button
              type="button"
              onClick={() => onSendToCheck(resultText)}
              className={secondaryButton}
            >
              Send to Check
            </button>
            <button
              type="button"
              onClick={() => onSendToRewrite(resultText)}
              className={secondaryButton}
            >
              Send to Rewrite
            </button>
            <button
              type="button"
              onClick={clearCurrent}
              aria-label="Clear current image and text"
              className={clearButton}
            >
              🗑️ Clear
            </button>
          </div>
        </section>
      )}

      <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">All Scans</h3>
          {scans.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete all saved scans?")) {
                  persistScans([]);
                  setCurrentScanId(null);
                }
              }}
              className="text-sm font-semibold text-red-600 dark:text-red-400 hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        {scans.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            No scans yet. Your scanned text will be saved here in this
            browser, newest first.
          </p>
        ) : (
          <>
            <label className="mt-3 block">
              <span className={labelClass}>Search scans</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search copied text…"
                className="w-full rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-transparent dark:bg-neutral-800/40 p-3 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
              />
            </label>
            {visibleScans.length === 0 ? (
              <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
                No scans match your search.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                {visibleScans.map((scan) => (
                  <li key={scan.id} className="flex items-start gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => restoreScan(scan)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      {scan.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={scan.thumbnail}
                          alt=""
                          className="h-16 w-16 shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-700 object-cover bg-neutral-50 dark:bg-neutral-800/60"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60 text-2xl"
                        >
                          📷
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-3 text-sm leading-relaxed">
                          {scan.text}
                        </span>
                        <span className="mt-1 block text-xs text-neutral-400 dark:text-neutral-500">
                          {new Date(scan.createdAt).toLocaleString()} ·{" "}
                          {scan.kind === "handwriting"
                            ? "✍️ Handwriting"
                            : scan.mode === "clean"
                              ? "Clean text"
                              : "Exact copy"}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete this scan"
                      onClick={() =>
                        persistScans(
                          scansRef.current.filter((s) => s.id !== scan.id),
                        )
                      }
                      className="shrink-0 rounded-full px-2 py-1 text-neutral-400 dark:text-neutral-500 transition hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400"
                    >
                      🗑
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
