# PLANO — Roadmap do RuleBot

Cada item = uma feature = um ciclo **testes (vermelho) → implementação (verde) → refatorar**
(regras completas em [CLAUDE.md](CLAUDE.md)).
Marcar `[x]` só quando os testes passarem e o `npm run typecheck` estiver limpo.
Detalhar os itens aqui à medida que as features forem sendo feitas.

## Git e GitHub
- Repositório: https://github.com/RafaelNAIP/EasyBoardGame
- **Antes de qualquer `git push`, perguntar ao usuário e esperar o "sim".** Commit local pode;
  push nunca sem pedir, nem quando o push anterior foi aprovado.
- O `.gitignore` deixa de fora todo `manuais/*` exceto os liberados (hoje só `manuais/exemplo/`).
  Jogo novo com licença liberada: adicionar `!manuais/<id>/` no `.gitignore` no mesmo commit.
- Nunca versionar `.env.local`, chaves ou `evals/results/` (as respostas citam o manual).

## Direitos autorais: uso local × versão pública (decidido em 2026-11-18)
O código é do projeto; o **texto, os ícones e as imagens dos manuais são das editoras**. As regras
em si não são protegidas (LDA art. 8º, II), mas o `clean.md` é quase uma cópia literal do texto.
- **Uso local (agora):** qualquer manual, só na máquina do usuário, para jogar com os amigos
  (dividindo o custo dos tokens). Ex.: 6: Siege. Nunca entra em repositório público nem em deploy.
- **Versão pública:** só jogos cujo manual pode ser redistribuído: domínio público, licença aberta
  (ex.: Creative Commons) ou **autorização por escrito** da editora/designer. "PDF grátis no site"
  **não** é licença. Se a licença for NC (não comercial), anotar: bloqueia comercializar depois.
- Nada de logo ou arte do jogo na UI pública; o nome só para identificar o jogo.
- Comercializar fica para depois (ex.: parceria com editoras). Pesquisa de jogos com manual
  liberado: **pendência do usuário**.

## F0 · Fundação ✅
- [x] Esqueleto, tipos, schemas, prompt, rota, UI provisória, stubs, Vitest, evals stub

## F1 · Leitura de manuais (`lib/infra/fs-manual-store.ts`) ✅
- [x] `listGameDirs`: só diretórios visíveis (ignora arquivos e pastas `.ocultas`); raiz inexistente → ENOENT
- [x] `readFile`: lê utf-8 sem alterar bytes; `PathOutsideRootError` para traversal, path absoluto,
      pasta irmã com mesmo prefixo (`manuais-evil`) e a própria raiz
- [x] `exists`: `true` só para arquivo; `false` (sem lançar) para inexistente, diretório e traversal
- Testes: `tests/lib/infra/fs-manual-store.test.ts` (18, pasta temporária real; validados com 3 bugs injetados)

## F2 · Catálogo (`lib/core/catalog.ts`) ✅
- [x] `listGames`: valida `meta.json` (Zod, descarta campos extras), exige `clean.md` e `id` igual
      ao nome da pasta, ordena por nome em pt-BR; pasta inválida é ignorada com `console.warn`;
      erro ao listar a raiz é propagado
- [x] `getGame`: lê só a pasta do jogo; `null` para id não-slug (sem tocar no store), inexistente ou inválido
- Testes: `tests/lib/core/catalog.test.ts` (14; validados com 4 bugs injetados)

## F3 · Contexto do manual (`lib/core/retrievers/full-text.ts`, `lib/core/context.ts`) ✅
- [x] `FullTextRetriever.getContext`: 1 chunk com o manual intacto (sem trim/normalização), sem `score`;
      `GameNotFoundError` se não houver `clean.md` (sem tentar ler); `ManualInvalidError` se vazio
      ou só espaços; erros de leitura propagados
- [x] `formatManualBlock`: bloco `<manual>` com formato exato, estável byte a byte; só nome, versão,
      idioma, origem e texto (nada de score/ids); escapa `& " < >` só nos atributos; sem chunks → aviso
- [x] `lastUserQuestion`: conteúdo intacto da última mensagem `user`; `""` se não houver
- Testes: `tests/lib/core/retrievers/full-text.test.ts` (11) e `tests/lib/core/context.test.ts` (13);
  validados com 7 bugs injetados

