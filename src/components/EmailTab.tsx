"use client";

import { useState } from "react";
import CopyButton from "./CopyButton";
import KeyBanner from "./KeyBanner";
import { newId, postJson } from "@/lib/api-client";
import type { EmailResult, SavedEmail } from "@/lib/types";

const EMAIL_TYPES = [
  "General",
  "Job application",
  "Ask for help",
  "Thank you",
  "Complaint",
  "Follow-up",
  "Meeting request",
  "Apology",
  "Ask for information",
];

const TONES = ["Professional", "Friendly", "Formal", "Short and direct"];

export default function EmailTab({
  onSave,
  restore,
  hasKey,
  onOpenSettings,
}: {
  onSave: (email: SavedEmail) => void;
  restore: { email: SavedEmail; nonce: number } | null;
  hasKey: boolean;
  onOpenSettings: () => void;
}) {
  const [emailType, setEmailType] = useState(
    restore?.email.emailType ?? "General",
  );
  const [tone, setTone] = useState(restore?.email.tone ?? "Professional");
  const [to, setTo] = useState(restore?.email.to ?? "");
  const [senderName, setSenderName] = useState("");
  const [idea, setIdea] = useState(restore?.email.idea ?? "");
  const [result, setResult] = useState<EmailResult | null>(
    restore?.email.result ?? null,
  );
  const [subject, setSubject] = useState(
    restore?.email.result.subject ?? "",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    if (!idea.trim()) {
      setError("Please write your idea in simple words first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await postJson<EmailResult>("/api/email", {
        emailType,
        tone,
        to,
        senderName,
        idea,
      });
      setResult(data);
      setSubject(data.subject);
      onSave({
        id: newId(),
        createdAt: Date.now(),
        emailType,
        tone,
        to,
        idea,
        result: data,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900";
  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400";

  return (
    <div className="space-y-4">
      {!hasKey && <KeyBanner onOpenSettings={onOpenSettings} />}
      <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold">Write a professional email</h2>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Write your idea in simple words. The AI will make it professional.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Email type</span>
            <select
              className={inputClass}
              value={emailType}
              onChange={(e) => setEmailType(e.target.value)}
            >
              {EMAIL_TYPES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Tone</span>
            <select
              className={inputClass}
              value={tone}
              onChange={(e) => setTone(e.target.value)}
            >
              {TONES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Who is it for? (optional)</span>
            <input
              className={inputClass}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="e.g. my manager, Mr. Smith, HR team"
            />
          </label>
          <label className="block">
            <span className={labelClass}>Your name (optional)</span>
            <input
              className={inputClass}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="e.g. Ahmed"
            />
          </label>
        </div>

        <label className="mt-3 block">
          <span className={labelClass}>Your idea in simple words</span>
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={5}
            maxLength={4000}
            placeholder="e.g. I want one day off next Friday because I have a doctor appointment. I will finish my work before."
            className="w-full resize-y rounded-2xl border bg-transparent dark:bg-neutral-800/40 border-neutral-300 dark:border-neutral-700 p-3 leading-relaxed outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
          />
        </label>

        <button
          type="button"
          onClick={() => void generate()}
          disabled={loading}
          className="mt-3 w-full rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {loading ? "Writing…" : "Write my email"}
        </button>

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </section>

      {result && (
        <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
          <p className={labelClass}>Subject</p>
          <p className="text-lg font-bold">{subject}</p>
          {result.alternativeSubjects.length > 0 && (
            <div className="mt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
                Other subject ideas — tap to use
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[result.subject, ...result.alternativeSubjects]
                  .filter((s, i, arr) => arr.indexOf(s) === i)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubject(s)}
                      className={`rounded-full px-3 py-1.5 text-sm transition ${
                        subject === s
                          ? "bg-emerald-600 font-semibold text-white"
                          : "bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
              </div>
            </div>
          )}

          <hr className="my-4 border-neutral-100 dark:border-neutral-800" />
          <p className="whitespace-pre-wrap leading-relaxed">{result.body}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton
              text={`Subject: ${subject}\n\n${result.body}`}
              label="Copy full email"
            />
            <CopyButton text={subject} label="Copy subject" />
            <CopyButton text={result.body} label="Copy body" />
          </div>
        </section>
      )}
    </div>
  );
}
