[Português](README.md) | **English**

# EasyBoardGame

A chat that answers board game rules questions using **only the official rulebook**, and shows the section and page behind
each answer so you can check it.

**[Open the site](https://easyboardgamevercelapp.vercel.app/en)**: you can ask for free, with no sign-up, in English or Portuguese.
A study and portfolio project, open source and non-profit. In the code it is called RuleBot.

![The site's catalog with four games: 6: Siege, Coup, Dixit and Splendor](docs/img/catalogo-en.webp)

## The case

### The problem

Everyone has stopped a game to look up a rule. Asking a general chatbot is quick, but it can mix up editions, make up a rule and
sound just as confident. Here the bot only states what is in the rulebook, says which page it came from and, when the rule isn't
there, opens with "I couldn't find this in the rulebook".

![An answer in the chat, with a section and page badge next to each rule](docs/img/resposta-pt.webp)

*The chat screen, in Portuguese, with the fictional game that ships with the code.*

### How I decide whether it is good

With answer tests (evals), not impressions. There are **204 questions with an answer key**, and some of them are traps: questions
the rulebook does not answer. A game only goes in with 100% of the traps and of the icon questions, no made-up pages and
at least 90% of the rest. Decision
rules are written before measuring.

| Decision | What the numbers showed |
|---|---|
| Model | Haiku 5.5 and Sonnet 5.5 tied at 72 of 73. The 73 questions cost about US$ 0.05 on Haiku and US$ 0.96 on Sonnet. Haiku stayed |
| Understanding other names (such as "stamina" for the rulebook's own term) | The new prompt plus a per-game list of names went from 143 to 155 correct out of 159 |
| RAG or full rulebook | Similar accuracy on single questions; RAG was worse in conversations. Each one stayed where it works best (below) |

### RAG or the full rulebook?

Small rulebooks go into the prompt whole, with caching. The largest one is about 48 thousand tokens, and that is where I compared both
approaches, on 83 single questions with the same model:

| | RAG (4 rounds) | Full rulebook (3 rounds) |
|---|---|---|
| Correct answers | 320 of 332 (96.4%) | 238 of 249 (95.6%) |
| Traps handled | 87 of 88 | 64 of 66 |
| Median time | 3.4 s | **1.8 s** |
| Cost per question, warm cache | US$ 0.0010 | **US$ 0.0008** |
| Cost per question, cold cache (calculated) | **US$ 0.0012** | US$ 0.0064 |

The accuracy gap is small and may be luck. What RAG buys is cost when the cache is cold, the usual case on a low-traffic site. So it
answers **only the first question** of a conversation, and only for the large rulebook. If the search fails, the full rulebook
answers. The full measurement and its limits are in
[docs/decisions/rag-vs-full-context.md](docs/decisions/rag-vs-full-context.md) (in Portuguese).

### What went wrong

- **RAG took back correct answers.** On the second question of a conversation, if the earlier rule wasn't in the search results, the bot
  said it wasn't in the rulebook: 5 of 11 conversations. A better search brought that down to 1 of 11 but didn't fix it. The way out
  was sending the full rulebook from the second question on.
- **A prompt tweak broke something else.** An instruction to stop the bot from mentioning "excerpts" dropped the full-rulebook mode from
  44 to 41 correct out of 44. The evals caught it before release, and it was reverted.
- **The A/B experiment ended inconclusive.** It was closed early because the new prompt would change both versions. The main metric was
  never looked at.
- **Known defect:** in 5 of 612 answers, the bot quoted its internal list of other names as if it were part of the rulebook. Two attempts
  to fix it got more traps wrong, and neither shipped.

### What it costs to run

The free trial is capped at **US$ 5 a month**, with limits per person, per network and per day, plus a limit on the Anthropic account. If
the database that counts questions fails, the free trial stops instead of spending without control. Past the limit, people can use
their own key, which stays in their browser.

### What was left out

- **Real usage:** the test with players is just starting. There is no usage number that means anything yet.
- **Gemini and GPT:** they work with your own key, but haven't been through the evals yet.
- **Android app:** [catalog and chat are done](https://github.com/RafaelNAIP/EasyBoardGame-Android), but it hasn't been tested on a real phone.

### How it was built

Next.js 15, TypeScript, AI SDK 5, Claude, Postgres with pgvector (Neon), Better Auth, next-intl, PostHog and a Python ingestion pipeline.
Tests come before code: over 2,600 unit and component tests, 38 end-to-end and 43 in Python. The code was written with AI assistants
(Claude Code and Codex); product, spending and release decisions are mine. The numbers for each phase are in
[docs/RESULTADOS.md](docs/RESULTADOS.md), and what is left is in [PLANO.md](PLANO.md) (both in Portuguese).

## Running it

Requirements: Node 20+ (CI uses Node 24).

```bash
npm install
cp .env.example .env.local
```

Open `.env.local`, fill in **`ANTHROPIC_API_KEY`** with your Claude API key
(create one at https://console.anthropic.com → *API Keys*) and keep **`ALLOW_SERVER_KEY=true`**.
`.env.local` is in `.gitignore`; never commit the key.

**Bring your own key.** Outside the free test (below), the site pays for nobody's questions: each
person sends their own key in the `x-llm-key` header. An Anthropic (Claude), Google (Gemini) or OpenAI (GPT) key works:
the provider comes from the model name (`claude-…`, `gemini-…`, `gpt-…`), and the "Key and model"
panel keeps one key per provider, only in the browser. Without a key
and without the free test, the route answers 401 and the model is never called. With `ALLOW_SERVER_KEY=true`, requests without a key use the server key
of `LLM_PROVIDER` (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` or `OPENAI_API_KEY`; local
use and evals). **In production (Vercel) do not set `ALLOW_SERVER_KEY`** (it defaults to `false`)
nor the keys: if the flag is turned on in a Vercel deploy (production or preview), the server rejects
the configuration and nobody can use the server key.

**Free test (Phase G, live since 2026-12-21).** The route serves people who send no key, with a
US$ 5 monthly cap (plan in [docs/PLANO-TESTE-GRATIS.md](docs/PLANO-TESTE-GRATIS.md), in Portuguese),
but it only turns on with `FREE_API_KEY` (the key of a workspace made for the test, with a monthly
limit), `FREE_TIER_SECRET` (32 characters or more; signs the person's cookie and hides person and IP in
the database) and `DATABASE_URL` (migrations 0005 and 0006 applied). Without the first two the site is as before;
with only one of them, or without the database, the server does not start; `FREE_TIER=off` switches it
off without an error. It serves only requests from the site itself (`Origin` header), always with Haiku
5.5 and effort low (the mode, whole manual or RAG, follows the same rule as with your own key). The screen (G3) reads the balance from `GET /api/free` (read only: it
reserves nothing, calls no model, sets no cookie, `Cache-Control: no-store`; it answers `{ "enabled": false }`
with the free test off or the database failing or slow, and, when on, `limit`, `questionsLeft` and, if blocked,
the same `code` and `resetsAt` as the POST). With no key of their own and the free test on, the chat opens
ready, with the day's "tokens"; at the limit a card leads to the person's own key.

**Free-test invites (G4).** A shop or community gets a `/convite/<code>` link (and a QR code): whoever
opens it gets the signed `rb_invite` cookie (the invite's id, never the code), 15 questions a day
instead of 5, no per-IP limit, and the cost goes to the invite's own balance (US$ 1.50 a month). The
invite is checked in the database on every question: turning it off works at once and the person falls
back to the open test (the cookie is deleted). Opening the link spends no question; a wrong, expired or
turned-off code leads to the catalog with the same notice, without saying why. With `--mostrar-nome` the
screen says "Acesso oferecido por Loja X" ("Access offered by Shop X"). Whoever manages the invites uses,
with `DATABASE_URL` in `.env.local` (and `FREE_TIER_SECRET`, only so `listar` can show the spend):

```
npm run convite -- criar "Group name" [--dias 30] [--mostrar-nome] [--url https://...]
npm run convite listar
npm run convite -- renovar <id> [--dias 30]
npm run convite trocar <id>      # new code; the old link stops working
npm run convite desligar <id>
npm run convite ligar <id>
```

`criar` and `trocar` print the link once (only the hash stays in the database) and write the QR code as
a 10 cm SVG in the git-ignored `convites/` folder (made locally, never by an outside service). The base
address is `--url`, the `SITE_URL` variable or the published site. The command warns when more than 2
invites are on: the US$ 5 cap only holds the open test (US$ 2) and two invites. Output is Portuguese only.

**Limits.** Each question is capped at 2000 characters and only the last 20 messages of the
conversation go to the model (`lib/core/limits.ts`). The per-IP request limit lives in the Vercel
firewall, not in the code: in the project dashboard, *Firewall → Configure → New Rule*, condition
*Request Path* equals `/api/chat`, action *Rate Limit* by IP (e.g. 20 requests every 60 s). The
Hobby plan allows 1 rate limiting rule per project.

```bash
npm run dev        # http://localhost:3000
npm test           # Vitest ("unit" and "components" projects)
npm run typecheck  # tsc --noEmit (strict)
npm run lint       # ESLint 9 (eslint-config-next, flat config in eslint.config.mjs)
npm run knip       # unused files, exports and dependencies (knip.json)
npm run test:e2e   # Playwright in the browser, against the production build (fake model, no tokens)
npm run storybook  # component catalog at http://localhost:6006
npm run eval       # evals against the running /api/chat (spends tokens)
npm run revisar -- <id>  # review one game for a Pull Request (asks before spending)
```

Evals: with `npm run dev` running, `npm run eval` asks every question through the real route:
- the standard questions of each game;
- each game's `manuais/<id>/gabarito.json` (its test questions).

It grades the answers, prints ✓/✗ per case and shows whether each game was approved or
rejected. It also writes `evals/results/<date>.json`. `npm run eval -- <id>` runs a single
game. Another port: `EVAL_BASE_URL=http://localhost:3100 npm run eval`. `EVAL_CONCURRENCY`
(default 2) limits concurrent questions. Exits with code 1 if any case fails.
Changed the grading or the test questions? `npm run eval:regrade` regrades the last saved run
without spending tokens (or `npm run eval:regrade -- evals/results/<file>.json` for a specific one).

E2E: `npm run test:e2e` runs `npm run build && npm run start` on port 3107 and opens Playwright's
Chromium (the first time: `npx playwright install chromium`). The smoke flow, in both languages, is
home → example game → question → streamed answer with a page citation, and it fails on any browser
console error. The LLM is a fake model (`E2E_FAKE_LLM=1`, picked only in
`lib/server/container.ts`): no tokens are spent and PostHog stays off. `playwright.config.ts` sets
every variable, so your `.env.local` is left out. `E2E_FAKE_LLM=1` is refused on a Vercel deploy
(the build fails). The E2E also covers the error screens (no key, long question, hourly limit), each provider's key panel, language switching and the smoke flow on a phone (the `mobile` project). The error screens come from a second server on port 3108, with no server key and `E2E_QUESTION_LIMIT=1` (one question per IP per hour, in-memory counter); that variable is refused on a Vercel deploy, like `E2E_FAKE_LLM`. A third server, on port 3109, runs with sign-in **on** (dummy OAuth apps and database) and checks that, without signing in, the chat and the catalog work as before. The E2E rebuilds `.next/`. On GitHub, the `check` job runs, in this order: `lint`, `typecheck`, `knip`, `test`, `validar --publicar`, `build`, `build-storybook` and `test:e2e`.

## Adding a board game

Each game is a folder in `manuais/`. There is no upload and no database: the game shows up in
the catalog as soon as the folder is committed and the app is deployed again.

```
manuais/<game-id>/
  meta.json      # catalog metadata (validated with Zod)
  clean.md       # the whole manual, in Markdown, in the format described below
  gabarito.json  # the game's test questions (optional, recommended)
  outros-nomes.json  # equivalent names for the manual's terms (optional)
```

The step-by-step guide with a ready-made AI prompt is also on the site's `/en/tutorial` page, and
the contribution flow is in [CONTRIBUTING.en.md](CONTRIBUTING.en.md).

### Step by step
1. **Pick the `<game-id>`:** a slug with `a-z`, `0-9` and hyphens (e.g. `ticket-to-ride`).
   It becomes the URL `/jogo/<game-id>`.
2. **Create `manuais/<game-id>/meta.json`** (the `id` must be **equal** to the folder name).
3. **Create `manuais/<game-id>/clean.md`** following the structure below. The prompt in
   [docs/PROMPT-CLEAN-MD.en.md](docs/PROMPT-CLEAN-MD.en.md) guides an AI conversation that builds it.
   In Claude Code, the `/criar-manual` skill (`.claude/skills/criar-manual/`) builds the three files
   from the PDF in `manuais-fonte/<game-id>/manual.pdf`, asking about each icon with its page.
4. **Validate:** `npm run validar <game-id>` checks the format without spending tokens:
   - glossary at the top;
   - every `[marker]` defined in the glossary;
   - no stray symbols or notes inside brackets;
   - pages in order;
   - a valid `meta.json`;
   - a valid `outros-nomes.json`, if present (a non-empty list of objects with a manual term
     `termo` and equivalent `nomes`, no names shared by different terms or extra fields).

   It also shows the estimated size and the cache cost. `npm test` runs the same validator on
   every game.
5. **Check it in the app:** run `npm run dev` and see if the game shows up in the catalog. If it
   doesn't, the terminal prints a warning `[catalog] jogo "<game-id>" ignorado: <reason>`.
6. **Write the test questions** in `manuais/<game-id>/gabarito.json` (format in Step 6 of
   [docs/PROMPT-CLEAN-MD.en.md](docs/PROMPT-CLEAN-MD.en.md)), with at least 1/3 of questions whose
   answer is **not** in the manual.

   `npm run eval -- <game-id>` adds the **standard questions** the site generates for every game:
   - number of players, how to win and setup;
   - one question per glossary icon;
   - traps that must be answered with "not found".

   A game is **approved** with 100% of the traps and of the icon questions, no invented page in the
   cited sources and at least 90% of the other questions. Icon questions are the standard glossary
   ones and those in `gabarito.json` whose `id` starts with `icone-`.
7. **To send it to the repository**, `meta.json` needs `publisher` and `license`
   (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0` or `autorizacao`, meaning written permission from the
   publisher; `local` is only for use on your own computer). `npm run validar -- <game-id> --publicar`
   checks it, and it is what GitHub runs on every Pull Request.
8. **Review:** with `npm run dev` running, `npm run revisar <game-id>` validates the manual,
   shows how many questions it will ask and the estimated cost per model, and asks for
   confirmation (`--sim` skips it; `--en` also asks the standard questions in English). Then it writes `evals/results/revisao-<game-id>-<date>.md`,
   the report for the Pull Request.

### `meta.json`

```json
{
  "id": "ticket-to-ride",
  "name": "Ticket to Ride",
  "manualVersion": "Brazilian edition, rev. 2015",
  "language": "pt-BR",
  "description": "Build train routes across the map.",
  "minPlayers": 2,
  "maxPlayers": 5,
  "playTimeMinutes": 60,
  "publisher": "Days of Wonder",
  "license": "autorizacao"
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | equal to the folder name |
| `name` | yes | name shown in the catalog |
| `manualVersion` | yes | edition/revision of the manual; rules change between editions |
| `language` | yes | language of the manual (`pt-BR`, `en`…). The bot answers in the language of the question, even if the manual is in another one |
| `publisher`, `license` | to publish | required by `npm run validar -- --publicar` (and by CI) |
| `description`, `minPlayers`, `maxPlayers`, `playTimeMinutes`, `coverImage` | no | shown on the catalog card |
| `coverColors` | no | 1 to 3 `#rrggbb` colors taken from the manual (box, teams, pieces) for the card's generated cover; without them the cover uses the theme colors |
| `theme` | no | the game's colors on its chat page, per theme token (`{"background": "#0f2a1d", "card": "#1a3d2b"}`; tokens in `lib/core/theme.ts`), `#rrggbb` only. If the mix with the base theme fails AA contrast, the game uses the base theme and the log names the failing pairs |

Fields outside this list are dropped.

### `clean.md` structure

The bot **only knows what is in this file** and cites its sections and pages. So:
transcribe the whole manual, without summarizing, and keep the original numbering.

````markdown
# <Game name> — Rulebook (<edition>)

## Glossário de símbolos
- **[coin]**: golden circle with a "$". Resource used to pay for cards. (p. 2)
- **[action]**: white circular arrow. Grants an extra action this turn. (p. 3)

## 1. Goal (p. 2)
Rule text, as written in the manual...

## 2. Setup (p. 2)
### 2.1 Components (p. 2)
...

## 3. Turn (p. 3)
Pay 2 [coin] to play a card...

## FAQ / Errata (p. 12)
...
````

The glossary heading must be exactly `## Glossário de símbolos` or, for a manual prepared in
English, `## Symbol glossary` (the validator looks for one of them).

**Format rules:**

1. **Symbol glossary right at the top.** Every icon the manual uses (dice, resources, cards,
   tokens, board markers) gets an entry with:
   - a short name in brackets;
   - a brief visual description (shape, color, drawing), so the user can recognize it on the table;
   - its meaning;
   - the page where it appears.

   Without the glossary, a sentence like "pay 2 [icon]" becomes "pay 2" and the rule loses its meaning.
2. **A marker in place of each icon.** In the text, replace every icon with its glossary name,
   in brackets, always the same name: `[coin]`, never `[coins]` or `[money]`.
3. **Headings with the section number and the page of the original manual:** `## 3. Turn (p. 3)`.
   Use `##` for sections and `###` for subsections. If the manual has no page numbers, leave out
   the `(p. N)`; never invent one.
4. **Faithful text.** Transcribe without summarizing, reinterpreting or adding house rules.
   The manual's examples and special cases go in, because that is where questions come up.
5. **Tables, lists and examples** become plain Markdown (a table or a list).
6. **Official FAQ and errata** go at the end, in their own section, with the source (page or
   official document and date).
7. **Left out:** cover, credits, table of contents, ads and flavor text with no rules.

> Tip: the model reads PDF pages well and can help propose the glossary and the transcription.
> Review everything by hand before committing: small, similar icons are where it gets things wrong.

See a complete example in `manuais/exemplo/`.

## Structure

```
app/
  globals.css                Tailwind + theme tokens (checked by tests/ui/theme.test.ts)
  [locale]/layout.tsx        HTML shell with <html lang>, Nunito font, dark theme, messages
  [locale]/(catalogo)/page.tsx  catalog (listGames), rendered on every visit because of the CSP nonce
  [locale]/(catalogo)/loading.tsx  "Setting up the table…" (in the group so it wraps no other page)
  [locale]/jogo/[id]/layout.tsx  checks the game exists before the loading boundary (unknown id → 404)
  [locale]/jogo/[id]/page.tsx  game page, rendered on every visit
  [locale]/jogo/[id]/loading.tsx  "Opening the rulebook…"
  [locale]/icon, apple-icon, opengraph-image  site icon and share image (generated PNG)
  [locale]/tutorial/page.tsx "add a game" guide; reads the prompt from docs/PROMPT-CLEAN-MD(.en).md
  [locale]/not-found.tsx     404 in the site language
  [locale]/conta/page.tsx    "Your account": stored data, sign out, delete (Phase C)
  api/auth/[...all]/route.ts Better Auth (503 with sign-in off)
  api/favoritos/             favorites of signed-in users
  api/chat/route.ts          Next adapter: reads the JSON, validates it once (parseChatRequest) and calls answerChat
i18n/                        next-intl: languages (routing.ts), per-request messages, locale-aware Link
messages/pt-BR.json, en.json on-screen texts (same keys in both)
middleware.ts                / → /pt-BR or /en (browser or NEXT_LOCALE cookie), hreflang, CSP with nonce
                             (lib/server/security-headers.ts; other headers in next.config.ts)
components/                  UI (EasyBoardGame brand); every component has a *.stories.tsx
  ui/ brand/ catalog/ feedback/ tutorial/ account/ privacy/
  brand/account-button.tsx   "Sign in" / account menu in the header (talks to /api/auth via fetch)
  catalog/favorites-catalog.tsx  stars and the "Your favorites" section
  chat/chat-screen.tsx       wires useChat to ChatView (sends gameId in the body)
  chat/chat-view.tsx         chat screen (pure presentation, tested through its stories)
  chat/markdown.tsx          answer Markdown + citation badges
lib/
  core/                      PURE DOMAIN (no React, Next or LLM SDK)
    types.ts                 GameMeta, ContextChunk, Message, Config, AnswerMode...
    schemas.ts               Zod: GameId, GameMeta, Config, ChatRequest
    ports.ts                 ManualStore (port for reading manuals) + file names
    errors.ts                GameNotFoundError, ManualInvalidError
    retriever.ts             Retriever interface
    retrievers/full-text.ts  returns the whole clean.md (ignores the question)
    retrievers/vector.ts     RAG: glossary + the chunks closest to the question
    catalog.ts               listGames / getGame from meta.json
    context.ts               formatManualBlock (chunks → <manual>) and lastUserQuestion
    prompt.ts                SYSTEM_PROMPT, NOT_FOUND_ANSWER, PROMPT_VERSION
    manual-lint.ts           manual validator (npm run validar)
  infra/fs-manual-store.ts   ManualStore on top of node:fs
  llm/provider.ts            the ONLY place that knows the provider SDK (model + cache)
  llm/embedding-provider.ts  exception: the embedding model (no server-only; scripts use it)
  llm/errors.ts              provider errors (401, 429, 529…) → friendly messages
  server/chat-handler.ts     orchestrates: key → Zod → Retriever → system + manual (cached) → streamText
  server/chat-request.ts     key, validation, model and history of the body (parseChatRequest)
  server/chat-messages.ts    builds the model messages (order and cache breakpoint)
  server/chat-metrics.ts     answer metrics (Phase M) and trace (Phase O)
  server/log.ts              redact/loggableError: no key in the log
  server/container.ts        composition root: picks Retriever/Store/model from the Config
  server/auth.ts             the ONLY place that imports Better Auth
  server/initial-session.ts  session and favorites read on the server for the catalog
  ui/account-client.ts       session, sign in, sign out and delete from the browser
  ui/favorites-client.ts     favorites from the browser
  llm/fake-model.ts          the E2E fake model (E2E_FAKE_LLM=1)
  env.ts                     Zod for env vars (fails early on a bad configuration)
  config.ts                  env → domain Config
manuais/exemplo/             fictional game for development, evals and E2E (not listed on the public site)
e2e/
  fixtures.ts                `test` that fails on a console error; texts of both languages
  smoke.spec.ts              home → game → question → answer with citation (npm run test:e2e)
  errors.spec.ts             friendly errors: no key, long question, limit (429)
  key-panel.spec.ts          each provider's key: save, it works, forget
  locale.spec.ts             language switch in the middle of the flow
  login-on.spec.ts           sign-in on, nobody signed in: chat and catalog as before
playwright.config.ts         build + start on ports 3107, 3108 and 3109, E2E variables (fake model)
tests/
  helpers/memory-manual-store.ts   in-memory ManualStore fake
  helpers/render-story.tsx         renders a story with the Storybook decorators
  lib/**.test.ts                   mirrors lib/ ("unit" project, Node)
  ui/**.test.ts                    theme contrast, citations, error messages, auto-scroll
  evals/**.test.ts                 grading, askBot (against the real handler), reports
  components/**.test.tsx           story tests ("components" project, jsdom)
evals/
  types.ts                   EvalCase, EvalResult
  gabarito.ts                loads the cases: standard questions + manuais/<id>/gabarito.json
  standard-cases.ts          standard questions (players, winning, icons, traps)
  approval.ts                approval criteria for a game
  grade.ts                   grades one answer ("not found" phrase, terms, citation)
  sections.ts                manual sections: the right one counts when the source has no page
  ask-bot.ts                 POST /api/chat and SSE stream reading
  spelled-numbers.ts         a number written out counts as the digit ("two" = 2)
  report.ts                  concurrency, summary, table and JSON report
  review-*.ts                npm run revisar: arguments, cost estimate, Markdown report
  runner.ts                  ties it all together: `npm run eval`
  regrade.ts                 regrades a saved run: `npm run eval:regrade`
  results/                   JSON reports of each run
scripts/
  validar.ts                 npm run validar
  revisar.ts                 npm run revisar
  deploy-files.ts            what .vercelignore lets through and what may never go up
  conferir-deploy.ts         npm run conferir-deploy
.vercelignore                list of what the deploy uploads (see Deploy)
vercel.json                  CLI-only deploys
```

## How the manual gets into the prompt (and why it is cached)

In `lib/server/chat-handler.ts` (called by the route `app/api/chat/route.ts`):

```ts
const messages: ModelMessage[] = [
  { role: "system", content: buildSystemPrompt() },          // static
  cacheableSystemMessage(manualBlock, deps.llm.provider),    // manual + cache_control
  ...convertToModelMessages(uiMessages),                     // history (changes every turn)
];
```

With Anthropic, `cacheableSystemMessage` adds
`providerOptions.anthropic.cacheControl = { type: "ephemeral" }`, which becomes a
`cache_control` breakpoint on the system block. The provider caches **the whole prefix up to
there** (system prompt + manual). The first question about a game pays for the cache write;
the next ones, within the TTL (~5 min, renewed on every hit), pay ~10% of the input price for
the manual and answer faster.

For the cache to work, the prefix must be **byte-for-byte identical**: no dates, request ids or
scores inside `SYSTEM_PROMPT` or `formatManualBlock`.

To check it, every answer logs to the `npm run dev` terminal:

```
[api/chat] uso { gameId: 'exemplo', model: 'claude-haiku-5-5', inputTokens: 25,
  outputTokens: 180, cacheReadTokens: 0, cacheWriteTokens: 1900 }
```

On the first question about a game, `cacheWriteTokens > 0`; on the next ones (within the TTL),
`cacheReadTokens > 0`. If `cacheReadTokens` stays at 0 between questions about the same game,
something in the prefix is changing. The log never includes the conversation's content.

## Product analytics (PostHog)

With `NEXT_PUBLIC_POSTHOG_KEY` set, the site sends events to PostHog (EU region); without it,
nothing is sent. The events live in `lib/analytics/events.ts`, each with a strict Zod schema:
`question_asked`, `answer_received` (latency, output tokens, cost and cache, measured on the
server), `answer_not_found_shown`, `answer_feedback` (👍/👎), `model_switched`, `byok_key_added`
(provider only) and `chat_error` (kind only). In Phase X, the answer events (`answer_received`,
`answer_not_found_shown`, `answer_feedback`) gained `variant` (`control` or `short_first`), the
variant of experiment 001. There is no field that could hold the question, the
answer or the key; an event that doesn't match its schema is dropped.

Most private mode: no cookies or browser storage (cookieless), no person profiles, no autocapture
and no session recording. In the PostHog project, turn on "cookieless mode" and "Discard client IP
data". Each answer's cost comes from `lib/core/pricing.ts`.

**Feature flags (Phase X).** The server reads the PostHog flags in a single call per visitor.
`retrieval_mode` picks between the whole manual and RAG; `answer_style` picks the answer style of
experiment 001 (`docs/experiments/001-resposta-curta-primeiro.md`, in Portuguese). The visitor is
the conversation: the browser creates a random id in memory only (no cookie) and PostHog gets an
HMAC of it, never the id or the IP. The HMAC secret is `EMBEDDINGS_API_KEY` (without it, a random
one per instance): changing that key changes every visitor's id and mixes the variants of a running
experiment. Each visitor stays at most 5 minutes in the flag cache, which holds up to 5,000 visitors
per instance (the oldest go first). If PostHog fails, the default applies (`full_context` and
`control`). `RETRIEVAL_MODE` and `ANSWER_STYLE` fix each one, for evals. The eval report records the model and
variant the **server** reported in each answer (`misto` if the answers disagree); there is no need
to repeat the variables in the eval terminal.

**LLM traces (Phase O).** With PostHog on, the server sends one `$ai_generation` per answer (AI
observability): model, tokens, cache, cost, latency, mode, variant, chunk ids and, on error, only its
kind and status. Never the question, the answer, the manual or the key. Suggested alerts are in
`docs/observabilidade.md`.

## RAG: ingesting a game (Phases R and Py)

The default mode sends the whole manual (`RETRIEVER=full-text`). With `RETRIEVER=vector`, each
question fetches only the closest chunks from a Postgres with pgvector (Neon). The search combines
meaning (embeddings) and exact words (full-text). The symbol glossary is always included. Since the
server pays for the embeddings, each IP gets up to 60 questions per hour in this mode (counted in Postgres).

A game uses RAG only if its `clean.md` is above 45,000 characters (`RAG_MIN_MANUAL_CHARS`; about 15 full pages)
**and** it passed the evals in that mode (`RAG_APPROVED_GAMES`, in `lib/core/rag-games.ts`; today, only 6: Siege).
The others, and a lesson from scratch, use the whole manual. For those games, the PostHog flag `retrieval_mode`
turns the mode on or off for each visitor (`full_context` or `rag`; without PostHog or without the flag, it stays
`full_context`). The free test follows the same rule. If the search fails, the whole manual answers.
`RETRIEVAL_MODE=rag` or `full_context` fixes the mode and skips the rule and the flag: only for evals and local
tests, never on Vercel.

**A new large manual:** ingest it (below), pass 2 eval rounds in a row with `RETRIEVAL_MODE=rag`, and only then add
it to `RAG_APPROVED_GAMES`. Until then, it answers with the whole manual.

**Conversations.** Only the first question uses `rag`; from the second one on, the whole manual goes. In the evals, when the
rule behind an earlier answer wasn't among the parts found, the bot said it wasn't in the manual. To measure conversations,
a `gabarito.json` case may carry `before`, with the earlier questions and answers already written: `"before": [{ "question": "What does the flash grenade do?", "answer": "…" }]`.

1. In `.env.local`: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `EMBEDDINGS_API_KEY` (see `.env.example`).
2. Create the tables (once, and again whenever a new migration shows up in `db/migrations/`):
   `npm run db:migrate`.
3. Ingest a game with [uv](https://docs.astral.sh/uv/) (the `ingestion/` folder, in Python):

   ```bash
   cd ingestion
   uv run ingest --game exemplo --dry-run   # only lists the chunks: no database, no cost
   uv run ingest --game exemplo             # embeddings (text-embedding-3-small) + writes to the database
   ```

   An unchanged manual is skipped (`--force` redoes it). If Windows blocks `ingest.exe`, use
   `uv run python -m ingestion.cli --game exemplo`.

The chunking rules (section, page, pinned glossary) are a contract between Python and TypeScript,
in `contracts/chunks/`; pytest and Vitest check the same file. Ingestion tests:
`cd ingestion && uv run pytest` (needs `npm ci` at the root: the test Postgres is PGlite, in memory).

**Comparing the modes.** Run `npm run eval` twice, with the server on `RETRIEVAL_MODE=full_context`
and then on `rag`. Then `cd ingestion && uv run relatorio` reads `evals/results/*.json` and writes to
`evals/results/relatorio/` (outside Git):
- `relatorio.md`, with one row per run: pass rate, input tokens, cost, cost per question and p50/p95
  latency, plus the `rag` versus `full_context` comparison per game;
- three SVG charts.

If Windows blocks the `.exe`, use `uv run python -m ingestion.report`. The Phase R numbers and the
decision are in `docs/decisions/rag-vs-full-context.md` (in Portuguese): `rag`
only for the approved large manuals, `full_context` for the rest.

## Sign-in with Google and GitHub (Phase C)

Sign-in is optional and stays **off** while its variables are blank: the site works as always, and
`/api/auth/*` answers 503 (`code: "auth_disabled"`). To turn it on, set in `.env.local` (and on
Vercel) `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL` (the site's address,
e.g. `http://localhost:3000`), `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` and
`DATABASE_URL`, then run `npm run db:migrate`. If one is missing, the server refuses to start and says which.

**OAuth apps (once per address).** The callback is `<BETTER_AUTH_URL>/api/auth/callback/<provider>`:
- Google: in the Google Cloud Console, an "OAuth client ID" of type "Web application", with both
  callbacks `http://localhost:3000/api/auth/callback/google` and
  `https://<your-site>/api/auth/callback/google`.
- GitHub: one app with both callbacks (`http://localhost:3000/api/auth/callback/github` and
  `https://<your-site>/api/auth/callback/github`) or two apps, one local and one for the site. With
  two, `.env.local` gets the local app and Vercel the site's. The callback has no language (`/pt-BR`).

With sign-in on, the header shows "Sign in" (signed in: the name's initial and a menu with "Your
account" and "Sign out") and every game in the catalog gets a star; clicking it while signed out
opens "Sign in". Favorites show at the top of the catalog. On the catalog, the server reads the
session and the favorites before sending the page, which arrives with the header, the stars and
"Your favorites" (if that read fails, the browser loads them as before). With sign-in off, none of this shows and
pages make no request to `/api/auth` or `/api/favoritos`.

- [Better Auth](https://www.better-auth.com), only in `lib/server/auth.ts`; tables in
  `db/migrations/0004_auth.sql` (plain SQL, like the rest).
- Session cookie `HttpOnly`, `SameSite=Lax` and, on https, `Secure`. Requests from other sites and
  redirects off the site are refused.
- Sessions keep no IP or browser, Google/GitHub tokens are stored encrypted, Better Auth's telemetry
  is off and the log carries no e-mail or token.
- The **Your account** page (`/conta`, kept out of search engines) shows what we store and has
  "Sign out" and "Delete my account". Deleting uses Better Auth's `POST /api/auth/delete-user` and
  cascades to sessions, linked accounts and favorites. With no password, it only works with a
  sign-in less than 1 day old (`freshAge`); otherwise the page asks you to sign in again. The text
  for users is on `/privacidade`, section "Account and favorites".
- Favorites (signed in): `GET /api/favoritos`, `PUT` and `DELETE /api/favoritos/<gameId>`. Errors as
  `{ code, error }`: `auth_disabled` (503), `not_signed_in` (401), `forbidden_origin` (403, a change
  that did not come from the site), `invalid_request` (400), `game_not_found` (404),
  `too_many_favorites` (409, limit of 100) and `internal_error` (500). Never cached.

## API errors (`POST /api/chat`)

Every error returned **before** the stream has the shape `{ "code": "...", "error": "..." }`:
`code` is stable (the Android app decides by `code`, never by the text) and `error` is a message
ready to show, in the language of the request's `locale` field (`pt-BR` or `en`; anything else
or missing → `pt-BR`). The body never carries internal details (no schema issues, no exception
messages). The text lives in `lib/llm/friendly-errors.ts`.

| HTTP | `code` | When |
|---|---|---|
| 400 | `invalid_request` | body in the wrong shape (no `gameId`, invalid `gameId`, empty or malformed `messages`) |
| 400 | `invalid_model` | `model` is not a Claude, Gemini or GPT model |
| 400 | `model_needs_own_key` | another model requested while using the server's key (own key only) |
| 400 | `question_too_long` | a user message is over the character limit |
| 401 | `missing_key` | no key in the `x-llm-key` header and no server key |
| 401 | `invalid_key` | key with an invalid format |
| 404 | `game_not_found` | `gameId` is not in the catalog |
| 429 | `too_many_questions` | per-IP limit of RAG mode (`Retry-After` header) |
| 429 | `free_person_limit`, `free_ip_limit`, `free_group_limit`, `free_site_day_limit`, `free_site_month_limit` | free test: the person's, IP's, group's, or the site's day or month limit. Carries `resetsAt` (ISO) and `Retry-After` |
| 429 | `free_ip_unknown` | free test: the IP could not be read, so it neither counts nor serves |
| 422 | `free_input_too_large` | free test: the game's manual is over 100k tokens |
| 503 | `free_unavailable` | free test: the database failed or took over 5 s, so it does not serve |
| 500 | `manual_unavailable` | the game's manual exists but is invalid |
| 500 | `internal_error` | any other server failure |

AI provider errors (overload, no credit, rejected key…) arrive **inside** the stream (HTTP 200), as an
already translated `errorText`. `GET /api/jogos` uses the same shape on its 500 (`internal_error`);
the language comes from `?locale=en`.

## Architecture decisions

### (a) Switching LLM providers without rewriting the app

- **A single adapter:** `lib/llm/provider.ts` is the only file that imports a provider SDK
  (today Anthropic, Google and OpenAI). It exposes three things:
  `getLanguageModel(llm, apiKey, model)`, which picks the provider from the model name,
  `cacheableSystemMessage(text, provider)` and `generationProviderOptions(llm)`.
  The one exception: `lib/llm/embedding-provider.ts` (the OpenAI embedding model), without
  `server-only`, because `npm run buscar` runs outside Next and uses the same model as the server.
- **The AI SDK as the common contract:** the route uses `streamText` and `ModelMessage`, which
  are already provider-agnostic. The UI uses `useChat`, which doesn't even know which model is
  on the other side.
- **Caching as a provider detail:** the route only says "this message is cacheable"; the
  adapter turns that into `cache_control` (Anthropic) or nothing (Google and OpenAI,
  automatic prefix caching).
- **Validated config:** `LLM_PROVIDER` and `LLM_MODEL` come from the environment through Zod
  (`lib/env.ts` → `lib/config.ts`). Switching providers means installing the
  `@ai-sdk/<provider>` package, adding a `case` to the adapter and changing two env vars.
- **Neutral prompt:** the system prompt uses no model-specific syntax, and the evals call the
  HTTP route. Providers can be compared with the same test questions.

### (b) Two context modes without rewriting the app

- **`Retriever` is the seam:** the server only calls `retriever.getContext(question, gameId)` and gets
  `ContextChunk[]`. With the full manual that is 1 chunk; with RAG it is the glossary plus the 8 closest
  chunks, with the section in `ContextChunk.source`. Citations work the same way in both.
- **Composition root:** only `lib/server/container.ts` picks the implementations. `VectorRetriever` takes the
  `Embedder` and `ChunkIndex` ports through its constructor.
- **Caching with RAG:** the chunks change on every question, so the cache breakpoint sits on the system prompt
  and they go in after it.
- **Pure, testable domain:** `lib/core/` depends on neither Node, Next nor any SDK. Disk access goes through the
  `ManualStore` port, and the tests use an in-memory fake.

## Deploy (Vercel, from the CLI)

Deploys go out from your computer, not from GitHub: `vercel.json` turns off the automatic deploy
on every push (`git.deploymentEnabled: false`), and `.vercelignore` is a list of what **may** be
uploaded (it starts with `/*` and allows folder by folder). This way the rulebooks that only exist
on your machine reach Vercel without going through the public repository. A new game is only
uploaded once it gets a `!/manuais/<id>` line in `.vercelignore`.

1. **Once:** install the CLI (`npm i -g vercel`), sign in with `vercel login` and link the folder
   to a project with `vercel link`. Don't create a provider key or `ALLOW_SERVER_KEY`: everyone
   uses their own key. Sign-in (optional): create on Vercel the variables from *Sign-in with Google
   and GitHub* (with the site's GitHub app and `BETTER_AUTH_URL` = the published address) and run
   `npm run db:migrate` against the production database.
2. **Before each deploy:**
   ```bash
   npm test && npm run typecheck
   npm run conferir-deploy   # lists what gets uploaded; fails on .env, keys or evals/results
   ```
3. **Publish:** `vercel --prod`.
4. **Smoke test** on the published address: `/` goes to `/pt-BR` (or `/en`); the catalog shows
   the games; a game page shows the publisher credit under the question field; with no key, the
   screen asks for one; with your key, a question comes back with `(Source: …)`. With sign-in on:
   "Sign in with Google" and "with GitHub" come back signed in, a star keeps the favorite after a
   reload and "Your account" shows your data.
5. **Rate limit (once):** create the firewall rule described under *Limits* and check it: with
   your key, send questions in a row; the 21st within 60 s must get a 429.

**Takedown plan.** If a publisher asks for its rulebook to be removed:
1. delete the `!/manuais/<id>` line from `.vercelignore`, run `npm run conferir-deploy` (the game
   leaves the list) and `vercel --prod`;
2. older deployments stay online with the rulebook at their own addresses: list them with
   `vercel ls` and remove each one with `vercel remove <deployment-address>`;
3. reply to the notice saying what was removed and when.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Code comments are written in **English**; the site is in
Portuguese and English (`/pt-BR/…` and `/en/…`): every on-screen text lives in
`messages/pt-BR.json` and `messages/en.json`, never hard-coded in a component.

## License

Code: [MIT](LICENSE). The manuals in `manuais/` keep their own licenses, stated in each `meta.json`.
