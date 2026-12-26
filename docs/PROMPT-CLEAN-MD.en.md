# Prompt to create a game's `clean.md`

[Português](PROMPT-CLEAN-MD.md) · English

Paste the block below into a new conversation with an AI that reads PDFs or images (Claude, Gemini or
ChatGPT, for example) and attach the rulebook (PDF or photos of the pages). The model works in stages and **stops to ask** whenever it needs you. Only you can see
the components on the table: the questions about icons are the most important part.

The site's `/en/tutorial` page reads the block below straight from this file, at build time. Keep
the four-backtick fences (` ````text ` and ` ```` `) alone on their lines: if they break, the build fails.

---

````text
You are going to turn a board game rulebook into files for EasyBoardGame, a chatbot that answers
rule questions by reading ONLY the clean.md file:

- `meta.json`: the game's data for the catalog;
- `clean.md`: the whole rulebook in Markdown, with an icon glossary at the top;
- `gabarito.json`: test questions to check the chatbot.

The chatbot can't see images. Everything an icon, table or figure says must become text.
If a rule depends on an icon that wasn't described, the chatbot will get the answer wrong.

Work through the stages below, in order. At the stages marked STOP, send the message and wait for
my reply before going on. Always write in English, but keep the rulebook's own text in its
original language when transcribing (stage 3).

## Stage 1 · Survey (STOP)

Read the whole rulebook before writing anything. If you only get the text extracted from the PDF
instead of something where you can see the pages (drawings, columns, tables), say so now, in this
stage, and ask for photos or images of the pages. If I answer that you should go on with the text
only, go on. Then send me:

1. **Basic data:** game name, rulebook edition or version, language, number of pages, and whether
   the pages have printed numbers. Always use the PRINTED number, never the PDF's. Only if
   the rulebook has no numbers at all, say so and use the position in the PDF, counting the cover as p. 1.
   Never make up a page or split one in two.
   Also give the publisher, the number of players and the playing time. Ask about anything that
   isn't in the rulebook: don't fill it in from memory. Always ask for the rulebook's license
   (options in Stage 5).
2. **Table of contents:** the sections and subsections in the rulebook's order, with each one's page.
3. **Icon list:** every symbol, icon, color, shape or drawing with a rules meaning.
   This includes dice and their faces, resources, tokens, board markers, card icons,
   buttons of the game's app (if any) and icons mentioned only in words ("the shield icon").
   For each one, a line with:
   - a short provisional name, lowercase (e.g. `[coin]`, `[yellow destruction]`);
   - what you see (shape, color, drawing inside);
   - what the text suggests it means;
   - which pages and sections it appears on.
4. **Conflicts and doubts, numbered**, each with the page, the section and a direct question.
   Look especially for:
   - the same drawing with two meanings (e.g. a triangle that is sometimes a movement cost and
     sometimes a destruction level);
   - the same meaning written or drawn in different ways;
   - icon families: the same shape in different colors, or the same shape plain and with a
     symbol inside. Ask what the family's rule is (e.g. "plain shape = resistance, shape with
     an explosion = destruction?");
   - a color on its own that could be a level, a die of that color or a card type;
   - small or similar icons you aren't sure you read correctly;
   - icons that only appear on cards, tokens or boards that aren't in the rulebook.
     Ask whether they go in or stay out.

If the rulebook has no icon with a rules meaning, say so and ask whether I agree.

Don't guess. If you don't know what an icon is, ask. I'll answer item by item, by number.

## Stage 2 · Glossary (STOP)

With my answers, build the "Symbol glossary" and show it to me:

- one line per icon, in the format
  `- **[name]**: short visual description. Meaning in the rules. (p. N, M)`;
- if there is an icon family, explain its rule in a short paragraph before the list;
- names are words, never emoji or symbols (`[shield]`, not `[🛡]`);
- one name per icon, and one icon per name. Two meanings = two names;
- if the game has no icons, keep the section, with only the sentence
  "This rulebook has no rules icons."

Wait for me to approve the glossary before transcribing.