## F4 · Rota `/api/chat` (`lib/server/chat-handler.ts`, `lib/llm/errors.ts`) ✅
- [x] `handleChat(deps, body)` extraído (deps = store, retriever, model, llm); `route.ts` só adapta o Next
- [x] Testes com `MockLanguageModelV2`: 400 (7 casos) / 404 / 500 sem vazar detalhe / ordem
      system → manual → histórico / cache só no manual (e nenhum fora da Anthropic) / prefixo idêntico
      entre perguntas / última pergunta vai ao retriever / `maxOutputTokens`; modelo nunca é chamado nos erros
- [x] Erros do provedor → `errorText` amigável no stream: 429 → limite; 529/503 → sobrecarga;
      desembrulha `RetryError`; erros no meio do stream (`overloaded_error`, `rate_limit_error`); resto → genérica
- Testes: `tests/lib/server/chat-handler.test.ts` (20) e `tests/lib/llm/errors.test.ts` (8);
  validados com 12 bugs injetados. Vitest usa o `empty.js` do pacote `server-only`

## F5 · Observabilidade do cache
- [x] `usageMetrics` (`lib/llm/usage.ts`): input/output, leitura (`cachedInputTokens`) e escrita
      (`anthropic.cacheCreationInputTokens`) de cache; `null` quando o provedor não informa
- [x] `onFinish` loga `[api/chat] uso { gameId, model, inputTokens, outputTokens, cacheReadTokens,
      cacheWriteTokens }`, uma vez por resposta, sem conteúdo da conversa nem do manual
- Testes: `tests/lib/llm/usage.test.ts` (6) + 4 em `chat-handler.test.ts`; validados com 8 bugs injetados
- [x] Verificação manual (2026-11-17, jogo exemplo): 1ª pergunta `cacheWriteTokens: 1587`,
      2ª `cacheReadTokens: 1587` e escrita 0 → prefixo (system + manual) reaproveitado

## F6 · Design system e UI (decisões em [docs/DESIGN.md](docs/DESIGN.md))
- [x] **6.1 Base:** Tailwind v4, shadcn/ui, Inter (`next/font`), Storybook (Next + Vite),
      Vitest com projeto `unit` (node) e `components` (jsdom + Testing Library + stories).
      Helper `tests/helpers/render-story.tsx` renderiza uma story com os decorators do preview
- [x] **6.2 Tokens:** tema escuro com a paleta base em `app/globals.css`; `contrastRatio`
      (`lib/ui/contrast.ts`, WCAG 2.x); `tests/ui/theme.test.ts` lê o CSS e confere paleta + 16 pares AA.
      Testes: 35, validados com 4 bugs injetados
- [x] **6.3 Citações:** `parseCitations` / `citationLabel` (`lib/ui/citations.ts`): `(Fonte: …)` →
      selo `§3.1 · p. 3`; várias fontes com `;`, parênteses aninhados, "fonte" minúsculo; parênteses
      comuns e `(Fonte: )` vazio ficam como texto. Testes: 23, validados com 7 bugs injetados
- [x] **6.4 Componentes** (story + teste antes): Button, SiteHeader (marca EasyBoardGame), GameCard,
      GameGrid, EmptyState, ErrorState, Citation, Markdown (GFM + plugin de citações, sem HTML cru,
      links em nova aba), ChatBubble, ChatInput (Enter/Shift+Enter, Parar), SuggestionChips.
      Testes: 54 em `tests/components/` rodando as stories; validados com 20 bugs injetados
- [x] **6.5 Telas:** catálogo responsivo (1/2/3 colunas); chat em tela cheia (`h-dvh`, cabeçalho
      com voltar, campo fixo, safe-area do iPhone), coluna centralizada no tablet/desktop; sugestões
      no chat vazio; "Consultando o manual…"; erro com "Tentar de novo" (`regenerate`); 404 próprio.
      `ChatView` (apresentação, story + 19 testes) + `ChatScreen` (liga o `useChat`).
      `chatErrorMessage`: só as 3 mensagens amigáveis chegam à tela (JSON de erro HTTP vira genérica).
      Conferido no navegador em 375px, 768px e 1280px com respostas reais do modelo
