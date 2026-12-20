"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import CheckTab from "@/components/CheckTab";
import DetectTab from "@/components/DetectTab";
import EmailTab from "@/components/EmailTab";
import RewriteTab from "@/components/RewriteTab";
import ScanTab from "@/components/ScanTab";
import SavedTab from "@/components/SavedTab";
import SettingsTab from "@/components/SettingsTab";
import ThemeToggle from "@/components/ThemeToggle";
import LiquidSlider from "@/components/LiquidSlider";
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

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const TABS: Array<[Tab, string, ReactNode]> = [
  ["check", "Check", <svg key="i" {...iconProps}><path d="M4 12.5 9.5 18 20 6.5" /></svg>],
  ["email", "Email", <svg key="i" {...iconProps}><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>],
  ["rewrite", "Rewrite", <svg key="i" {...iconProps}><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="m14.5 6.5 3 3" /></svg>],
  ["detect", "Detect", <svg key="i" {...iconProps}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.2" /></svg>],
  ["scan", "Scan", <svg key="i" {...iconProps}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" /><path d="M4 12h16" /></svg>],
  ["saved", "Saved", <svg key="i" {...iconProps}><path d="M6.5 4h11v16l-5.5-4-5.5 4V4Z" /></svg>],
  // Settings is not a tab: it opens from the gear icon in the header.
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
  const [keyboardOpen, setKeyboardOpen] = useState(false);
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

  // Hide the floating mobile tab bar while the on-screen keyboard is
  // open, so it never covers the text being typed or the actions.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onResize = () => {
      setKeyboardOpen(window.innerHeight - viewport.height > 160);
    };
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  return (
    <>
      <main className="mx-auto w-full max-w-3xl px-3 pb-32 pt-3 sm:px-4 sm:pt-5 lg:max-w-4xl lg:pb-12 lg:pl-32">
      <header className="mb-4 px-1 pt-1">
        <div className="flex items-center gap-2.5">
          <h1 className="wordmark">
            Bayanly<i>.</i>
          </h1>
          <div className="flex-1" />
          <ThemeToggle />
          <button
            type="button"
            onClick={toggleSettings}
            aria-label={settingsOpen ? "Close settings" : "Open settings"}
            aria-pressed={settingsOpen}
            title={settingsOpen ? "Close settings" : "Settings"}
            className={`glass-icon-btn relative flex h-10 w-10 shrink-0 items-center justify-center ${
              settingsOpen
                ? "glass-icon-btn-active"
                : "text-stone-600 dark:text-stone-300"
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
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-stone-400 dark:bg-white"
              />
            )}
          </button>
        </div>
      </header>

      {/* Apple-style liquid sliding navigation: floating glass pill on
          mobile (hides while keyboard open), slim sidebar on desktop.
          Drag the thumb or tap; it stretches and springs into place. */}
      <div
        className={`fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 transition duration-300 lg:inset-x-auto lg:bottom-auto lg:left-5 lg:top-1/2 lg:w-[84px] lg:-translate-y-1/2 ${
          keyboardOpen
            ? "max-lg:pointer-events-none max-lg:translate-y-[150%] max-lg:opacity-0"
            : ""
        }`}
      >
        <LiquidSlider
          variant="nav"
          ariaLabel="Main tabs"
          value={settingsOpen ? previousTab : tab}
          thumbHidden={settingsOpen}
          onChange={(key) => setTab(key)}
          options={TABS.map(([key, label, icon]) => ({
            value: key,
            label,
            icon,
          }))}
        />
      </div>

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
          hasKey={hasKey}
          onOpenSettings={openSettings}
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

      <footer className="mt-6 px-1 text-center text-xs leading-relaxed text-stone-400 dark:text-stone-500">
        <a
          href="https://github.com/Afnas-shan/grammar-checker/releases/download/v1.0.0/Bayanly-v1.0.0.apk"
          className="btn-glass mb-4 inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium text-stone-700 dark:text-stone-200"
        >
          <svg
            viewBox="0 0 24 24"
            className="relative z-[1] h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
            <path d="M12 7v6m0 0 2.5-2.5M12 13 9.5 10.5" />
          </svg>
          <span className="relative z-[1]">Android app — download APK</span>
        </a>
        <br />
        Bring your own AI key for the AI features: it is saved only in this
        browser and sent to your AI provider through this site&apos;s server
        when you use one. Printed scan is free and standalone in your
        browser; handwriting scan uses your key. Saved items stay in this
        browser.
      </footer>
    </main>
    </>
  );
}
