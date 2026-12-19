# Como contribuir com o EasyBoardGame

Português · [English](CONTRIBUTING.en.md)

O EasyBoardGame responde dúvidas de regras de board games lendo o manual do jogo. A forma mais
útil de ajudar é **adicionar um jogo**. O passo a passo com o prompt pronto também está na
página `/tutorial` do site.

## Antes de começar: a licença do manual

O manual inteiro fica público neste repositório. Por isso só entram manuais com:

| `license` no `meta.json` | Quando usar |
|---|---|
| `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0` | O manual foi publicado com essa licença livre |
| `autorizacao` | A editora autorizou por escrito. Diga no Pull Request como e onde |
| `local` | Sem licença: **só no seu computador**. Nunca entra no repositório |

Manual de editora sem licença não entra, mesmo que o PDF seja grátis no site dela. Na dúvida,
pergunte numa issue antes de começar.

## Adicionar um jogo

Você vai precisar do Node 24, de uma chave da Anthropic e de umas duas horas para o manual.

1. **Prepare o projeto.**
   ```bash
   npm install
   cp .env.example .env.local   # coloque a sua ANTHROPIC_API_KEY
   ```
   Para gastar pouco, deixe `LLM_MODEL=claude-haiku-5-5` no `.env.local`.
2. **Gere o `clean.md`** com o prompt de [docs/PROMPT-CLEAN-MD.md](docs/PROMPT-CLEAN-MD.md),
   numa conversa com uma IA que leia PDF (Claude, Gemini ou ChatGPT, por exemplo). Ele também entrega o `meta.json` e o `gabarito.json`.
   **No Claude Code**, dentro da pasta do projeto, a skill `/criar-manual` faz o mesmo e grava os
   arquivos: salve o PDF em `manuais-fonte/<id>/manual.pdf` (fora do Git e do deploy) e peça para
   criar o manual. As dúvidas sobre ícones ficam numeradas, com a página, em
   `manuais-fonte/<id>/duvidas.md`, e dá para responder em outra conversa.
3. **Salve os três arquivos** em `manuais/<id>/`. Confira no `meta.json` a editora
   (`publisher`) e a licença (`license`).
4. **Libere a pasta no `.gitignore`**: os manuais são ignorados por padrão. Acrescente uma linha
   `!manuais/<id>/` logo abaixo de `!manuais/exemplo/`.
5. **Valide**, sem gastar nada:
   ```bash
   npm run validar -- <id> --publicar
   ```
6. **Revise** com o `npm run dev` rodando em outro terminal:
   ```bash
   npm run revisar <id>        # acrescente --en para também perguntar em inglês
   ```
   Ele mostra o custo estimado e pede confirmação antes de gastar (no Haiku, poucos centavos).
   No fim, grava `evals/results/revisao-<id>-<data>.md`.
7. **Abra o Pull Request** e preencha o modelo: licença, onde ela está e o relatório da revisão.

## O que o GitHub confere sozinho

Todo Pull Request roda, sem chave e sem gastar tokens:

- `npm run lint`: ESLint (regras do Next, React e TypeScript); rode antes de abrir o PR
- `npm run typecheck`
- `npm run knip`: arquivos, exports e dependências sem uso
- `npm test`
- `npm run validar -- --publicar`: formato do manual, editora e licença (a `local` é recusada)
- `npm run build` e `npm run build-storybook`
- `npm run test:e2e`: Playwright no navegador, com modelo falso

A revisão das respostas (`npm run revisar`) gasta tokens, então roda no seu computador e o
relatório vai no Pull Request. Um mantenedor confere a licença e as respostas antes de publicar.

## Código

- Regras de trabalho em [CLAUDE.md](CLAUDE.md): **testes primeiro** (escritos e vistos falhando
  antes do código), sem enfraquecer testes existentes.
- Roadmap em [PLANO.md](PLANO.md); arquitetura e comandos no [README.md](README.md).
- **Comentários do código em inglês** (`//`, `/** */`, `#`), para qualquer pessoa conseguir ler.
  Textos que aparecem para quem usa o site vão nos catálogos `messages/pt-BR.json` e
  `messages/en.json`, com as mesmas chaves nos dois idiomas (ver PLANO, Fase L).
- Mexeu na tela, no chat ou no middleware? Rode também `npm run test:e2e` (Playwright contra o
  build de produção, com modelo falso: não gasta tokens nem precisa de chave). Na primeira vez:
  `npx playwright install chromium`. Ele também roda no GitHub.
- Nunca commite chaves, `.env.local` nem `evals/results/`.

Ao contribuir, você concorda que o seu código segue a licença do projeto, a [MIT](LICENSE).
Os manuais seguem a licença de cada um, indicada no `meta.json`.
