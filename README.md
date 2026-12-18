# Grammar Checker

A free, open-source grammar checker web app with AI. Type or paste your text and get it fixed, with every fix explained in simple words. It also writes professional emails for you.

Works in **any language**. Made with Next.js, TypeScript, and Tailwind CSS.

> **Bring your own key:** The site owner provides **no API key** and pays nothing. Each person who uses the app enters **their own** AI API key in the Settings tab. Anyone can fork this repo, deploy it, and use it with their own key.

## Features

**Check tab**
- Grammar, spelling, punctuation, clarity, vocabulary, and sentence-structure fixes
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
- Get a professional email with a subject line, plus other subject ideas
- Copy the full email, subject, or body

**Settings tab**
- Add your own API key, choose OpenAI or OpenRouter (or a custom OpenAI-compatible provider), and pick a model
- Save, clear, and test your connection

**Saved tab**
- Past checks and emails are saved in your browser (localStorage)
- Open them again, delete one, or clear all
- Nothing is saved on a server. There is no database and no login.

## How the API key works (important, simple version)

- The **owner** of the website puts **no key** in the code, in GitHub, or in hosting settings. There is no owner key to steal.
- Each **visitor** pastes their own key in Settings. The key is saved **only in that visitor's browser** (localStorage), on their own device.
- When a visitor taps Check, their browser sends the key to this app's server, and the server forwards it to the AI provider (OpenAI/OpenRouter) to do the check. This app's code **does not store or log keys** — it only passes them through for that one request.
- Each person pays only for their own use. A small model like `gpt-4o-mini` costs very little.
- **Safety note for visitors:** because the key passes through the website's server, only enter your key on websites you trust — best is your own deployment. A dishonest site owner could change the code to steal keys. This open-source code does not, and you can read it to check.
- Set a **spending limit** in your provider dashboard so you can never be charged more than you choose.
- If your key ever leaks, delete it on the provider website immediately and make a new one.

## Making it public safely

Making this GitHub repository **public** is safe and normal:

- There is **no API key in the code**, so nobody can steal one from GitHub.
- Your deployed website can also be public: visitors use **their own** keys, so they cannot spend your money.
- Built-in protection: per-IP rate limiting (default 60 AI requests per hour per visitor) and text-length limits stop one person or bot from hammering your server. You can change the limits with the optional `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MINUTES` env variables.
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
git commit -m "First commit: Grammar Checker"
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
5. Go to the **Settings** tab, paste your own API key, tap **Save**, then **Test connection**.

Optional: copy `.env.example` to `.env.local` only if you want to change the rate limits.

## Get your own AI API key

Pick one provider. Any OpenAI-compatible provider works.

**OpenAI**
1. Go to [platform.openai.com](https://platform.openai.com) and sign in.
2. Add a small amount of credit (Billing) and set a spending limit.
3. Go to **API keys** → **Create new secret key**. Copy it.
4. In the app's Settings: provider **OpenAI**, paste the key, model `gpt-4o-mini`.

**OpenRouter** (many models, one key)
1. Go to [openrouter.ai](https://openrouter.ai) and sign in.
2. Add credit, set a limit, then create a key under **Keys**.
3. In the app's Settings: provider **OpenRouter**, paste the key, model `openai/gpt-4o-mini`.

## Deploy free on Vercel (put it online)

No environment variables or API key are needed for deployment — visitors bring their own keys.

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
│   │   ├── page.tsx            # Main page with the four tabs
│   │   ├── layout.tsx          # Page title and layout
│   │   ├── globals.css         # Global styles (Tailwind)
│   │   └── api/
│   │       ├── check/route.ts  # AI grammar check
│   │       ├── email/route.ts  # AI email writer
│   │       ├── define/route.ts # AI dictionary
│   │       └── test/route.ts   # Test visitor's API key
│   ├── components/
│   │   ├── CheckTab.tsx        # Check tab UI
│   │   ├── EmailTab.tsx        # Write email tab UI
│   │   ├── SavedTab.tsx        # Saved history UI
│   │   ├── SettingsTab.tsx     # Bring-your-own-key settings
│   │   ├── KeyBanner.tsx       # "Add your key" first-run prompt
│   │   ├── ScoreBars.tsx       # Score display
│   │   ├── DictionaryModal.tsx # Tap-a-word dictionary
│   │   └── CopyButton.tsx      # Copy to clipboard button
│   └── lib/
│       ├── ai.ts               # Server-side AI calls (visitor's key, never stored)
│       ├── protection.ts       # Per-IP rate limiting
│       ├── api-client.ts       # Browser → API helper
│       ├── stats.ts            # Word count, readability, reading time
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
- History is saved only in the visitor's browser.

## Scripts

| Command         | What it does                        |
| --------------- | ----------------------------------- |
| `npm run dev`   | Run locally for development         |
| `npm run build` | Build the production version        |
| `npm run start` | Run the production build            |
| `npm run lint`  | Check code style with ESLint        |

## License

MIT — see the [LICENSE](LICENSE) file. This is open source: anyone can use, copy, change, fork, and share this code freely. You may edit the copyright line in `LICENSE` to put your own name.
