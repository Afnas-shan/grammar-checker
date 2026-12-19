"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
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

const TABS: Array<[Tab, string, string]> = [
  ["check", "Check", "✓"],
  ["email", "Email", "✉️"],
  ["rewrite", "Rewrite", "✎"],
  ["detect", "Detect", "◎"],
  ["scan", "Scan", "📷"],
  ["saved", "Saved", "🔖"],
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
      <svg aria-hidden="true" className="absolute h-0 w-0">
        <defs>
          <filter id="bayanly-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>
      <main className="mx-auto w-full max-w-3xl px-3 pb-32 pt-3 sm:px-4 sm:pt-5 lg:max-w-4xl lg:pb-12 lg:pl-32">
      <header className="mb-3 px-1">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt=""
            width={36}
            height={36}
            className="h-10 w-10 shrink-0 rounded-2xl object-cover shadow-lg ring-1 ring-white/40 dark:ring-white/20"
          />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-lg font-bold leading-tight">
              Bayanly
              <span className="flex gap-1" aria-hidden="true">
                <span className="accent-dot bg-emerald-400 text-emerald-400" />
                <span className="accent-dot bg-amber-400 text-amber-400" />
                <span className="accent-dot bg-teal-300 text-teal-300" />
              </span>
            </h1>
          </div>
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
                : "text-neutral-600 dark:text-neutral-300"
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
        <p className="mt-1.5 text-[13px] leading-snug text-neutral-500 dark:text-neutral-400">
          Free, open-source writing assistant — bring your own AI key.
        </p>
      </header>

      {/* Liquid Glass navigation: floating bottom pill on mobile
          (hides while the keyboard is open), slim left icon sidebar
          on desktop. Animated sliding active indicator. */}
      <nav
        aria-label="Main tabs"
        className={`glass-pillbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex p-1.5 transition duration-300 lg:inset-x-auto lg:bottom-auto lg:left-5 lg:top-1/2 lg:w-[78px] lg:-translate-y-1/2 lg:flex-col lg:rounded-[28px] lg:p-2 ${
          keyboardOpen
            ? "max-lg:pointer-events-none max-lg:translate-y-[150%] max-lg:opacity-0"
            : ""
        }`}
      >
        <span
          aria-hidden="true"
          className="glass-tab-indicator glass-nav-indicator"
          style={
            {
              "--tab-index": Math.max(
                0,
                TABS.findIndex(([key]) => key === tab),
              ),
              opacity: settingsOpen ? 0 : 1,
            } as CSSProperties
          }
        >
          <span key={tab} className="nav-blob-layer" aria-hidden="true">
            <span className="nav-blob" />
            <span className="nav-satellite" />
          </span>
        </span>
        {TABS.map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? "page" : undefined}
            className={`glass-tab flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0 leading-none lg:h-16 lg:flex-none ${
              tab === key
                ? "glass-tab-active"
                : "text-neutral-600 dark:text-neutral-300"
            }`}
          >
            <span aria-hidden="true" className="text-[15px] leading-none">
              {icon}
            </span>
            <span className="whitespace-nowrap text-[10px] font-semibold tracking-tight">
              {label}
            </span>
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

      <footer className="mt-6 px-1 text-center text-xs leading-relaxed text-neutral-400 dark:text-neutral-500">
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