- [x] **6.6** Catálogo `force-static`; páginas de jogo pré-geradas (`generateStaticParams`,
      `dynamicParams = false` → id fora do catálogo dá 404 sem tocar no disco)
- [x] **6.7** Cabeçalho em largura total: marca EasyBoardGame no canto esquerdo; prop `actions`
      reserva o lado direito para a conta do usuário (story `ComAcoes` com "Entrar")
- [x] **6.8 Auto-scroll** (`components/chat/auto-scroll.ts`): segue a resposta enquanto o usuário
      está a até 64px do fim (fixo, absorve sobra fracionária e o "quique" do iOS); subiu além
      disso → a tela fica parada; voltou ao fim → volta a seguir. Testes: 9 em
      `tests/ui/auto-scroll.test.ts` + 3 no `ChatView`; validados com 10 bugs injetados

## F7 · Evals
- [x] `grade()` (`evals/grade.ts`): not_found exige a frase exata no início (tolera espaço/negrito);
      answer: sem "não encontrei", `mustInclude`/`mustNotInclude` sem diferenciar maiúsculas,
      `expectedCitation` como número inteiro dentro de `(Fonte: …)` (2 casa com 2.1 e p. 2, não
      com 12/1.2/20; reaproveita `parseCitations` da UI). Falhas com mensagem exata, na ordem
- [x] `askBot()` (`evals/ask-bot.ts`): mesmo corpo do useChat, junta os `text-delta` do SSE;
      `HTTP <status>: <erro>` e `stream: <mensagem amigável>`. Testado contra o `handleChat` real
- [x] Relatório (`evals/report.ts`): `runCases` com concorrência limitada (erro vira falha do caso,
      ordem do gabarito), `summarize`, tabela ✓/✗, JSON com `PROMPT_VERSION`/modelo em
      `evals/results/<data>.json`. Testes: 39 em `tests/evals/`; validados com 21 bugs injetados
- [x] Primeira rodada real (2026-11-18, `claude-opus-5-5`, prompt `2026-11-09.1`, jogo exemplo):
      **5/6 (83%)**. Os 2 "not_found" e as 3 consultas passaram, todas com citação certa.
      Falhou `exemplo-ensino-do-zero`, mas é falso negativo da correção: a aula está completa e
      correta, só termina com "Detalhes" listando lacunas do manual + "não encontrei isso no
      manual", e o `grade()` reprova a frase em qualquer posição
- [x] Decisão (2026-11-18): em casos "answer", só reprova quando a resposta **começa** com a
      frase de "não encontrado" (recusa). A frase mais adiante aponta lacunas do manual e é
      permitida. Prompt inalterado. +2 testes; validado com 4 bugs injetados. Recorrigindo a
      mesma rodada (sem gastar tokens): **6/6 (100%)**
- [x] `npm run eval:regrade [arquivo]` (`evals/regrade.ts` + `regradeResults`): recorrige a rodada
      mais recente (ou a indicada) com o `grade()`/gabarito atuais, sem gastar tokens; caso que saiu
      do gabarito vira falha; erro de rede salvo continua erro. +4 testes; validado com 5 bugs injetados
- Limite conhecido: uma resposta que acerta metade e diz "não encontrei" sobre a pergunta
  principal no meio passaria; cobrir com `mustInclude` no gabarito ou com o grader LLM (v2)
- Pendente para depois: `cachedInputTokens` por caso (a rota não manda uso no stream; exigiria
  `messageMetadata` no handler)

## F8 · Manuais reais
- [x] Primeiro jogo real: **6: Siege — The Board Game** (Rainbow Six Siege) em
      `manuais/rainbow-six-siege/`: `clean.md` enviado pelo usuário (copiado byte a byte; 36 páginas,
      ~45 mil tokens, páginas como `<!-- p. N -->`) + `meta.json` (2–4 jogadores, 60 min, sem versão).
      Aparece no catálogo e o chat abre
- [x] Gabarito do 6: Siege em `evals/gabarito.ts` (10 com resposta + 5 "not_found", confirmados
      ausentes no texto). 1ª rodada (2026-11-18, Opus 5.5): **21/21 (100%)** com o jogo de exemplo
