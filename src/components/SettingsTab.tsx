"use client";

import { useEffect, useState } from "react";
import { postJson } from "@/lib/api-client";
import {
  DEFAULT_SETTINGS,
  clearSettings,
  loadSettings,
  saveSettings,
} from "@/lib/storage";
import type { AiSettings } from "@/lib/types";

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

  useEffect(() => {
    // Browser-only storage can only be read after mount.
    const loaded = loadSettings();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(loaded);
    setPreset(presetFor(loaded.baseUrl));
  }, []);

  function choosePreset(id: PresetId) {
    setPreset(id);
    setSaved(false);
    setTestResult(null);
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
  }

  function handleSave() {
    const cleaned: AiSettings = {
      apiKey: settings.apiKey.trim(),
      baseUrl: settings.baseUrl.trim() || DEFAULT_SETTINGS.baseUrl,
      model: settings.model.trim() || DEFAULT_SETTINGS.model,
    };
    setSettings(cleaned);
    saveSettings(cleaned);
    setSaved(true);
    onSettingsChange(Boolean(cleaned.apiKey));
  }

  function handleClear() {
    clearSettings();
    setSettings({ ...DEFAULT_SETTINGS });
    setPreset("openai");
    setSaved(false);
    setTestResult(null);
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

          <label className="block">
            <span className={labelClass}>Model</span>
            <input
              type="text"
              value={settings.model}
              onChange={(e) => update({ model: e.target.value })}
              placeholder="gpt-4o-mini"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              list="model-suggestions"
              className={inputClass}
            />
            <datalist id="model-suggestions">
              <option value="gpt-4o-mini" />
              <option value="gpt-4o" />
              <option value="openai/gpt-4o-mini" />
              <option value="openai/gpt-4o" />
            </datalist>
          </label>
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
