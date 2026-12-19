"use client";

import { useCallback, useEffect, useState } from "react";
import CheckTab from "@/components/CheckTab";
import DetectTab from "@/components/DetectTab";
import EmailTab from "@/components/EmailTab";
import RewriteTab from "@/components/RewriteTab";
import ScanTab from "@/components/ScanTab";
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

type Tab =
  | "check"
  | "email"
  | "rewrite"
  | "detect"
  | "scan"
  | "saved"
  | "settings";

const TABS: Array<[Tab, string]> = [
  ["check", "Check"],
  ["email", "Email"],
  ["rewrite", "Rewrite"],
  ["detect", "Detect"],
  ["scan", "Scan"],
  ["saved", "Saved"],
  // Settings is not a tab: it opens from the gear icon in the header,
  // next to the theme (dark mode) button.
];

export default function Home() {
  const [tab, setTab] = useState<Tab>("check");
  // The tab to return to when Settings is toggled off with the gear icon.
  const [previousTab, setPreviousTab] = useState<Tab>("check");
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
  const [incomingCheck, setIncomingCheck] = useState<{
    text: string;
    nonce: number;
  } | null>(null);
  const [incomingRewrite, setIncomingRewrite] = useState<{
    text: string;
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

  // Settings is an on/off toggle: gear opens it, gear again closes it and
  // returns to the tab you were on before.
  const openSettings = useCallback(() => {
    setTab((current) => {
      if (current !== "settings") setPreviousTab(current);
      return "settings";
    });
  }, []);

  const toggleSettings = useCallback(() => {
    if (tab === "settings") {
      setTab(previousTab === "settings" ? "check" : previousTab);
    } else {
      setPreviousTab(tab);
      setTab("settings");
    }
  }, [previousTab, tab]);

  const settingsOpen = tab === "settings";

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
          <h1 className="text-xl font-bold leading-tight">Bayanly</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Fix your writing, rewrite and translate, write professional emails, estimate AI text, and copy text from any photo or screenshot — in any language.
            Free and open source — bring your own AI key.
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={toggleSettings}
            aria-label={settingsOpen ? "Close settings" : "Open settings"}
            aria-pressed={settingsOpen}
            title={settingsOpen ? "Close settings" : "Settings"}
            className={`relative flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition ${
              settingsOpen
                ? "bg-emerald-600 text-white"
                : "bg-white text-neutral-600 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <circle cx="12" cy="12" r="6.2" strokeWidth="2.6" strokeDasharray="2.9 1.97" />
            </svg>
            {!hasKey && (
              <span
                aria-label="API key needed"
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-400"
              />
            )}
          </button>
        </div>
      </header>

      {/* Compact one-row tab bar: 6 equal tabs fit an iPhone-width screen.
          At 390px: 390 - 24 page padding - 8 nav padding - 5 gaps = 353,
          so each tab is ~59px wide (at 360px, ~54px). */}
      <nav
        className="mb-4 flex gap-px rounded-full bg-white dark:bg-neutral-900 p-1 shadow-sm sm:gap-1"
        aria-label="Main tabs"
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? "page" : undefined}
            className={`flex h-10 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-full px-0 text-[11px] font-semibold leading-none tracking-tight transition min-[400px]:text-xs sm:h-11 sm:px-2 sm:text-sm sm:tracking-normal ${
              tab === key
                ? "bg-emerald-600 text-white"
                : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className={tab === "check" ? "" : "hidden"}>
        <CheckTab
          key={
            restoreCheck
              ? `check-${restoreCheck.nonce}`
              : incomingCheck
                ? `check-in-${incomingCheck.nonce}`
                : "check"
          }
          onSave={handleSaveCheck}
          restore={restoreCheck}
          incomingText={incomingCheck?.text}
          hasKey={hasKey}
          onOpenSettings={openSettings}
        />
      </div>
      <div className={tab === "email" ? "" : "hidden"}>
        <EmailTab
          key={restoreEmail ? `email-${restoreEmail.nonce}` : "email"}
          onSave={handleSaveEmail}
          restore={restoreEmail}
          hasKey={hasKey}
          onOpenSettings={openSettings}
        />
      </div>
      <div className={tab === "rewrite" ? "" : "hidden"}>
        <RewriteTab
          key={
            restoreRewrite
              ? `rewrite-${restoreRewrite.nonce}`
              : incomingRewrite
                ? `rewrite-in-${incomingRewrite.nonce}`
                : "rewrite"
          }
          onSave={handleSaveRewrite}
          restore={restoreRewrite}
          incomingText={incomingRewrite?.text}
          hasKey={hasKey}
          onOpenSettings={openSettings}
        />
      </div>
      <div className={tab === "detect" ? "" : "hidden"}>
        <DetectTab
          key={restoreDetect ? `detect-${restoreDetect.nonce}` : "detect"}
          onSave={handleSaveDetect}
          restore={restoreDetect}
          hasKey={hasKey}
          onOpenSettings={openSettings}
        />
      </div>
      <div className={tab === "scan" ? "" : "hidden"}>
        <ScanTab
          active={tab === "scan"}
          onSendToCheck={(text) => {
            setRestoreCheck(null);
            setIncomingCheck({ text: text.slice(0, 8000), nonce: Date.now() });
            setTab("check");
          }}
          onSendToRewrite={(text) => {
            setRestoreRewrite(null);
            setIncomingRewrite({
              text: text.slice(0, 8000),
              nonce: Date.now(),
            });
            setTab("rewrite");
          }}
        />
      </div>
      <div className={tab === "saved" ? "" : "hidden"}>
        <SavedTab
          checks={checks}
          emails={emails}
          detects={detects}
          rewrites={rewrites}
          onRestoreCheck={(check) => {
            setIncomingCheck(null);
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
            setIncomingRewrite(null);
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
        Bring your own AI key for the AI features: it is saved only in this
        browser and sent to your AI provider through this site&apos;s server
        when you use one. Scan is free and standalone — it reads text in
        your browser and uses no AI key or limit. Saved items stay in this
        browser.
      </footer>
    </main>
  );
}