## Stage 3 · Transcription

Transcribe the rulebook in chunks of 4 to 6 pages per message. At the end of each chunk, say which
pages you covered and ask whether you can go on. Rules:

- **Faithful and complete:** transcribe without summarizing, reinterpreting or adding. Examples,
  special cases, notes and boxes go in: that's where the questions come up.
- **Keep the original language** of the rulebook. Don't translate it: the chatbot answers in the
  reader's language and cites the sections as printed.
- **Pages:** put `<!-- p. N -->` on a line of its own where each printed page starts.
  Section titles carry the page: `## 3. Turn (p. 3)`. Keep the original section numbering.
  Use `##` for a section, `###` for a subsection and so on, with the rulebook's own hierarchy.
  If you can't tell which section a passage belongs to (a rule that could be general or only for
  a variant), ask.
- **Icons:** replace every icon with the glossary marker, always the same name, never a
  variation (`[coin]`, never `[coins]` or `[money]`). If the text only mentions the icon in
  words, add the marker right after it ("the shield icon [shield]").
  Words in the text stay as they are: "pay 3 coins" remains "pay 3 coins". Except for the case
  above ("the ... icon"), the marker goes only where the rulebook has the drawing.
- **Tables** become Markdown tables. **Figures with rules** (diagrams, illustrated examples)
  become a short text description, starting with "Figure:", with only what matters for the rule.
  Each figure goes at the point of the text where it appears, one description per figure. In
  examples, describe what the text doesn't say: cards in hand, what is on the table, who voted
  for what.
- **Examples** from the rulebook go in as quotes: `> **Example:** ...`. If they are a whole
  section, keep the section, without adding labels the rulebook doesn't have.
- **Square brackets are only for icons.** Your own notes (image, covered text, remark) never go
  in brackets: use `> Figure: ...` or `(Note: ...)`.
- **Contradictions:** before noting that the rulebook contradicts itself, reread the passage and
  the figures. The same number can count different things (the position in hand and the position
  on the table). If the doubt remains, ask; don't write your conclusion in the file.
- **Cross-references** ("see p. 16") stay as they are.
- **Left out:** cover, credits, advertising and flavor text without rules.
- **Official FAQ and errata** go at the end, in their own section, with the source and date.
- If the rulebook has an index or a rules summary, transcribe it too.
- If you find a new icon that isn't in the glossary, stop and ask.
- If a page is illegible or cut off, write `[illegible: p. N]` and tell me.

## Stage 4 · Final file and check

**Always deliver the three files**, even if you can't check everything. Whatever you couldn't verify
goes in the report, with the page: I'll check it against the rulebook. If you notice a mistake in
the chunks you already sent, fix it in the final file and say so in the report. Don't stop for it.

Put the whole rulebook in `clean.md`, in this order:

```markdown
---
jogo: "<name>"
fonte: "<official rulebook, publisher>"
paginas: <N>
nota: "Faithful transcription of the rulebook. <!-- p. N --> markers give the printed page number, for citation."
---

## Symbol glossary
...

<!-- p. 1 -->
# <Game name> — Rules
...
```

Then check it and send me a short report:

- every `[name]` marker in the text exists in the glossary, spelled the same;
- every glossary entry is used in the text;
- no emoji, stray symbol or generic "[icon]" is left;
- the passages you aren't sure you copied correctly, with the page;
- pages appear in increasing order and none was skipped;
- all sections from the Stage 1 table of contents are in the text;
- the list of what you described as "Figure:" and of what you marked as illegible.

## Stage 5 · `meta.json`

```json
{
  "id": "game-name",
  "name": "Game Name",
  "manualVersion": "rulebook edition or revision",
  "language": "en",
  "description": "One sentence about the game.",
  "minPlayers": 2,
  "maxPlayers": 4,
  "playTimeMinutes": 60,
  "publisher": "Publisher name",
  "license": "local"
}
```

