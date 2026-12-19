# Contributing to EasyBoardGame

[Português](CONTRIBUTING.md) · English

EasyBoardGame answers board game rule questions by reading the game's rulebook. The most useful
way to help is to **add a game**. The step-by-step guide with the ready-made prompt is also on the
site's `/en/tutorial` page.

## Before you start: the rulebook's license

The whole rulebook becomes public in this repository. That's why only rulebooks with one of these
get in:

| `license` in `meta.json` | When to use it |
|---|---|
| `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0` | The rulebook was published under that open license |
| `autorizacao` | The publisher gave written permission. Say how and where in the Pull Request |
| `local` | No license: **only on your computer**. It never goes into the repository |

A publisher's rulebook without a license doesn't get in, even if the PDF is free on their website.
If in doubt, ask in an issue before you start.

## Add a game

You'll need Node 24, an Anthropic key and about two hours for the rulebook.

1. **Set up the project.**
   ```bash
   npm install
   cp .env.example .env.local   # put your ANTHROPIC_API_KEY in it
   ```
   To spend little, keep `LLM_MODEL=claude-haiku-5-5` in `.env.local`.
2. **Generate the `clean.md`** with the prompt in [docs/PROMPT-CLEAN-MD.en.md](docs/PROMPT-CLEAN-MD.en.md),
   in a conversation with an AI that reads PDFs (Claude, Gemini or ChatGPT, for example). It also delivers the `meta.json` and the `gabarito.json`.
   **In Claude Code**, inside the project folder, the `/criar-manual` skill does the same and writes
   the files: save the PDF as `manuais-fonte/<id>/manual.pdf` (outside Git and the deploy) and ask
   it to create the manual. Questions about icons are numbered, with their page, in
   `manuais-fonte/<id>/duvidas.md`, and can be answered in a later conversation.
3. **Save the three files** in `manuais/<id>/`. Check the publisher (`publisher`) and the license
   (`license`) in `meta.json`.
4. **Unignore the folder in `.gitignore`**: rulebooks are ignored by default. Add a line
   `!manuais/<id>/` right below `!manuais/exemplo/`.
5. **Validate**, at no cost:
   ```bash
   npm run validar -- <id> --publicar
   ```
6. **Review** with `npm run dev` running in another terminal:
   ```bash
   npm run revisar <id> --en
   ```
   `--en` also asks the standard questions in English. It shows the estimated cost and asks for
   confirmation before spending anything (on Haiku, a few cents). At the end it saves
   `evals/results/revisao-<id>-<date>.md`. The commands' output is in Portuguese for now.
7. **Open the Pull Request** and fill in the template: license, where it is, and the review report.

## What GitHub checks on its own

Every Pull Request runs, with no key and no tokens spent:

- `npm run lint`: ESLint (Next, React and TypeScript rules); run it before opening the PR
- `npm run typecheck`
- `npm run knip`: unused files, exports and dependencies
- `npm test`
- `npm run validar -- --publicar`: rulebook format, publisher and license (`local` is rejected)
- `npm run build` and `npm run build-storybook`
- `npm run test:e2e`: Playwright in the browser, with a fake model

The answer review (`npm run revisar`) spends tokens, so it runs on your computer and the report
goes in the Pull Request. A maintainer checks the license and the answers before publishing.

## Code

- Working rules in [CLAUDE.md](CLAUDE.md) (in Portuguese): **tests first** (written and seen
  failing before the code), never weakening existing tests.
- Roadmap in [PLANO.md](PLANO.md); architecture and commands in [README.en.md](README.en.md).
- **Code comments in English** (`//`, `/** */`, `#`), so anyone can read them.
  On-screen texts go in the `messages/pt-BR.json` and `messages/en.json` catalogs, with the same
  keys in both languages.
- Changed the screen, the chat or the middleware? Also run `npm run test:e2e` (Playwright against
  the production build, with a fake model: no tokens spent, no key needed). The first time:
  `npx playwright install chromium`. It also runs on GitHub.
- Never commit keys, `.env.local` or `evals/results/`.

By contributing, you agree that your code is under the project's license, [MIT](LICENSE).
Rulebooks follow their own licenses, stated in `meta.json`.