- [ ] Usuário revisar as respostas esperadas do gabarito (conhece o jogo)
- Custo medido: manual = 46.071 tokens; aula "do zero" = 6.813 tokens de saída (~US$ 0,15).
  Detalhes em [docs/LIMITES.md](docs/LIMITES.md)
- Observação: o manual não traz o *Guia de missões* nem os perfis dos agentes (pontuação das
  missões, Resistência/armas de cada agente). Perguntas sobre isso caem em "não encontrei"
- Observação: o próprio manual tem referências de página trocadas (ex.: "ver Contestar, p. 28",
  mas Contestar está na p. 24). A transcrição está fiel; o bot pode repetir a página errada
- [ ] **Pendência do usuário (dentro do MVP):** completar o "Glossário de símbolos" no topo do
      `clean.md` do Rainbow Six Siege (veio sem). Até lá, perguntas sobre ícones podem falhar.
      Lista dos 30 marcadores e dos conflitos: [docs/GLOSSARIO-R6-PENDENTE.md](docs/GLOSSARIO-R6-PENDENTE.md)
- [x] Licença do 6: Siege: **só uso local** (ver "Direitos autorais" no topo)
- [ ] Converter os manuais para `clean.md` no formato do README (glossário de símbolos no topo,
      marcadores `[nome]` no texto, seções e páginas originais)
- [ ] Regra no system prompt: símbolos aparecem como `[nome]` e são explicados pelo glossário
      (teste primeiro em `tests/lib/core/prompt.test.ts`)
- [ ] Gabarito por jogo (≥ 1/3 de casos "não encontrado")

## F9 · Ajuste do modelo
- [x] `effort` configurável: `LLM_EFFORT` (low | medium | high | xhigh | max; vazio = padrão do
      modelo) → `Config.llm.effort` → `providerOptions.anthropic.effort`. Testes em
      `schemas.test.ts` e `chat-handler.test.ts`; mutante "sempre manda effort" morto
- [x] Comparação nos evals (2026-11-18, 21 casos, 1 rodada cada; tabela em
      [docs/LIMITES.md](docs/LIMITES.md)): Haiku 5.5 low, Sonnet 5.5 low e Opus 5.5 low/medium
      fizeram **21/21**. Haiku custa ~US$ 0,02 pelas 15 perguntas do 6: Siege, contra ~US$ 0,67
      do Opus medium. As respostas do Haiku que li estavam certas e citadas
- [x] Decisão (2026-11-18): plano grátis travado no **Haiku 5.5 · low** (padrão em `lib/env.ts`
      e `.env.example`). Escolha de modelo (Haiku / Sonnet / Opus) fica para quem compra créditos
- [ ] Refazer a comparação depois do glossário e da revisão do gabarito, com casos de ícones
      (o ponto onde um modelo menor tende a errar primeiro)
- [ ] Fallback de recusa: o Haiku 5.5 não tem fallback no servidor; tratar `refusal` como erro
      amigável se aparecer nos logs

## F10 · Limite de uso e custos (MVP; desenho em [docs/LIMITES.md](docs/LIMITES.md))
Objetivo: sem lucro e sem prejuízo. 10 perguntas grátis por mês, depois créditos a preço de custo.
- [ ] `costOf(model, usage)` (`lib/core/usage/pricing.ts`): custo em micro-dólares a partir do
      `usageMetrics`; tabela de preços por modelo (entrada, saída, leitura e escrita de cache)
- [ ] `monthKey` + `decide()` (`lib/core/usage/quota.ts`): 10/mês por sujeito, teto por IP,
      teto global; renova dia 1 no fuso de SP; motivos `free_exhausted` / `no_credits` / `global_budget`
- [ ] Porta `UsageStore` + fake em memória; incrementos atômicos e reserva/devolução
- [ ] Identidade anônima (`lib/server/subject.ts`): cookie `ebg_id` assinado (HMAC) e hash do IP com sal
- [ ] `handleChat`: checa antes do modelo (429 + `code`, modelo nunca chamado), devolve a reserva
      se o provedor falhar antes do 1º token, registra o custo no `onFinish`