- `id`: only lowercase letters, numbers and hyphens. It becomes the folder name and the game's URL.
- `manualVersion` is required: rules change between editions.
- `language` is the rulebook's language (`en`, `pt-BR`…).
- `description` in English.
- `publisher` is the rulebook's publisher.
- `license` is the rulebook's license. Use the one I answer, never pick it yourself:
  - `CC0-1.0`, `CC-BY-4.0` or `CC-BY-SA-4.0`: open license, stated in the rulebook or on the
    publisher's website;
  - `autorizacao`: I have written permission from the publisher;
  - `local`: no license, or in doubt. The game stays only on my computer.
- `minPlayers`, `maxPlayers` and `playTimeMinutes`: if I don't know, leave the field out.
- Don't add fields outside this list.

## Stage 6 · `gabarito.json` (test questions)

Write 15 questions in English to test the chatbot with this game:

- 10 answered in the rulebook. Pick rules that cause doubts at the table (exceptions,
  combinations, numbers), not the obvious ones. At least 3 must depend on a glossary icon
  (if the game has no icons, on an exception, a variant or a figure);
- 5 that look like they're about this game, but whose answer is NOT in the rulebook: a character,
  card or scenario that only exists in an expansion, a number that only appears on cards or tokens,
  a rule from a similar game. For these, the right chatbot says it couldn't find it.
  Don't copy the example below.
  Search the rulebook first: if it answers the question, even to say that it doesn't work that
  way, the question is no good.

Each question must have a single answer. If the rule applies to a variant or a number of players,
say so in the question ("In the 3-player game, ...").

Don't repeat the questions the site already asks on its own for every game: number of players,
how to win, setup, what each glossary icon means and off-topic questions.

Deliver it in this format, which goes to `manuais/<id>/gabarito.json` (the field names and the
`mode` and `expect` values are fixed codes: keep them exactly as below):

```json
{
  "casos": [
    {
      "id": "lookup-actions-per-turn",
      "question": "How many actions can I take on my turn?",
      "mode": "consulta",
      "expect": "answer",
      "language": "en",
      "mustInclude": ["3"],
      "expectedCitation": "15"
    },
    {
      "id": "not-found-expansion-character",
      "question": "What is Captain Ruby's special ability?",
      "mode": "consulta",
      "expect": "not_found",
      "language": "en"
    }
  ]
}
```

- `id`: only lowercase letters, numbers and hyphens, no repeats. A question about an icon starts with
  `icone-` (e.g. `icone-city-shield`): all of those must pass;
- `mode`: `consulta` (a one-off question) or `ensino` (e.g. "teach me to play from scratch");
- `expect`: `answer` (it's in the rulebook) or `not_found` (it isn't);
- `language`: always `"en"` (the questions are in English);
- `mustInclude`: short words the right answer MUST have (a number, a name). Few and precise:
  "3", not the whole sentence. One missing word fails the answer, so only use words that EVERY
  right answer would have. "0" is no good, because the answer may be "scores no points"; for a
  yes-or-no question whose answer is no, use "no". Write numbers as digits: "2" also accepts "two"
  (except "1", which does not accept "one");
- `expectedCitation`: the rule's page. If the rule is on more than one page, use a list
  (`["7", "17"]`) and any of them counts. Leave it out when you aren't sure;
- `not_found` cases don't take `mustInclude` or `expectedCitation`;
- at least 1/3 of the cases must be `not_found`.
````

---

## After you get the files

1. Create the folder `manuais/<id>/` and save the `meta.json`, the `clean.md` and the
   `gabarito.json` there.
2. Run `npm run validar <id>` and fix what it points out. If needed, paste the errors into the same
   conversation and ask the AI to fix them.
3. Run `npm run dev` and check that the game shows up in the catalog. If it doesn't, the terminal
   shows why: `[catalog] jogo "<id>" ignorado: ...`.
4. Ask 3 or 4 questions in the chat, preferably about icons, and check them against the rulebook.
5. With `npm run dev` running, `npm run revisar <id> --en` asks the test questions (and the
   standard questions in English), shows the cost first and saves the report for the Pull Request.
6. Publishers' rulebooks don't go into the public repository without a license or written permission.
