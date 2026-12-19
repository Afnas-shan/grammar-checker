"use client";

import { useCallback, useEffect, useState } from "react";
import CheckTab from "@/components/CheckTab";
import DetectTab from "@/components/DetectTab";
import EmailTab from "@/components/EmailTab";
import RewriteTab from "@/components/RewriteTab";
import SavedTab from "@/components/SavedTab";
import SettingsTab from "@/components/SettingsTab";
import ThemeToggle from "@/components/ThemeToggle";
import {
  loadChecks,
  loadDetects,
  loadEmails,
  loadRewrites,
  loadSettings,
  saveChecks,
  saveDetects,
  saveEmails,
  saveRewrites,
} from "@/lib/storage";
import type { SavedCheck, SavedDetect, SavedEmail, SavedRewrite } from "@/lib/types";

type Tab = "check" | "email" | "rewrite" | "detect" | "saved" | "settings";

const TABS: Array<[Tab, string]> = [
  ["check", "Check"],
  ["email", "Email"],
  ["rewrite", "Rewrite"],
  ["detect", "Detect"],
  ["saved", "Saved"],
  ["settings", "Settings"],
];

export default function Home() {
  const [tab, setTab] = useState<Tab>("check");
  const [checks, setChecks] = useState<SavedCheck[]>([]);
  const [emails, setEmails] = useState<SavedEmail[]>([]);
  const [detects, setDetects] = useState<SavedDetect[]>([]);
  const [rewrites, setRewrites] = useState<SavedRewrite[]>([]);
  const [hasKey, setHasKey] = useState(false);
  const [restoreCheck, setRestoreCheck] = useState<{
    check: SavedCheck;
    nonce: number;
  } | null>(null);
  const [restoreEmail, setRestoreEmail] = useState<{
    email: SavedEmail;
    nonce: number;
  } | null>(null);
  const [restoreDetect, setRestoreDetect] = useState<{
    detect: SavedDetect;
    nonce: number;
  } | null>(null);
  const [restoreRewrite, setRestoreRewrite] = useState<{
    item: SavedRewrite;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    // Browser-only storage can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChecks(loadChecks());
    setEmails(loadEmails());
    setDetects(loadDetects());
    setRewrites(loadRewrites());
    setHasKey(Boolean(loadSettings().apiKey));
  }, []);

  const handleSaveCheck = useCallback((check: SavedCheck) => {
    setChecks((prev) => {
      const next = [check, ...prev].slice(0, 50);
      saveChecks(next);
      return next;
    });
  }, []);

  const handleSaveEmail = useCallback((email: SavedEmail) => {
    setEmails((prev) => {
      const next = [email, ...prev].slice(0, 50);
      saveEmails(next);
      return next;
    });
  }, []);

  const handleSaveDetect = useCallback((detect: SavedDetect) => {
    setDetects((prev) => {
      const next = [detect, ...prev].slice(0, 50);
      saveDetects(next);
      return next;
    });
  }, []);

  const handleSaveRewrite = useCallback((item: SavedRewrite) => {
    setRewrites((prev) => {
      const next = [item, ...prev].slice(0, 50);
      saveRewrites(next);
      return next;
    });
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl px-3 pb-10 pt-5 sm:px-4">
      <header className="mb-4 flex items-start gap-3 px-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.svg"
          alt=""
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-2xl object-cover shadow-sm"
        />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold leading-tight">Grammar Checker</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Fix your writing, rewrite and translate, write professional emails, and estimate AI text — in any language.
            Free and open source — bring your own AI key.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <nav
        className="mb-4 grid grid-cols-6 gap-0.5 sm:gap-1 rounded-full bg-white dark:bg-neutral-900 p-1 shadow-sm"
        aria-label="Main tabs"
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? "page" : undefined}
            className={`rounded-full px-0.5 py-2.5 text-[11px] font-semibold transition sm:px-2 sm:text-sm ${
              tab === key
                ? "bg-emerald-600 text-white"
                : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            {label}
            {key === "settings" && !hasKey ? (
              <span
                aria-label="API key needed"
                className="ml-1 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle"
              />
            ) : null}
          </button>
        ))}
      </nav>

      <div className={tab === "check" ? "" : "hidden"}>
        <CheckTab
          key={restoreCheck ? `check-${restoreCheck.nonce}` : "check"}
          onSave={handleSaveCheck}
          restore={restoreCheck}
          hasKey={hasKey}
          onOpenSettings={() => setTab("settings")}
        />
      </div>
      <div className={tab === "email" ? "" : "hidden"}>
        <EmailTab
          key={restoreEmail ? `email-${restoreEmail.nonce}` : "email"}
          onSave={handleSaveEmail}
          restore={restoreEmail}
          hasKey={hasKey}
          onOpenSettings={() => setTab("settings")}
        />
      </div>
      <div className={tab === "rewrite" ? "" : "hidden"}>
        <RewriteTab
          key={restoreRewrite ? `rewrite-${restoreRewrite.nonce}` : "rewrite"}
          onSave={handleSaveRewrite}
          restore={restoreRewrite}
          hasKey={hasKey}
          onOpenSettings={() => setTab("settings")}
        />
      </div>
      <div className={tab === "detect" ? "" : "hidden"}>
        <DetectTab
          key={restoreDetect ? `detect-${restoreDetect.nonce}` : "detect"}
          onSave={handleSaveDetect}
          restore={restoreDetect}
          hasKey={hasKey}
          onOpenSettings={() => setTab("settings")}
        />
      </div>
      <div className={tab === "saved" ? "" : "hidden"}>
        <SavedTab
          checks={checks}
          emails={emails}
          detects={detects}
          rewrites={rewrites}
          onRestoreCheck={(check) => {
            setRestoreCheck({ check, nonce: Date.now() });
            setTab("check");
          }}
          onRestoreEmail={(email) => {
            setRestoreEmail({ email, nonce: Date.now() });
            setTab("email");
          }}
          onRestoreDetect={(detect) => {
            setRestoreDetect({ detect, nonce: Date.now() });
            setTab("detect");
          }}
          onRestoreRewrite={(item) => {
            setRestoreRewrite({ item, nonce: Date.now() });
            setTab("rewrite");
          }}
          onDeleteCheck={(id) => {
            setChecks((prev) => {
              const next = prev.filter((c) => c.id !== id);
              saveChecks(next);
              return next;
            });
          }}
          onDeleteEmail={(id) => {
            setEmails((prev) => {
              const next = prev.filter((e) => e.id !== id);
              saveEmails(next);
              return next;
            });
          }}
          onDeleteDetect={(id) => {
            setDetects((prev) => {
              const next = prev.filter((d) => d.id !== id);
              saveDetects(next);
              return next;
            });
          }}
          onDeleteRewrite={(id) => {
            setRewrites((prev) => {
              const next = prev.filter((r) => r.id !== id);
              saveRewrites(next);
              return next;
            });
          }}
          onClearAll={() => {
            setChecks([]);
            setEmails([]);
            setDetects([]);
            setRewrites([]);
            saveChecks([]);
            saveEmails([]);
            saveDetects([]);
            saveRewrites([]);
          }}
        />
      </div>
      <div className={tab === "settings" ? "" : "hidden"}>
        <SettingsTab onSettingsChange={setHasKey} />
      </div>

      <footer className="mt-6 px-1 text-center text-xs leading-relaxed text-neutral-400 dark:text-neutral-500">
        Bring your own AI key: it is saved only in this browser and sent to
        your AI provider through this site&apos;s server when you tap Check.
        Saved items stay in this browser.
      </footer>
    </main>
  );
}