- [ ] Limites por requisição: tamanho da pergunta e do histórico enviado ao modelo
- [ ] Modelo por plano no config (`llm.byPlan`): grátis = Haiku 5.5 · low, sem escolha (F9);
      créditos = modelo escolhido pela pessoa, com o custo de cada um (`costOf`) descontado
- [ ] UI: "Restam N de 10 perguntas grátis este mês"; cota acabou → aviso + "Adicionar créditos"
      (em breve); teto global → aviso honesto
- [ ] Implementação real do `UsageStore` (Redis) e `SUBJECT_SECRET` / `FREE_MONTHLY_BUDGET_USD` no env
- [ ] Fora do código: limite de gasto mensal e alertas no Console da Anthropic

## F11 · Deploy
- [ ] Campo `license` no `meta.json` (Zod): `"local"` ou o tipo de licença liberada
      (ex.: `"domínio público"`, `"CC BY 4.0"`, `"autorização por escrito"`) + `licenseUrl`
- [ ] O build público só inclui jogos com licença liberada; um jogo `"local"` (ou sem `license`)
      nunca entra no deploy. Teste primeiro: catálogo de deploy sem o 6: Siege
- [ ] Rodapé/página do jogo mostra a licença e o crédito da editora/designer
- [ ] Vercel: env vars, `manuais/` liberados incluídos no bundle, smoke test

## Pós-MVP · Conta, favoritos e créditos (planejado; telas ainda não)
Objetivo: o usuário entra na conta e salva os jogos favoritos para achá-los rápido no catálogo.
- [ ] Decisões (perguntar antes): provedor de login (ex.: Auth.js com Google / link por e-mail)
      e banco para os favoritos (ex.: Postgres na Vercel); registrar em `docs/DESIGN.md`
- [ ] Porta `FavoritesStore` em `lib/core/ports.ts` (`list(userId)`, `add`, `remove`) +
      fake em memória para os testes; implementação real em `lib/infra/`
- [ ] Regras em `lib/core/favorites.ts`: só ids do catálogo, sem duplicar, ordem estável
- [ ] Rotas protegidas (`/api/favoritos`): 401 sem sessão, 404 para jogo fora do catálogo
- [ ] Com créditos: seletor de modelo (Haiku / Sonnet / Opus) mostrando "≈ N perguntas" com o
      saldo em cada um; o servidor só aceita modelos da lista do plano (nunca confia no cliente)
- [ ] UI: "Entrar"/avatar no `actions` do `SiteHeader`; estrela no `GameCard`;
      seção "Seus favoritos" no topo do catálogo (o catálogo deixa de ser 100% estático:
      a lista de jogos continua estática, os favoritos carregam no cliente)
- [ ] Chat continua funcionando sem login (favoritos são opcionais)
- [ ] Créditos pré-pagos presos à conta (ver [docs/LIMITES.md](docs/LIMITES.md)): recarga mínima,
      preço = custo + taxa do pagamento, webhook idempotente, saldo como "≈ N perguntas";
      a cota grátis do anônimo passa para a conta ao entrar

## Pós-MVP · Tutorial "Adicionar um jogo" (planejado; telas ainda não)
Objetivo: uma aba/página que ensina quem quer colocar um jogo novo no EasyBoardGame.
- [ ] Página `/tutorial` (link no cabeçalho) com o passo a passo: pasta `manuais/<id>/`,
      `meta.json`, `clean.md` com glossário de símbolos, seções e `(p. N)`, gabarito de evals
- [ ] Conteúdo gerado a partir da seção "Adicionar um board game" do README (uma fonte só)
- [ ] Validador para quem contribui: script que confere `meta.json` (Zod), glossário no topo,
      marcadores `[nome]` definidos e páginas presentes, com mensagens de erro claras
- [ ] (Depois) envio de jogo pela própria página, revisado antes de entrar no catálogo

## Pós-MVP · Tema por jogo
- [ ] Campo `theme` no `meta.json` (Zod) + validação de contraste AA com fallback para o tema base
- [ ] Aplicar o tema do jogo como variáveis CSS no container do chat
- [ ] Stories de cada componente com o tema de cada jogo

## v2 · RAG (só depois do MVP validado)
- [ ] Portas `Embedder` / `VectorIndex`, script de indexação, `VectorRetriever`, mover o breakpoint de cache
