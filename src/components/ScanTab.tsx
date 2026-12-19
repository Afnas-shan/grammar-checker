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
  const thumbnail = drawToDataUrl(
    source,
    width,
    height,
    THUMBNAIL_DIMENSION,
    0.72,
  );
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

  useEffect(() => {
    const loaded = loadScans();
    scansRef.current = loaded;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScans(loaded);
    try {
      setLanguage(
        normalizeScanLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)),
      );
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
        };
        setCurrentScanId(scan.id);
        const saved = persistScans([scan, ...scansRef.current]);
        if (!saved.some((s) => s.id === scan.id)) {
          setNotice(
            "Text copied below, but browser storage is full so this scan could not be saved in All Scans.",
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
      requestRef.current += 1;
      setProcessing(true);
      setError("");
      setNotice("");
      setResultText("");
      setRawText("");
      setConfidence(null);
      setCurrentScanId(null);
      setRestoredOnly(false);
      try {
        const processed = await processImage(file);
        setImage(processed.image);
        setOcrImage(processed.ocrImage);
        setThumbnail(processed.thumbnail);
        setProcessing(false);
        await runScan(processed.ocrImage, processed.thumbnail, mode, language);
      } catch {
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
    [language, mode, runScan],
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

  function newScan() {
    requestRef.current += 1;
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
  }

  function restoreScan(scan: SavedScan) {
    requestRef.current += 1;
    setImage("");
    setOcrImage("");
    setThumbnail(scan.thumbnail);
    setRestoredOnly(true);
    setMode(scan.mode);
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
          . Printed and screenshot text works best; handwriting may be weak.
          Keep the text big, straight and well lit.
        </p>
        <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          First scan downloads the free OCR engine once, then it is cached in
          your browser.
        </p>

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
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Image to scan"
            className="mt-4 max-h-80 w-full rounded-2xl border border-neutral-200 dark:border-neutral-700 object-contain bg-neutral-50 dark:bg-neutral-800/60"
          />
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

        {ocrImage && !busy && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runScan(ocrImage, thumbnail, mode, language)}
              className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
            >
              {resultText ? "↻ Re-scan" : "Scan text"}
            </button>
            <button type="button" onClick={newScan} className={secondaryButton}>
              New scan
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
          free OCR engine and language files download once. Scans are saved
          only in this browser.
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
            <button type="button" onClick={newScan} className={secondaryButton}>
              New scan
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
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={scan.thumbnail}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-700 object-cover bg-neutral-50 dark:bg-neutral-800/60"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-3 text-sm leading-relaxed">
                          {scan.text}
                        </span>
                        <span className="mt-1 block text-xs text-neutral-400 dark:text-neutral-500">
                          {new Date(scan.createdAt).toLocaleString()} ·{" "}
                          {scan.mode === "clean" ? "Clean text" : "Exact copy"}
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
