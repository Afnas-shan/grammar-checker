"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postJson } from "@/lib/api-client";
import {
  DEFAULT_SETTINGS,
  clearSettings,
  loadSettings,
  saveSettings,
} from "@/lib/storage";
import type { AiSettings, ModelInfo } from "@/lib/types";

const PRESETS = [
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    keyHint: "Key starts with sk-… Get one at platform.openai.com → API keys.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    keyHint: "Key starts with sk-or-… Get one at openrouter.ai → Keys.",
  },
  {
    id: "custom",
    label: "Custom (other provider)",
    baseUrl: "",
    model: "",
    keyHint: "Any OpenAI-compatible provider. Use its https base URL.",
  },
] as const;

type PresetId = (typeof PRESETS)[number]["id"];

/**
 * Short, curated model list — only these are shown in the picker, in this
 * order, so the list stays simple. Providers return hundreds of models
 * (realtime, transcribe, embeddings…); everything else is hidden.
 * "Type manually" still allows any other model.
 */
const CURATED_MODELS = [
  { label: "GPT-6", id: "gpt-6" },
  { label: "GPT-5.6", id: "gpt-5.6" },
  { label: "GPT-5.5", id: "gpt-5.5" },
  { label: "GPT-4.1", id: "gpt-4.1" },
  { label: "o3", id: "o3" },
  { label: "o4-mini", id: "o4-mini" },
] as const;

/**
 * Does a provider model id match a curated id?
 * Accepts the exact alias, a prefixed id (openai/gpt-5.5), a :free variant,
 * and dated/version snapshots (o3-2025-04-16, gpt-6-preview, ...).
 * Rejects different models that merely start the same way
 * (gpt-5.5-chat, gpt-4.1-mini, o3-mini, o4-mini-deep-research, ...).
 */
