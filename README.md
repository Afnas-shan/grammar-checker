<div align="center">

<img src="public/logo.svg" alt="Bayanly logo" width="160" />

# ✍️ Bayanly

**Your free, open-source writing assistant.**

*The Grammarly-style checker you can host yourself — bring your own AI key, and the owner pays nothing.*

*Bayanly — from “bayan”, meaning clear expression: writing that says exactly what you mean.*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue.svg)](https://www.typescriptlang.org)
[![Bring your own key](https://img.shields.io/badge/API-Bring%20your%20own%20key-c9a96a.svg)](#how-the-api-key-works-important-simple-version)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-c9a96a.svg)](#contributing)

🌐 [**Official Website / Live Demo**](https://grammar-checker-one.vercel.app) | 📱 [**Android APK**](#-android-app-apk) | 📖 [**Documentation**](#features)

</div>

---

Writing clearly matters. But fixing your grammar shouldn't mean paying for a premium subscription every month, or giving your text and your money to a big company.

**Bayanly** is a free, open-source web app that fixes your writing with AI. Type or paste your text and get it corrected, with **every fix explained in simple words**. It also writes professional emails for you, checks your tone, rewrites and translates text, estimates whether a text was written by AI or a human, copies text from photos and screenshots, and works in **any language** — with one big difference from the paid tools: **you bring your own AI key**, so nobody can spend the site owner's money, and anyone can host their own copy for free.

> **Bring your own key:** The site owner provides **no API key** and pays nothing. Each person who uses the app enters **their own** AI API key in Settings (the gear icon at the top, next to the theme button). Anyone can fork this repo, deploy it, and use it with their own key.

👉 **Try it now:** the official live website is **[grammar-checker-one.vercel.app](https://grammar-checker-one.vercel.app)** — open it and tap **Free basic check** straight away (no key needed), or add your own AI key in Settings for deep AI corrections.

## 📱 Android app (APK)

Prefer an app icon on your home screen? Download the Android APK:

⬇️ **[Download Bayanly-v1.0.0.apk](https://github.com/Afnas-shan/grammar-checker/releases/download/v1.0.0/Bayanly-v1.0.0.apk)** (GitHub Release v1.0.0)

- **Install:** open the downloaded file and allow **“install unknown apps”** for your browser/file manager when Android asks.
- The APK is a lightweight WebView wrapper of the live website, so every feature works exactly as on the web — grammar check, emails, rewrite/translate, AI detect, and Scan with camera/gallery. **Internet is required.**
- Same bring-your-own-key design: add your own AI key in Settings (free Gemini/Groq/OpenRouter presets included); the **free basic check and printed Scan work with no key**.

## ✨ Why Bayanly?

- 🔒 **Private by design** — your history and your API key stay in **your browser**. There is no database, no login, and nothing is saved on a server.
- 💸 **Free to host, free to share** — bring-your-own-key means visitors pay only for their own use. The owner can make the site public with zero risk to their API credit.
- 🆓 **Free basic check, no key needed** — an on-device rule engine fixes everyday spelling, spacing, capitalisation and common grammar mistakes instantly, with no API key, no limit and no setup. Perfect for sharing with friends and family; add a free AI key only when you want deep corrections.
- 🧭 **Context-aware** — Bayanly detects Email / Formal / Casual / Technical / Social writing and adjusts strictness: slang is fine in a chat, formal email is checked strictly, code terms are respected.
- ✨ **Continue writing** — tap Continue and the AI carries on your text in the same language and style, streaming in as it writes; Insert, copy, regenerate or discard.
- 🌍 **Any language** — check and rewrite text in English or any other language the AI model supports.
- 🧒 **Simple explanations** — every fix is explained in easy words, so you learn while you write.
- ✉️ **Email writer built in** — turn a rough idea into a professional email with a subject line; the email appears as it is written, with progress and a Cancel button.
- ✍️ **Rewrite & Translate** — tap Improve, Rephrase, Shorten, Expand, Friendly, Formal or Professional, or translate between 20 languages, then Insert the result back or copy it.
- 📷 **Scan** — copy text from any photo, screenshot, paper, book or handwriting, then copy, download, share, or send it to Check/Rewrite. Printed scan is standalone and free in your browser (no AI key or limit); handwriting scan uses your own AI key/model.
- 🤖 **AI or Human? estimate** — paste a text and get a percentage estimate with the signs explained in simple words. It is only an estimate, never proof (see below).
- 🛠️ **Yours to change** — MIT licensed. Fork it, deploy it, make it your own.

## Features

- 🌙 **Dark mode** — tap the theme button in the header to switch between System, Light, and Dark. Your choice is saved in your browser, and System follows your phone/computer setting.
- 🫧 **Editorial Liquid Glass UI** — flat neutral background (near-black in dark mode, neutral white in light mode), bold editorial hero type, neutral glass tabs/chips with Apple-style liquid sliding thumb (drag it: stretches, magnifies, springs into place), and champagne ivory with a muted-gold rim reserved only for the main action button on each screen. Respects reduced-motion settings.
- 🗑️ **Clear button on every tab** — one tap empties the current inputs and result so you can start fresh (no backspacing everything); your saved history is kept.

**Check tab**
- **Free basic check** (no API key): instant on-device fixes for common misspellings, missing apostrophes, spacing, capitalisation, a/an, repeated words and common grammar patterns (could of → could have, more better → better, they was → they were…), plus style suggestions for passive voice, weak words and very long sentences. Casual/social text is checked gently — chat shorthand is left alone
- **✨ AI check** (your own key): deep grammar, spelling, punctuation, clarity, vocabulary, and sentence-structure fixes
- **Context badge**: detected Email / Formal / Casual / Technical / Social writing, passed to the AI so strictness and tone adapt
- **✨ Continue**: AI autocomplete that continues your text (1–3 sentences, same language/style), streamed with progress; Insert / Copy / Regenerate / Discard
- Every fix explained in simple words
- Tone detection (Friendly, Formal, Frustrated, …)
- Formal / Friendly / Concise rewrites
- Writing goals: audience, formality, domain
- Scores: overall, correctness, clarity, engagement, delivery
- Readability, word/sentence count, and reading time
- Tap any word in the corrected text for a dictionary (meaning, similar words, example)
- Copy and "Use this text" buttons, optional auto-check while you type

**Write email tab**
- Pick the email type and tone, say who it is for, write your idea in simple words
- The email streams in as the AI writes it, with a progress indicator, elapsed seconds, and a Cancel button (thinking/free models can still take a little while before the first words appear; if a provider cannot stream, it falls back automatically)
- Get a professional email with a subject line, plus other subject ideas
- Copy the full email, subject, or body

**Rewrite tab (Rewrite / Translate)**
- Like a writing-assistant keyboard: type or paste text, then tap a style chip — **Improve, Rephrase, Shorten, Expand, Friendly, Formal, Professional** — and the AI rewrites it in that style, in the same language
- **Translate** segment: pick a target language (20 included — Arabic, Hindi, Malayalam, Tamil, Urdu, Spanish, French, and more); the source language is detected automatically
- **Insert** puts the result back into the text box so you can rewrite or translate it again; **Regenerate** tries again; **Copy** copies the result
- Word count before → after is shown

**AI Detect tab ("AI or Human?")**
- Paste a text and get an estimate: percentage likely AI, a verdict (Likely human / Mixed / Likely AI), and a confidence level
- The signs it noticed, explained in simple words (each one leans AI, Human, or Neutral)
- Paragraph-by-paragraph percentages for longer texts
- ⚠️ **Honest warning:** this is only an **estimate**, not proof. AI detectors are often wrong — human writing can look like AI, and AI writing can look human. Never use the result alone to accuse or punish anyone at school or work. Longer text (100+ words) gives a better estimate than short text.

**Scan tab (copy text from an image)**
- Tap **Camera**, **Gallery** or **Paste**, or drag/paste a screenshot onto the tab — scanning starts automatically, with a progress bar and a Cancel button
- **Printed / Screenshot mode** is fully standalone: text is read **in your browser** with **no AI API, no API key, no cost and no limit** — scan as much as you like, even without adding a key
- It uses the open-source [Tesseract.js](https://github.com/naptha/tesseract.js) engine. Languages: English + Arabic (default), English, Arabic, Hindi, Malayalam, Tamil, Urdu, Spanish, French. Pick the language that matches your image; changing it re-scans the current image. The first printed scan downloads the engine and language files once (a few MB) from the Tesseract.js CDN; your browser caches them
- **Handwriting mode** uses your own AI key and a vision-capable model (LLM vision, e.g. free Gemini 3.8 Flash, GPT-5.5, GPT-4.1, or Groq Qwen 3.8 27B) to transcribe handwriting in any language/script, preserving lines and lists. It uses a small amount of your AI limit per scan; printed scans stay free. No big model download
- **Handwriting scan failed / model busy?** Free OpenRouter models (`openrouter/free`, `:free`) can be busy or unable to read handwriting — the app retries once automatically, then tap **Scan text** again, or switch to **Gemini FREE** in Settings (best for handwriting) or OpenAI GPT-5.5. A “no credit” error means a paid model is selected; pick a free preset instead
- **Exact copy** keeps the lines as shown; **Clean text** joins wrapped lines into full sentences (both are done locally, switching is instant)
- **Select part:** drag a box on the image to copy only that part (drag the corners to adjust, drag inside to move), then tap **Scan selected part** — no need to extract the whole page. Works in both modes
- Edit the result, then **Copy**, **Download .txt**, **Share**, or **Send to Check / Rewrite**. **Clear** removes the current image and text (All Scans history is kept)
- **All Scans** history (photo thumbnail, text and date) with search, restore, delete and clear-all — saved only in your browser (newest 30)
- Privacy: printed-scan images **never leave your browser**; handwriting images are sent to your AI provider through this site's server and are not stored. Long info notes shrink to a small ⓘ button after a few seconds — tap it to read again. Small mistakes are possible in both modes — check names and numbers before using the text

**Settings (gear icon ⚙ at the top, next to the theme button — tap to open, tap again to close)**
- Add your own API key and choose a provider preset: **OpenAI** (paid, best quality), **Gemini (free)**, **Groq (free)**, **OpenRouter (free models)**, or **Custom** (any OpenAI-compatible provider). Tapping a preset fills in its base URL and a recommended default model; each provider needs its own key, and a “Get a free key” link is shown for the free providers
- Tap **Load models** to see a short list of recommended models for that provider (OpenAI: GPT-6, GPT-5.6, GPT-5.5, GPT-4.1, o3, o4-mini; Gemini: 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite; Groq: GPT-OSS 120B/20B and Qwen 3.8 27B for handwriting; OpenRouter: Free Models Router plus the GPT list — dated snapshot ids like `o3-2025-04-16` count too; models your account cannot use are greyed out as “Not available on your account”, free models are marked **FREE**) and tap one to choose it; typing a model name manually is still possible
- Save, clear, and test your connection

**Saved tab**
- Past checks, rewrites, translations, emails, and AI detections are saved in your browser (localStorage); scans have their own All Scans history in the Scan tab
- Open them again, delete one, or clear all
- Nothing is saved on a server. There is no database and no login.

## How the API key works (important, simple version)

- The **owner** of the website puts **no key** in the code, in GitHub, or in hosting settings. There is no owner key to steal.
- Each **visitor** pastes their own key in Settings. The key is saved **only in that visitor's browser** (localStorage), on their own device.
- When a visitor taps Check, their browser sends the key to this app's server, and the server forwards it to the AI provider (OpenAI, Gemini, Groq, OpenRouter, or a custom provider) to do the check. This app's code **does not store or log keys** — it only passes them through for that one request.
- Each person pays only for their own use. A small model like `gpt-4o-mini` costs very little.
- **Safety note for visitors:** because the key passes through the website's server, only enter your key on websites you trust — best is your own deployment. A dishonest site owner could change the code to steal keys. This open-source code does not, and you can read it to check.
- Set a **spending limit** in your provider dashboard so you can never be charged more than you choose.
- If your key ever leaks, delete it on the provider website immediately and make a new one.

## Making it public safely

Making this GitHub repository **public** is safe and normal:

- There is **no API key in the code**, so nobody can steal one from GitHub.
- Your deployed website can also be public: visitors use **their own** keys, so they cannot spend your money.
- Built-in protection: per-IP rate limiting (default 60 AI requests per hour per visitor), text-length limits stop one person or bot from hammering your server. You can change the limits with the optional `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MINUTES` env variables.
- The `.gitignore` blocks `.env` files from Git. Keep it that way, and never paste any key into code, screenshots, or issues.

## Put this project on GitHub

First, create an empty repository:

1. Go to [github.com](https://github.com) and sign in (make a free account if you don't have one).
2. Click the **+** at the top right → **New repository**.
3. Name it `grammar-checker`. Choose **Public** (open source) or **Private**.
4. Do **not** tick "Add a README" (this project already has one).
5. Click **Create repository**.

Then add the files. Pick **one** of these two ways:

### Way 1: Upload on the GitHub website (easiest, no commands)

1. Unzip `GrammarChecker-GitHub.zip` on your computer. You get a folder called `grammar-checker`.
2. Open that folder. Select **everything inside it** (files and folders like `src`, `package.json`, `README.md`, …).
3. On your new GitHub repository page, click **uploading an existing file** (or **Add file → Upload files**).
4. Drag the selected files into the page. Wait for the upload to finish.
5. Click **Commit changes**.

> Note: files that start with a dot (`.env.example`, `.gitignore`) are hidden on some computers. On Mac press `Cmd + Shift + .` to show them. On Windows, turn on "Hidden items" in File Explorer.

### Way 2: Git commands (if you use Git)

```bash
cd grammar-checker
git init
git add .
git commit -m "First commit: Bayanly"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/grammar-checker.git
git push -u origin main
```

Change `YOUR-USERNAME` to your GitHub username.

## Run it on your computer

You need [Node.js](https://nodejs.org) (version 20 or newer). No API key or `.env` file is needed to start the app.

1. Open a terminal in the `grammar-checker` folder.
2. Install the packages:

   ```bash
   npm install
   ```

3. Start the app:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.
5. Tap the **gear icon** at the top to open Settings, paste your own API key, tap **Save**, then **Test connection**.

Optional: copy `.env.example` to `.env.local` only if you want to change the rate limits.

## Get your own AI API key

Pick one provider. Any OpenAI-compatible provider works.

**OpenAI**
1. Go to [platform.openai.com](https://platform.openai.com) and sign in.
2. Add a small amount of credit (Billing) and set a spending limit.
3. Go to **API keys** → **Create new secret key**. Copy it.
4. In the app's Settings: provider **OpenAI**, paste the key, model `gpt-4o-mini`.

**Gemini** (free — best free choice, reads handwriting)
1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and sign in with a Google account. No card needed for the free tier.
2. Create an API key and copy it.
3. In the app's Settings: tap **Gemini (free)**, paste the key (the base URL and `gemini-3.8-flash` model are filled in for you), tap **Save**, then **Test connection**.
4. Privacy note: on Gemini's free tier, Google may use what you send to improve its products — avoid private documents.

**Groq** (free — very fast for grammar)
1. Go to [console.groq.com/keys](https://console.groq.com/keys) and sign in. No card needed for the free tier (daily limits apply).
2. Create an API key and copy it.
3. In the app's Settings: tap **Groq (free)**, paste the key (base URL and `openai/gpt-oss-120b` are filled in), tap **Save**, then **Test connection**. For handwriting, load the model list and pick **Qwen 3.8 27B** (vision).

**OpenRouter** (many models, one key, free models available)
1. Go to [openrouter.ai](https://openrouter.ai) and sign in.
2. Create a key under **Keys** (no card needed for free models, about 50 free requests a day; adding credit raises limits).
3. In the app's Settings: tap **OpenRouter**, paste the key, model `openrouter/free` (Free Models Router) or pick a model ending in `:free`.

## Deploy free on Vercel (put it online)

No environment variables or API key are needed for deployment — visitors bring their own keys. The official deployment lives at **[grammar-checker-one.vercel.app](https://grammar-checker-one.vercel.app)**; follow these steps to make your own copy.

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **Add New → Project**.
3. Choose your `grammar-checker` repository and click **Import**.
4. Click **Deploy**. After a minute, Vercel gives you a public link like `https://grammar-checker-xyz.vercel.app`.
5. Open the link, go to **Settings**, and add your own key. Share the link with anyone — each person adds their own key and pays for their own use.

Every time you push new code to GitHub, Vercel updates the site automatically.

## Project structure

```
grammar-checker/
├── src/
│   ├── app/
│   │   ├── page.tsx            # Main page: six tabs + Settings gear icon
│   │   ├── layout.tsx          # Page title and layout
│   │   ├── icon.tsx            # App icon (512px PNG, generated)
│   │   ├── apple-icon.tsx      # iPhone home-screen icon (generated)
│   │   ├── opengraph-image.tsx # Share-preview image (generated)
│   │   ├── manifest.ts         # Installable web-app manifest
│   │   ├── globals.css         # Global styles (Tailwind)
│   │   └── api/
│   │       ├── check/route.ts  # AI grammar check (context-aware)
│   │       ├── complete/route.ts # AI Continue writing (streaming)
│   │       ├── email/route.ts  # AI email writer
│   │       ├── define/route.ts # AI dictionary
│   │       ├── detect/route.ts # AI-or-human estimate
│   │       ├── rewrite/route.ts # AI rewrite styles
│   │       ├── translate/route.ts # AI translation
│   │   │       ├── scan/route.ts       # Handwriting scan (LLM vision, BYOK)
│       ├── models/route.ts   # List models for visitor's key
│   │       └── test/route.ts   # Test visitor's API key
│   ├── components/
│   │   ├── CheckTab.tsx        # Check tab UI
│   │   ├── EmailTab.tsx        # Write email tab UI
│   │   ├── DetectTab.tsx       # AI-or-human estimate tab UI
│   │   ├── RewriteTab.tsx      # Rewrite / Translate tab UI
│   │   ├── ScanTab.tsx         # Scan tab UI + All Scans history
│   │   ├── SavedTab.tsx        # Saved history UI
│   │   ├── SettingsTab.tsx     # Bring-your-own-key settings
│   │   ├── KeyBanner.tsx       # "Add your key" first-run prompt
│   │   ├── ScoreBars.tsx       # Score display
│   │   ├── DictionaryModal.tsx # Tap-a-word dictionary
│   │   ├── CopyButton.tsx      # Copy to clipboard button
│   │   ├── InfoNote.tsx        # Info note that shrinks to an ⓘ button
│   │   └── ThemeToggle.tsx     # Light / Dark / System theme button
│   └── lib/
│       ├── ai.ts               # Server-side AI calls (visitor's key, never stored)
│       ├── protection.ts       # Per-IP rate limiting
│       ├── providers.ts        # Provider presets (OpenAI/Gemini/Groq/OpenRouter/Custom) + model lists
│       ├── basic-check.ts      # Free on-device basic check + context detection (original rules)
│       ├── api-client.ts       # Browser → API helper
│       ├── stats.ts            # Word count, readability, reading time
│       ├── scan.ts             # Scan languages + Exact/Clean text formatting
│       ├── storage.ts          # localStorage: history + settings
│       └── types.ts            # TypeScript types
├── .env.example                # Optional settings only (no secrets)
├── .gitignore                  # Keeps secrets and build files out of Git
├── LICENSE                     # MIT license
├── package.json
└── README.md                   # This file
```

## How it works

- The visitor's key, base URL, and model are saved in their browser's localStorage.
- The browser sends the text plus those settings (in headers) to this app's API routes.
- The server checks the rate limit and input length, forwards the request to the AI provider, and returns the answer. Keys are never stored or logged on the server.
- The AI must answer with JSON. The server checks the answer and cleans it before sending it back.
- Printed scan does not use the AI API at all: OCR runs in the visitor's browser (Tesseract.js, dynamically loaded only when Scan is used; engine/language files download once and are cached). The image is never uploaded. Handwriting scan sends the image to the visitor's own AI provider through `/api/scan` (their key/model, small limit use) and stores nothing server-side; only a small thumbnail is kept, in the visitor's browser.
- History is saved only in the visitor's browser.
- The free basic check never leaves the browser: it is an original rule engine in `src/lib/basic-check.ts` (no dictionary download, no network), so it works instantly for anyone, even with no API key. The dual-layer idea — a free local engine under optional AI — was inspired by open-source writing tools; all Bayanly code and word lists are original.

## Scripts

| Command         | What it does                        |
| --------------- | ----------------------------------- |
| `npm run dev`   | Run locally for development         |
| `npm run build` | Build the production version        |
| `npm run start` | Run the production build            |
| `npm run lint`  | Check code style with ESLint        |

## Contributing

Pull requests are welcome! Fork the repo, make your change, and open a PR. Please never commit an API key — this project is bring-your-own-key by design.

## License

MIT — see the [LICENSE](LICENSE) file. This is open source: anyone can use, copy, change, fork, and share this code freely. You may edit the copyright line in `LICENSE` to put your own name.