function matchesCurated(providerId: string, curatedId: string): boolean {
  const bare = providerId
    .toLowerCase()
    .replace(/:free$/, "")
    .split("/")
    .pop() as string;
  if (bare === curatedId) return true;
  const escaped = curatedId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^${escaped}-(\\d{4}-\\d{2}-\\d{2}|\\d{4}|preview|latest)(-|$)`,
  ).test(bare);
}

/** Prefer exact alias, then newest dated snapshot, then preview/latest. */
function curatedRank(providerId: string, curatedId: string): [number, string] {
  const lower = providerId.toLowerCase();
  const freePenalty = lower.endsWith(":free") ? 10 : 0;
  const bare = lower.replace(/:free$/, "").split("/").pop() as string;
  if (bare === curatedId) return [freePenalty, ""];
  const date = bare.match(/-(\d{4}-\d{2}-\d{2}|\d{4})(-|$)/);
  if (date) return [2 + freePenalty, date[1]];
  return [3 + freePenalty, ""];
}

interface DisplayModel {
  label: string;
  model: ModelInfo | null;
}

/** Cache key for the model list: base URL + a hash of the key (never the key). */
function modelsCacheKey(baseUrl: string, apiKey: string): string {
  let hash = 5381;
  for (let i = 0; i < apiKey.length; i++) {
    hash = ((hash << 5) + hash + apiKey.charCodeAt(i)) >>> 0;
  }
  return `grammar-checker:models:${baseUrl}:${hash.toString(36)}`;
}

function presetFor(baseUrl: string): PresetId {
  const match = PRESETS.find((p) => p.baseUrl && p.baseUrl === baseUrl);
  return match ? match.id : "custom";
}

export default function SettingsTab({
  onSettingsChange,
}: {
  onSettingsChange: (hasKey: boolean) => void;
}) {
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_SETTINGS);
  const [preset, setPreset] = useState<PresetId>("openai");
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [showModelList, setShowModelList] = useState(false);
  const [manualModel, setManualModel] = useState(false);
  const autoLoadedFor = useRef<string | null>(null);

  const loadModels = useCallback(async (current: AiSettings) => {
    if (!current.apiKey.trim()) {
      setModelsError("Paste your API key first, then load the model list.");
      return;
    }
    // Use the session cache when this key + base URL was already loaded.
    const cacheKey = modelsCacheKey(current.baseUrl.trim(), current.apiKey.trim());
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as ModelInfo[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setModels(parsed);
          setModelsError(null);
          setShowModelList(true);
          return;
        }
      }
    } catch {
      /* cache is optional */
    }
    setLoadingModels(true);
    setModelsError(null);
    try {
      const data = await postJson<{ models: ModelInfo[] }>("/api/models", {});
      setModels(data.models);
      setShowModelList(true);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(data.models));
      } catch {
        /* cache is optional */
      }
    } catch (err) {
      setModelsError(
        err instanceof Error
          ? err.message
          : "Could not load the model list. Try again.",
      );
    } finally {
      setLoadingModels(false);
    }
  }, []);

  useEffect(() => {
    // Browser-only storage can only be read after mount.
    const loaded = loadSettings();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(loaded);
    setPreset(presetFor(loaded.baseUrl));
    // Auto-load the model list once when a key is already saved.
    const fingerprint = `${loaded.baseUrl}|${loaded.apiKey}`;
    if (loaded.apiKey.trim() && autoLoadedFor.current !== fingerprint) {
      autoLoadedFor.current = fingerprint;
      void loadModels(loaded);
    }
  }, [loadModels]);

  function clearModelList() {
    setModels(null);
    setModelsError(null);
    setShowModelList(false);
  }

  function choosePreset(id: PresetId) {
    setPreset(id);
    setSaved(false);
    setTestResult(null);
    clearModelList();
    const chosen = PRESETS.find((p) => p.id === id);
    if (chosen && id !== "custom") {
      setSettings((prev) => ({
        ...prev,
        baseUrl: chosen.baseUrl,
        model: chosen.model,
      }));
    }
  }

  function update(patch: Partial<AiSettings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSaved(false);
    setTestResult(null);
    // A different key or base URL can mean a different model list.
    if (patch.apiKey !== undefined || patch.baseUrl !== undefined) {
      clearModelList();
    }
  }

  function saveWith(next: AiSettings) {
    const cleaned: AiSettings = {
      apiKey: next.apiKey.trim(),
      baseUrl: next.baseUrl.trim() || DEFAULT_SETTINGS.baseUrl,
      model: next.model.trim() || DEFAULT_SETTINGS.model,
    };
    setSettings(cleaned);
    saveSettings(cleaned);
    setSaved(true);
    onSettingsChange(Boolean(cleaned.apiKey));
    return cleaned;
  }

  function handleSave() {
    saveWith(settings);
  }

  function handleLoadModels() {
    // Save first so the request uses exactly what is on screen.
    const cleaned = saveWith(settings);
    void loadModels(cleaned);
  }

  function chooseModel(modelId: string) {
    saveWith({ ...settings, model: modelId });
    setTestResult(null);
    setShowModelList(false);
    setManualModel(false);
  }

  function handleClear() {
    clearSettings();
    setSettings({ ...DEFAULT_SETTINGS });
    setPreset("openai");
    setSaved(false);
    setTestResult(null);
    clearModelList();
    setManualModel(false);
    onSettingsChange(false);
  }

  async function handleTest() {
    // Save first so the test uses exactly what is on screen.
    handleSave();
    if (!settings.apiKey.trim()) {
      setTestResult({
        ok: false,
        message: "Paste your API key first, then test.",
      });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const data = await postJson<{ ok: boolean; message: string }>(
        "/api/test",
        {},
      );
      setTestResult({ ok: true, message: data.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : "Test failed. Try again.",
      });
    } finally {
      setTesting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900";
  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400";
  const activePreset = PRESETS.find((p) => p.id === preset);

  // Only the curated short list is shown, in curated order, using the
  // provider's actual id (e.g. "openai/gpt-5.5" on OpenRouter). Exact ids
  // win over prefixed / :free variants when both exist.
  // Always show all six once the list is loaded; unavailable ones are
  // greyed out so it is clear they are not on this account/provider.
  const curatedDisplay: DisplayModel[] = CURATED_MODELS.map((curated) => {
    const candidates = (models ?? [])
      .filter((m) => matchesCurated(m.id, curated.id))
      .sort((a, b) => {
        const [rankA, dateA] = curatedRank(a.id, curated.id);
        const [rankB, dateB] = curatedRank(b.id, curated.id);
        if (rankA !== rankB) return rankA - rankB;
        return dateB.localeCompare(dateA); // newest snapshot first
      });
    return { label: curated.label, model: candidates[0] ?? null };
  });
  const curatedAvailable = curatedDisplay.filter((d) => d.model !== null);
  // Fallback only when none of the short list exists with this provider
  // (e.g. a free-only OpenRouter account): show a few free models instead.
  const freeFallback: DisplayModel[] =
    models && curatedAvailable.length === 0
      ? models
          .filter((m) => m.free)
          .sort((a, b) => a.id.localeCompare(b.id))
          .slice(0, 8)
          .map((m) => ({ label: m.name, model: m }))
      : [];
  const displayModels = curatedDisplay;
  const currentIsCurated = CURATED_MODELS.some((c) =>
    matchesCurated(settings.model, c.id),
  );

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold">Your AI key</h2>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          This app is free and open source. The site owner provides{" "}
          <strong>no API key</strong> — each person uses their own key, so
          each person pays only for their own use (a small model costs very
          little).
        </p>
        <p className="mt-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950 p-3 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
          Your key is saved <strong>only in this browser</strong> on this
          device. When you tap Check, it is sent through this site&apos;s
          server to your AI provider to do the check. This app&apos;s code
          does not store or log keys. Still, only enter your key on sites
          you trust — ideally your own deployment.
        </p>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className={labelClass}>Provider</span>
            <select
              className={inputClass}
              value={preset}
              onChange={(e) => choosePreset(e.target.value as PresetId)}
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={labelClass}>API key</span>
            <input
              type="password"
              value={settings.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              placeholder="Paste your API key here"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={inputClass}
            />
            {activePreset && (
              <span className="mt-1 block text-xs text-neutral-400 dark:text-neutral-500">
                {activePreset.keyHint}
              </span>
            )}
          </label>

          <label className="block">
            <span className={labelClass}>Base URL</span>
            <input
              type="url"
              value={settings.baseUrl}
              onChange={(e) => {
                update({ baseUrl: e.target.value });
                setPreset(presetFor(e.target.value.trim()));
              }}
              placeholder="https://api.openai.com/v1"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={inputClass}
            />
          </label>

          <div>
            <span className={labelClass}>Model</span>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2.5">
              <span className="min-w-0 truncate font-medium">
                {settings.model || "No model chosen"}
              </span>
              {models?.find((m) => m.id === settings.model)?.free && (
                <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  FREE
                </span>
              )}
            </div>
            {settings.model && !currentIsCurated && (
              <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
                This is your current model. It stays until you pick one from
                the short list below.
              </p>
            )}

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLoadModels}
                disabled={loadingModels}
                className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {loadingModels
                  ? "Loading models…"
                  : models
                    ? "Reload model list"
                    : "Load models"}
              </button>
              {models && (
                <button
                  type="button"
                  onClick={() => setShowModelList((v) => !v)}
                  className="rounded-full border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-50 dark:hover:bg-emerald-950"
                >
                  {showModelList ? "Hide list" : "Choose model"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setManualModel((v) => !v)}
                className="rounded-full border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-600 dark:text-neutral-300 transition hover:bg-neutral-50 dark:hover:bg-neutral-800"
              >
                {manualModel ? "Hide manual typing" : "Type manually"}
              </button>
            </div>

            {!models && !loadingModels && !modelsError && (
              <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
                Tap “Load models” to see a short list of recommended models
                your key can use — no typing needed.
              </p>
            )}

            {modelsError && (
              <p className="mt-2 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
                {modelsError}{" "}
                <button
                  type="button"
                  onClick={handleLoadModels}
                  className="font-semibold underline"
                >
                  Try again
                </button>
              </p>
            )}

            {manualModel && (
              <input
                type="text"
                value={settings.model}
                onChange={(e) => update({ model: e.target.value })}
                placeholder="gpt-4o-mini"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Model name (manual)"
                className={`${inputClass} mt-2`}
              />
            )}

            {models && showModelList && (
              <div className="mt-2">
                <div className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
                  {displayModels.map(({ label, model: m }) => {
                    if (!m) {
                      return (
                        <div
                          key={label}
                          aria-disabled="true"
                          className="flex w-full items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-800/50 px-3 py-2.5 text-left opacity-60"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-neutral-400 dark:text-neutral-500">
                              {label}
                            </span>
                            <span className="block truncate text-xs text-neutral-400 dark:text-neutral-500">
                              Not available on your account
                            </span>
                          </span>
                        </div>
                      );
                    }
                    const selected = m.id === settings.model;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => chooseModel(m.id)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                          selected
                            ? "bg-emerald-50 dark:bg-emerald-950"
                            : "bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {selected ? "✓ " : ""}
                            {label}
                          </span>
                          {label !== m.id && (
                            <span className="block truncate text-xs text-neutral-400 dark:text-neutral-500">
                              {m.id}
                            </span>
                          )}
                        </span>
                        {m.free && (
                          <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                            FREE
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {curatedAvailable.length === 0 && freeFallback.length > 0 && (
                  <>
                    <p className="mb-2 mt-3 text-sm text-neutral-500 dark:text-neutral-400">
                      None of the recommended models are available with this
                      provider/key, so here are free models instead:
                    </p>
                    <div className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
                      {freeFallback.map(({ label, model: m }) => {
                        if (!m) return null;
                        const selected = m.id === settings.model;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => chooseModel(m.id)}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                              selected
                                ? "bg-emerald-50 dark:bg-emerald-950"
                                : "bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {selected ? "✓ " : ""}
                                {label}
                              </span>
                              {label !== m.id && (
                                <span className="block truncate text-xs text-neutral-400 dark:text-neutral-500">
                                  {m.id}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                              FREE
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
                {curatedAvailable.length === 0 && freeFallback.length === 0 && (
                  <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
                    None of the recommended models are available with this
                    provider/key. Use “Type manually” to enter another model
                    name.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="rounded-full bg-emerald-600 px-5 py-2.5 font-semibold text-white transition hover:bg-emerald-700"
          >
            {saved ? "Saved ✓" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="rounded-full border border-emerald-600 px-5 py-2.5 font-semibold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-50 dark:hover:bg-emerald-950 disabled:opacity-60"
          >
            {testing ? "Testing…" : "Test connection"}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="rounded-full border border-red-200 dark:border-red-900 px-5 py-2.5 font-semibold text-red-600 dark:text-red-400 transition hover:bg-red-50 dark:hover:bg-red-950"
          >
            Clear key
          </button>
        </div>

        {testResult && (
          <p
            className={`mt-3 rounded-xl p-3 text-sm ${
              testResult.ok
                ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300"
            }`}
          >
            {testResult.message}
          </p>
        )}
      </section>

      <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
        <h3 className="font-bold">How to get a key</h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          <li>
            <strong>OpenAI:</strong> go to platform.openai.com, add a small
            amount of credit, then create a key under “API keys”.
          </li>
          <li>
            <strong>OpenRouter:</strong> go to openrouter.ai, add credit,
            then create a key under “Keys”.
          </li>
          <li>Paste the key above, tap Save, then Test connection.</li>
          <li>
            Set a <strong>spending limit</strong> in the provider dashboard
            so you can never be charged more than you choose.
          </li>
        </ol>
      </section>
    </div>
  );
}
