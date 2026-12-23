# Histórico do PLANO: fases concluídas

Registro das fases já feitas, separado do [PLANO.md](../PLANO.md) em 2026-12-22 para o plano ficar curto. **Não é preciso
ler para uma tarefa nova:** serve para consultar por que algo foi feito de um jeito. Os textos são os originais; caminhos
como `docs/...` continuam contados a partir da raiz do repositório. O que ainda está aberto (`[ ]`) vive no PLANO.md, em
"Fase final" e "Fora da fase final": marcar lá. Ao separar, seis tarefas antigas já resolvidas foram marcadas como feitas.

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

## F6 · Design system e UI (decisões em [docs/DESIGN.md](DESIGN.md))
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
- [x] Usuário revisar as respostas esperadas do gabarito (conhece o jogo): conferidas e corretas (2026-12-04)
- Custo medido: manual = 46.071 tokens; aula "do zero" = 6.813 tokens de saída (~US$ 0,15).
  Detalhes em [docs/LIMITES.md](LIMITES.md)
- Observação: o manual não traz o *Guia de missões* nem os perfis dos agentes (pontuação das
  missões, Resistência/armas de cada agente). Perguntas sobre isso caem em "não encontrei"
- Observação: o próprio manual tem referências de página trocadas (ex.: "ver Contestar, p. 28",
  mas Contestar está na p. 24). A transcrição está fiel; o bot pode repetir a página errada
- [x] Glossário de símbolos do 6: Siege (2026-12-01): 22 entradas descritas pelo usuário, conflitos
      resolvidos e texto com marcadores únicos `[nome]`. Mudanças: [docs/GLOSSARIO-R6-PENDENTE.md](GLOSSARIO-R6-PENDENTE.md)
- [x] Licença do 6: Siege: **só uso local** (ver "Direitos autorais" no topo)
- [x] Converter os manuais para `clean.md` no formato do README (glossário de símbolos no topo,
      marcadores `[nome]` no texto, seções e páginas originais): exemplo e 6: Siege, conferidos pelo
      `npm run validar` (Fase A)
- [x] Regra no system prompt (2026-12-04, `PROMPT_VERSION` 2026-12-04.2): seção "# Símbolos do
      manual" antes dos modos de resposta. Todo `[nome]` é lido pelo glossário (aceita "Glossário de
      símbolos" e "Symbol glossary"); ao citar um ícone, a resposta diz como ele é; reconhece o ícone
      quando a pessoa descreve o desenho; cita a página do glossário; marcador fora do glossário não
      é adivinhado. +7 testes; 7 mutações (uma linha removida por vez e a versão antiga) pegas, uma
      delas só depois de reforçar o teste
- [x] Gabarito por jogo (≥ 1/3 de casos "não encontrado"): `manuais/<id>/gabarito.json` (Fase A)

## F9 · Ajuste do modelo
- [x] `effort` configurável: `LLM_EFFORT` (low | medium | high | xhigh | max; vazio = padrão do
      modelo) → `Config.llm.effort` → `providerOptions.anthropic.effort`. Testes em
      `schemas.test.ts` e `chat-handler.test.ts`; mutante "sempre manda effort" morto
- [x] Comparação nos evals (2026-11-18, 21 casos, 1 rodada cada; tabela em
      [docs/LIMITES.md](LIMITES.md)): Haiku 5.5 low, Sonnet 5.5 low e Opus 5.5 low/medium
      fizeram **21/21**. Haiku custa ~US$ 0,02 pelas 15 perguntas do 6: Siege, contra ~US$ 0,67
      do Opus medium. As respostas do Haiku que li estavam certas e citadas
- [x] Decisão (2026-11-18): plano grátis travado no **Haiku 5.5 · low** (padrão em `lib/env.ts`
      e `.env.example`). Escolha de modelo (Haiku / Sonnet / Opus) fica para quem compra créditos
- [x] Refazer a comparação depois do glossário e da revisão do gabarito, com casos de ícones
      (2026-12-04, prompt 2026-12-04.2, 73 perguntas pt + en): Haiku low e Sonnet low fizeram
      **72/73**, com o mesmo erro de página (p. 11 em vez de 12 em "Escolha da equipe"); ícones e
      armadilhas 100%. Custo real ~US$ 0,05 (Haiku) contra ~US$ 0,96 (Sonnet). Haiku segue padrão.
      Tabela em [docs/LIMITES.md](LIMITES.md)
- [x] Recusa do modelo vira erro amigável (2026-12-08): os 3 provedores mandam
      `finishReason: "content-filter"` (Anthropic `refusal`, filtros da OpenAI e do Gemini). O
      `handleChat` põe um erro no stream antes do fim da etapa → mensagem `refused` em pt e en, com
      o botão de tentar de novo e o `chat_error` de sempre. O trace sai com `error: refused` e os
      tokens gastos. 4 testes; mutações 5 de 6 (a viva troca só a ordem, sem efeito visível).
      Fallback de modelo no servidor (`fallbacks` da Anthropic, beta) ficou de fora: com BYOK, a
      conta seria da pessoa num modelo que ela não escolheu

## F10 · Traga sua chave (BYOK) ✅
Objetivo: quem usa paga os próprios tokens; o dono do site não paga nada pelos outros.
Substitui o desenho de cota grátis + créditos (histórico em [docs/LIMITES.md](LIMITES.md)).
- [x] Contrato da rota: a chave vem no header `x-anthropic-key`, nunca no corpo nem na URL;
      sem chave e sem chave do servidor → 401 `missing_key`, **modelo nunca criado**. A chave é
      conferida antes do corpo. Header malformado (espaço, quebra de linha, fora do ASCII,
      > 256 caracteres) → 401 `invalid_key`, sem cair na chave do servidor. +17 testes
- [x] O modelo é criado por requisição com a chave recebida (`createAnthropic({ apiKey })` em
      `lib/llm/provider.ts`, via `deps.modelFor`); a chave **nunca aparece em log, erro ou
      resposta**: os `console.error` passam por `loggableError`, que troca a chave por `[chave]`.
      9 mutações injetadas, todas pegas pelos testes
- [x] Erros da Anthropic viram mensagens claras (`FRIENDLY_ERRORS`): 401 → chave recusada,
      402 ou 400 com "credit balance" → sem saldo, 403 → sem permissão, 429 → limite, 529/503 →
      sobrecarga; o mesmo para os `type` no meio do stream. A tela mostra o texto do 401 da nossa
      rota (`missing_key`/`invalid_key`) em vez da genérica. O teste antigo "401 → genérica" mudou:
      com a chave sendo da pessoa, ela precisa saber que a chave foi recusada. 10 mutações, todas pegas
- [x] Modelo escolhido pela pessoa (campo `model` no corpo). Decisão de 2026-12-03: **com a
      própria chave, qualquer modelo Claude** (quem paga escolhe), no formato `claude-…`
      (minúsculas, dígitos, `.` e `-`, até 71 caracteres); fora disso → 400 `invalid_model`.
      **Com a chave do servidor, só o padrão** (`LLM_MODEL`, Haiku 5.5); outro → 400
      `model_needs_own_key`. Modelo que não existe na Anthropic (404 / `not_found_error`) →
      mensagem "esse modelo não existe". O log de uso mostra o modelo usado. 17 mutações, todas pegas.
      A UI (item abaixo) mostra Haiku, Sonnet e Opus com o custo, mais um campo livre
- [x] Limites por requisição (`lib/core/limits.ts`, usado pela rota e pelo campo do chat): cada
      mensagem do usuário com até 2000 caracteres, senão 400 `question_too_long` antes de buscar o
      jogo ou criar o modelo. Confere todas as mensagens do usuário, não só a última (o histórico
      vem do navegador e pode ser forjado); as respostas do assistente não têm limite. Só as últimas
      20 mensagens vão para o modelo, começando por uma pergunta. O campo tem `maxLength` 2000.
      +10 testes, 11 mutações, todas pegas
- [x] Limite de requisições por IP (contra abuso do servidor, não de tokens). Decisão de
      2026-12-04: **regra no firewall da Vercel**, sem código (vale para todas as instâncias ao
      mesmo tempo; um limitador em memória contaria cada instância separado). Disponível em todos os
      planos; no Hobby, 1 regra de rate limit por projeto, janela fixa de 10 s a 10 min, chave por
      IP. Passo a passo no README ("Limites"); criar a regra é um item da F11
- [x] Modo local: sem chave no header, usa a `ANTHROPIC_API_KEY` do `.env.local`. **No deploy,
      a chave do servidor fica desligada**: `ALLOW_SERVER_KEY` só aceita `"true"`/`"false"`, o
      padrão é `false`, e a `ANTHROPIC_API_KEY` só é obrigatória com ela ligada (+12 testes em
      `tests/lib/env.test.ts`). Os servidores de eval do `launch.json` ligam a flag
- [x] **Sem teste grátis** (decisão de 2026-12-03, provisória; **substituída pela Fase G** em
      2026-12-19; o G2 já está no código, mas só vale quando o grátis for publicado; a trava abaixo continua): quem usa o site precisa da própria
      chave. Trava de produção: num deploy da Vercel (`VERCEL` definida e `VERCEL_ENV` diferente
      de `development`, ou seja, production, preview ou desconhecido), `ALLOW_SERVER_KEY=true` faz
      o servidor recusar a configuração com erro claro. Só o `vercel dev` no computador pode usar
      a flag. +9 testes, 7 mutações pegas. Proteção final, fora do código: limite de gasto no
      Console da Anthropic
- [x] UI: painel "Chave e modelo" (`components/settings/key-settings.tsx`): campo de senha "Sua
      chave da Anthropic" (sem autocompletar), salva só neste navegador (`lib/ui/key-storage.ts`,
      `localStorage` com falha silenciosa em modo privado), mostrada só mascarada (`sk-ant-…wxyz`),
      botão "Esquecer chave", link para criar a chave no Console, aviso de onde ela fica e de quem
      paga. Modelo: Haiku (padrão), Sonnet e Opus com o custo aproximado de uma consulta (F9) e
      "Outro" com campo livre no formato `claude-…` (mesma regra da rota, `lib/core/model-name.ts`).
      No chat: sem chave, a tela vazia já pede a chave; com chave, o botão de chave no cabeçalho
      abre o painel. A chave vai no header `x-anthropic-key`; o modelo só vai junto da chave
      própria. Conferido no navegador com uma chave falsa (a Anthropic recusa, a tela mostra
      "A Anthropic não aceitou essa chave", o log não tem a chave) e no celular (375 px).
      Borda dos campos dentro do card trocada para `--primary`: `--input` sobre o card dá só 1,9
      (DESIGN.md). +56 testes (contando os de contraste); mutações pegas, exceto 2 equivalentes
- [x] Rodapé (`components/brand/site-footer.tsx`, no catálogo e no tutorial): "Código aberto no
      GitHub" + "Os manuais pertencem às editoras de cada jogo". "Apoie o projeto" só aparece com
      `DONATE_URL` preenchido em `lib/ui/site.ts` (hoje vazio: falta escolher o link de doação).
      Fica no fim da tela mesmo em página curta (`body` em coluna). +6 testes

## F11 · Deploy
- [x] Licença do código no repositório: MIT (feito na A5)
- [x] A página do jogo mostra o crédito da editora e a licença do manual (2026-12-04): linha
      embaixo do campo de pergunta, nos dois idiomas, conforme a `license` (livre: "sob a licença
      X"; `autorizacao`: "usado com autorização"; `local`: "Todos os direitos são da editora";
      sem `publisher`, sem linha). +7 testes de story; conferido no navegador
- [x] Como os manuais chegam à Vercel sem ir para o repositório (decidido em 2026-12-04, conferido
      na documentação da Vercel): **deploy pela CLI da máquina local**. O `.vercelignore` é uma
      lista do que pode subir (`/*` e depois `!/pasta`), com os jogos um por um; o `vercel.json`
      desliga o deploy a cada push (`git.deploymentEnabled: false`). `scripts/deploy-files.ts`
      interpreta a lista e aponta o que nunca pode subir (`.env*`, `evals/results/`, `.vercel/`,
      `node_modules/`, chaves); `npm run conferir-deploy` mostra os arquivos e os jogos antes do
      deploy. +14 testes (incluindo o `.vercelignore` e o `vercel.json` reais). Conferido que o
      `next build` passa numa cópia só com os 101 arquivos da lista
- [x] Jogos no primeiro deploy: exemplo e 6: Siege (decisão do usuário em 2026-12-04: o 6: Siege
      sobe sem licença livre, com crédito à editora; se chegar aviso, vale o plano de retirada)
- [x] Vercel (2026-12-04): `vercel link` e `vercel --prod` pelo usuário, sem env vars. No ar em
      https://easyboardgamevercelapp.vercel.app (público, sem login); catálogo, páginas dos jogos e
      crédito da editora conferidos
- [x] Firewall da Vercel (2026-12-04): rate limit por IP em `/api/chat`, 20 a cada 60 s. Conferido
      com 22 POSTs seguidos sem chave: 1–20 receberam 401 (a rota recusa sem chave, sem chamar a
      Anthropic) e 21–22 receberam 429
- [x] Plano de retirada no README ("Deploy"): tirar a linha do jogo do `.vercelignore`, publicar
      de novo e remover os deploys antigos (`vercel ls` / `vercel remove`), que guardam o manual

## Fase L · Localização: português e inglês (pedida em 2026-12-03)
Objetivo: o site e o bot em **português (pt-BR) e inglês (en)**, para pessoas de outros países
usarem o EasyBoardGame. Outros idiomas ficam para depois, mas o desenho já aceita mais de dois.
Hoje todo texto da tela, as mensagens de erro e as respostas do bot são só em português.
- [x] `README.en.md` ao lado do `README.md`, com links entre os dois (2026-12-03)
- [x] Comentários do código em inglês (regra no `CLAUDE.md` e no `CONTRIBUTING.md`, 2026-12-03)
- [x] Decidir a abordagem (2026-12-04, conferido na documentação do Next.js e da next-intl):
      - **`next-intl` 4** (suporta Next 15; resolve detecção, cookie e `hreflang`);
      - **os dois idiomas com prefixo**: `/pt-BR/...` e `/en/...`; `/` redireciona;
      - **primeira visita pelo navegador** (`Accept-Language`); trocar no seletor salva a escolha
        no cookie `NEXT_LOCALE` e vale nas próximas visitas;
      - **o bot responde no idioma da pergunta** (não no do site): um system prompt só, que manda
        responder na língua de quem pergunta; o "não encontrei" existe nos dois idiomas e o
        `grade()` aceita o do idioma do caso. Mensagens de erro da tela seguem o idioma do site
- [x] Textos da UI em catálogos de mensagens (`pt-BR` e `en`), com teste que garante as mesmas
      chaves nos dois idiomas e nenhum texto solto nos componentes (2026-12-04):
      - `messages/pt-BR.json` e `messages/en.json` (inclui o tutorial, com `<code>` em rich text);
        `tests/ui/messages.test.ts` confere mesmas chaves, nada vazio, mesmos argumentos ICU e tags,
        e que o inglês é tradução de verdade;
      - `tests/ui/no-hardcoded-text.test.ts` varre o TSX de `components/` e `app/` (AST do
        TypeScript) atrás de texto no JSX, em atributos de texto e em frases soltas;
      - custo dos modelos virou número (`costUsd`) e a tela escreve "0,001 por pergunta" ou
        "0.001 per question"; jogadores com plural do ICU; minutos com `Intl` (`45 min`)
- [x] Seletor de idioma no cabeçalho; `<html lang>` e `hreflang` certos em cada página (2026-12-04):
      - páginas em `app/[locale]/` (estáticas, uma por idioma), `middleware.ts` da next-intl,
        `i18n/routing.ts` / `request.ts` / `navigation.ts`; 404 traduzido também para caminhos
        desconhecidos (`app/[locale]/[...rest]`);
      - `LocaleSwitcher` no `SiteHeader`: link para a mesma página no outro idioma, com o nome
        escrito na própria língua e `lang`/`hreflang`; o middleware grava `NEXT_LOCALE`;
      - `tests/ui/i18n-middleware.test.ts`: redireciona pelo navegador, cookie vale mais, idioma
        desconhecido cai no pt-BR, caminho mantido, header `link` com `hreflang` e `x-default`;
      - conferido no navegador: troca para inglês, cookie salvo, `<html lang="en">`, chat, tutorial
        e 404 em inglês, `/api/chat` fora do middleware
      - Ainda no mesmo caminho: `/en/jogo/<id>` (traduzir o caminho fica para depois, se valer a pena)
- [x] `FRIENDLY_ERRORS` por idioma: a rota recebe o idioma e devolve a mensagem nele (2026-12-04):
      `FRIENDLY_ERRORS_BY_LOCALE` (pt-BR e en, mesmas chaves) e `friendlyErrors(locale)`; o
      `ChatScreen` manda `locale` no corpo; a rota responde 401/400 e os erros do stream no idioma
      (desconhecido → pt-BR, sem recusar a pergunta); o idioma não vai ao modelo (cache intacto)
- [x] O bot responde no idioma da pessoa, qualquer que seja o idioma do manual, citando as mesmas
      páginas (2026-12-04, prompt `2026-12-04.1`): **um system prompt só** (decisão da Fase L),
      que manda responder no idioma da última pergunta e citar os títulos no idioma do manual;
      `NOT_FOUND_ANSWERS` (pt-BR "Não encontrei isso no manual", en "I couldn't find this in the
      rulebook"); citação `(Source: …)` em inglês, lida pelo selo e pelo `grade()`; o `grade()`
      cobra a frase do idioma do caso (`language` no `EvalCase` e no `gabarito.json`).
      **Ainda não medido com evals reais** (gasta tokens: precisa de OK)
- [x] Catálogo mostra o idioma de cada manual (`language` do `meta.json`) (2026-12-04):
      "Manual em português (Brasil)" / "Rulebook in Brazilian Portuguese" com `Intl.DisplayNames`;
      código inválido aparece como está
- [x] Tutorial e prompt do `clean.md` em inglês (`docs/PROMPT-CLEAN-MD.en.md`), `CONTRIBUTING.en.md`
      (2026-12-04): `/en/tutorial` mostra o prompt em inglês (perguntas de teste com
      `"language": "en"`); o validador aceita `## Symbol glossary` e `[illegible: p. N]`
- [x] Perguntas padrão dos evals em inglês, e uma rodada de evals com perguntas em inglês sobre um
      manual em português (o caso mais comum para quem é de fora)
      - [x] perguntas padrão em inglês (`standardCases(..., "en")`, ids `-padrao-en-`) e
            `npm run revisar <id> --en` (2026-12-04)
      - [x] rodar `npm run revisar rainbow-six-siege --en` (2026-12-04, Haiku 5.5 effort low,
            prompt 2026-12-04.1, ~US$ 0,06): **72/73, APROVADO**. As 29 perguntas padrão em inglês
            passaram, inclusive as 4 armadilhas (a frase "I couldn't find this in the rulebook"
            veio certa). A única falha foi em português: `consulta-tres-jogadores` citou
            "(Multijogador, p. 32)" sem o "Fonte:"
      - [x] o `grade()` confere o idioma das respostas com conteúdo (2026-12-04):
            `evals/answer-language.ts` conta palavras comuns de cada idioma, sem contar citações,
            marcadores `[ícone]` e código; pouco texto ou empate = sem veredito. Recorrigidas as
            rodadas salvas de 02/12, sem gastar tokens: as 108 respostas com conteúdo saíram como
            português e nenhuma reprovou por idioma (as 9 sem veredito são a frase curta de "não
            encontrei"). A revisão em inglês de hoje não guardou as respostas (o `revisar` só grava
            o texto das falhas): a checagem vale a partir da próxima rodada
- [x] Stories e testes de componente nos dois idiomas (2026-12-04): SiteHeader, SiteFooter,
      GameCard, GameGrid, ChatView, KeySettings, TutorialView, ErrorState e CopyButton

## Fase P · Vários provedores no "traga sua chave" (pedida em 2026-12-04)
**Ordem:** depois de refazer a comparação de modelos (F9). Hoje o BYOK só aceita chave da
Anthropic: o provedor é fixo no servidor, o nome do modelo precisa começar com `claude-` e o painel
"Chave e modelo" só fala da Anthropic. O desenho já isola o provedor em `lib/llm/provider.ts`
(decisão (a) do README), então a rota, o core e a UI mudam pouco.
- [x] Decisões (2026-12-04, conferido na documentação do AI SDK, do Gemini e da OpenAI):
      - **Google Gemini**: `gemini-3.5-flash-lite` (padrão do Gemini), `gemini-3.8-flash`,
        `gemini-4-hydrogen` e `gemini-3.1-pro-preview`. Pacote `@ai-sdk/google` 2.x (linha do AI SDK 5).
        Tem **cota grátis de API**, mas nela o Google usa o conteúdo para melhorar os produtos dele:
        o painel avisa. Cache implícito (automático, sem garantia). Chave criada no Google AI Studio
      - **OpenAI**: `gpt-6-luna` (padrão da OpenAI) e `gpt-6.1-terra`. Pacote `@ai-sdk/openai` 2.x;
        no AI SDK 5 usa a Responses API. Sem cota grátis documentada. Cache automático de prefixo
      - Preço por 1M tokens (entrada / saída / entrada em cache), em 2026-12-04: flash-lite
        0,30 / 2,50 / 0,03; 3.8-flash 0,75 / 3,75 / 0,075 até 31/12/2026 (depois o dobro);
        4-hydrogen 1,50 / 7,50 / 0,075; 3.1-pro-preview 2 / 12 / 0,20; gpt-6-luna 0,10 / 0,50 / 0,01;
        gpt-6.1-terra 1 / 5 / 0,05
      - Erros: chave recusada 401 (Gemini às vezes 400/403); limite 429; sobrecarga 503; sem
        crédito: OpenAI 429 `credit_balance_exhausted`, Gemini 402
- [x] Provedor pelo nome do modelo (2026-12-04): `lib/core/providers.ts` (`claude-…` Anthropic,
      `gemini-…` Google, `gpt-…` OpenAI). A rota aceita os três com a chave da pessoa; a chave vai no
      header `x-llm-key` (era `x-anthropic-key`). Com a chave do servidor, só o modelo padrão
      continua valendo. A chave do servidor (modo local, evals) segue `LLM_PROVIDER`, e `LLM_MODEL`
      de outro provedor é recusado
- [x] `lib/llm/provider.ts`: `@ai-sdk/google` 2.0.115 e `@ai-sdk/openai` 2.0.145, criados por
      requisição com a chave da pessoa. Cache explícito só na Anthropic (Google e OpenAI fazem
      sozinhos). `effort` vira `reasoningEffort` na OpenAI e `thinkingLevel` no Gemini (xhigh/max →
      high, o máximo do Gemini)
- [x] Mensagens de erro por provedor, nos dois idiomas (`lib/llm/friendly-errors.ts`): as que citam
      o provedor (chave, permissão, saldo) têm versão do Google e da OpenAI; a Anthropic manteve as de
      antes. OpenAI sem crédito (429 `credit_balance_exhausted`/`insufficient_quota`) e chave
      recusada do Gemini (400 `API key not valid`) mapeados. Dois testes antigos usavam `gpt-*` como
      modelo inválido: trocados por `llama-3-70b`/`mistral-large` com aprovação do usuário.
      +80 testes; 16 mutações pegas (uma só depois de um teste novo)
- [x] Painel "Chave e modelo" (2026-12-04): escolha do provedor (Anthropic, Google, OpenAI); o
      provedor vem do nome do modelo, e trocar de provedor passa para o modelo padrão dele. Campo,
      explicação e link para criar a chave mudam por provedor; com o Gemini aparece o aviso do plano
      grátis. Uma chave por provedor no navegador (`ebg.anthropicKey`, a mesma de antes,
      `ebg.googleKey`, `ebg.openaiKey`); "Outro" só aceita nome do provedor escolhido. Custos do
      Gemini e da OpenAI estimados pela tabela de preços até os evals medirem; o custo agora mostra
      até 4 casas (US$ 0,0008). Um teste antigo usava `gpt-5` como modelo inválido no navegador:
      trocado por `llama-3-70b` com aprovação do usuário. +26 testes; 15 de 16 mutações pegas (a
      que sobrou era uma linha que nunca roda e saiu do código)
- [x] Documentação (2026-12-04): README e README.en ("Traga sua chave", decisão (a), deploy) e
      `.env.example` com `GOOGLE_GENERATIVE_AI_API_KEY` e `OPENAI_API_KEY`
- [ ] Evals de cada modelo novo **antes de liberar** (gastam tokens: perguntar antes): responder só
      pelo manual, citar a página, frase exata de "não encontrado", idioma da pergunta e ícones do
      glossário. Modelo que não passar não entra na lista
- [ ] Mesmo system prompt para todos (cache e um texto só); se algum modelo precisar de ajuste,
      decidir com os evals, sem criar um prompt por provedor
- **Adiado pelo usuário (2026-12-07):** ele vai providenciar as chaves do Google e da OpenAI. O
  Claude lembra no fim da Fase R (antes do experimento da Fase X), sem insistir antes

## Ordem das próximas fases (revista em 2026-12-07)
Foco novo: **produto medido**, para o portfólio de Product Engineer / AI Product Engineer. O site
passa a medir o que entrega, e as decisões técnicas saem de números. Ordem:
1. **Fase M** · métricas de produto (PostHog) e 👍/👎 nas respostas
2. **Fase R + Fase Py** · RAG (Postgres + pgvector no Neon) contra o manual inteiro no prompt, com a
   ingestão em Python. Traz as feature flags (`retrieval_mode`)
3. **Fase X** · experimento A/B com hipótese escrita antes (estrutura; tráfego ainda pequeno)
4. **Fase O** · observabilidade do LLM em produção (traces, custo, latência, erros)
5. **Fase D** · app Android nativo, só catálogo, chat e chave (antecipado pelo usuário em 2026-12-08;
   repositório próprio, [EasyBoardGame-Android](https://github.com/RafaelNAIP/EasyBoardGame-Android))
6. **Fase C** · conta e favoritos (o Neon já vai existir por causa da Fase R); depois, login e
   favoritos no app. **C1 a C4 prontos em 2026-12-09; o C5 (telas) espera o V0 a V2**
7. **Fase V** · visual (oficializada em 2026-12-09): V0 a V2 antes do C5, para as telas do login e
   da estrela já nascerem no visual novo; V3 a V5 depois do C5
8. **Fase G** · teste grátis com limite de gasto (pedida e aprovada em 2026-12-19). No ar; falta o piloto
9. **Fase E** · respostas mais versáteis (pedida em 2026-12-20, [plano](PLANO-VERSATILIDADE.md)
   aprovado em 2026-12-21). **É a atual**, junto com o piloto da Fase G
10. Depois: o resto da Fase A e, se aprovado, o FAQ oficial ([proposta](PLANO-FAQ.md))

**Regras que valem para todas essas fases**
- TDD e suíte verde, como sempre (CLAUDE.md)
- Nunca mandar a chave BYOK, o texto da pergunta, o texto do manual ou dados pessoais para
  analytics, logs ou traces. Só números, ids de jogo, modelo e provedor
- Texto de tela em pt e en
- Mudou o comportamento do chat → evals antes do commit, comparando com a rodada anterior (gastam
  tokens: perguntar antes, como sempre)
- Ao fechar cada fase: um parágrafo de **resultado** em `docs/RESULTADOS.md` (o que mudou, os
  números reais e o que ficou parcial). É a fonte do currículo: nada ali além do que existe

**Ajustes feitos no plano sugerido (análise de 2026-12-07)**
- O plano dizia "Vercel Analytics ativo". Não está: o pacote `@vercel/analytics` não existe no
  código, então ninguém está medido hoje. O PostHog entra no lugar (não os dois)
- Ele chamava o RAG de "a Fase C que já estava planejada". Não era: a Fase C é conta e favoritos. O
  RAG estava no fim, como "v2"; agora é a Fase R
- Rollout de "modelo padrão novo para 20% das sessões" saiu: com BYOK a pessoa escolhe o modelo, e o
  padrão só vale no primeiro acesso. A primeira flag é a `retrieval_mode`, que tem efeito real
- O Python **não** substitui o PDF → `clean.md`: esse passo precisa de revisão humana dos ícones e
  das páginas (skill `criar-manual`). O Python começa no `clean.md` pronto
- Custo e latência saem do servidor (`onFinish` do `handleChat`), não do navegador: número que o
  navegador manda pode ser forjado e não conta o tempo do servidor
- Os traces da Fase O não gravam entrada nem saída: o prompt carrega o manual da editora e a
  pergunta da pessoa
- O experimento A/B com menos de 10 visitantes não chega a significância. Fica a estrutura, a
  hipótese escrita, os guardrails e a decisão justificada, com esse aviso no documento

## Fase M · Métricas de produto (pedida em 2026-12-07)
Objetivo: saber quantas pessoas usam, quantas fazem a segunda pergunta, se gostam da resposta e
quanto custa cada uma.
- [x] Decisão (2026-12-07): **PostHog Cloud EU** (`https://eu.i.posthog.com`)
- [x] **Tarefa do usuário:** criar a conta e o projeto no PostHog (região EU); nas configurações do
      projeto, ligar o **cookieless mode** (sem isso o PostHog ignora os eventos) e o **"Discard
      client IP data"**; passar a chave pública em `NEXT_PUBLIC_POSTHOG_KEY` (`.env.local` e Vercel).
      Sem ela, nada é enviado e o site funciona como hoje
- [x] Plano de eventos tipado com Zod num arquivo só (`lib/analytics/events.ts`), 2026-12-07:
      - `question_asked` { game, lang, model, isFirstQuestionInSession } ("sessão" = a visita, na memória)
      - `answer_received` { game, model, provider, latencyMs, outputTokens, costUsd, cacheHit }
      - `answer_not_found_shown` { game, lang } (lang = idioma da frase de "não encontrei")
      - `answer_feedback` { game, model, value: "up" | "down" } (model = quem escreveu a resposta)
      - `model_switched` { from, to } e `byok_key_added` { provider } (só o provedor)
      - `chat_error` { kind, provider } (a chave da mensagem amigável; texto desconhecido vira `generic`)
      Schemas `.strict()` e todo campo de texto é id, enum ou nome de modelo: não existe campo onde
      caiba pergunta, resposta ou chave. Evento fora do schema é descartado, nunca "limpo" e enviado
- [x] Métricas medidas no servidor: o `handleChat` manda latência, tokens de saída, custo e cache
      no `messageMetadata` do "finish" do stream; o navegador só repassa (`lib/ui/chat-analytics.ts`).
      Assim fica um SDK só (o do navegador) e os eventos ficam na mesma visita do funil. A escrita no
      cache vem do `finish-step` (metadados da Anthropic)
- [x] Interface `AnalyticsClient` + `track()` em `lib/analytics/events.ts` (fake nos testes; o
      `track` nunca lança erro). O SDK do PostHog só em `lib/analytics/posthog.ts`, baixado só com
      chave. Ficou fora de `lib/core/ports.ts` porque quem usa é a tela, não o core
- [x] Modo mais privado (`posthogSettings`): `cookieless_mode: "always"`, persistência em memória,
      sem perfis de pessoa, sem autocapture (mandaria o texto clicado), sem gravação de sessão,
      pesquisas, flags no navegador ou scripts extras; host só `https://`. Page views por
      `history_change` (`components/analytics/analytics-init.tsx` no layout)
- [x] 👍/👎 em cada resposta pronta (`ChatBubble`/`ChatView`): grupo "Avalie a resposta", botões
      com `aria-pressed`, 44 px, textos pt/en; clicar de novo no mesmo não manda outro evento
- [x] Preços numa tabela só: `lib/core/pricing.ts` (`MODEL_PRICES`, `answerCostUsd`). Conta do jeito
      de cada provedor no AI SDK 5: na Anthropic a entrada não inclui o cache; no Google e na OpenAI
      inclui; no Google o pensamento vem fora da saída. Modelo fora da tabela → `null`, nunca um
      número inventado. +72 testes; 11 de 12 mutações pegas (a que sobrou era uma checagem
      repetida na `ChatView` e saiu do código)
- [x] No PostHog (2026-12-07, feito pelo usuário): funil abriu um jogo → 1ª pergunta → 2ª
      pergunta; dashboard com perguntas por jogo, taxa de 👍, custo médio e latência p50/p95. A taxa
      de "não encontrei" espera o primeiro `answer_not_found_shown` (o PostHog só lista evento já
      recebido)
- [x] Conferência no navegador (2026-12-07, jogo exemplo, Haiku com a chave do servidor): resposta
      com 👍/👎, clique em 👍 marcado; 4 envios para `eu.i.posthog.com/e/`, todos 200; nenhum
      cookie, `localStorage` ou `sessionStorage` do PostHog. Custo da 1ª pergunta (escrita no cache
      de 2.211 tokens): ~US$ 0,00037. Falta conferir no painel do PostHog (Activity) se os eventos
      chegaram com as propriedades certas
- [x] Página `/privacidade` (pt/en, link no rodapé, 2026-12-07): chave, perguntas (com o aviso da
      cota grátis do Google), métricas (PostHog na UE, sem cookies, sem IP, sem o texto) e link para
      as issues. +8 testes
- [x] Resultado em `docs/RESULTADOS.md`
- [x] Publicar: `NEXT_PUBLIC_POSTHOG_KEY` na Vercel (Production) e `vercel --prod` (usuário;
      feito, publicado de novo com a refatoração em 2026-12-09)

## Fase R · RAG contra o manual inteiro (pedida em 2026-12-07; era o "v2 · RAG")
Objetivo: testar duas arquiteturas com os evals que já existem e escolher pelos números. Hipótese
inicial: manual pequeno e cacheado vai melhor inteiro; manual grande ou busca em vários jogos pede
RAG. O modo padrão só muda se os números mandarem.
- [x] Decisões (2026-12-07): **busca híbrida** (pgvector + full-text do Postgres, juntando as duas
      listas por ranking); **o servidor paga os embeddings** (a Anthropic não tem API de
      embeddings), com limite por IP. **Embeddings: OpenAI `text-embedding-3-small`** (decidido em
      2026-12-07: US$ 0,02/1M tokens, multilíngue, `@ai-sdk/openai` já no projeto). O embedding só
      serve para achar os trechos; quem responde continua sendo o modelo escolhido pela pessoa
      (Claude, Gemini ou GPT). Ingestão e pergunta usam o mesmo modelo de embedding; trocar exige
      refazer a ingestão. **Tarefa do usuário (agora):** criar o banco no Neon pela Vercel e uma
      chave da OpenAI só para embeddings (`EMBEDDINGS_API_KEY`), num projeto com limite de gasto
      (feito pelo usuário: banco no Neon, crédito pré-pago e chave de 60 dias)
- [x] Neon com `pgvector`. Tabelas `games` e `chunks` (`game_id`, `section`, `page`, `pinned`,
      `text`, `embedding vector(1536)`, `tsv` gerado com a config `simple`), índices HNSW e GIN.
      **Migrações em SQL puro** (`db/migrations/*.sql`, tabela `schema_migrations`,
      `npm run db:migrate` com a URL sem pooler) em vez de Drizzle: o esquema é o contrato com a
      ingestão em Python, e SQL é lido igual pelos dois lados. Aplicada no Neon em 2026-12-07.
      Busca híbrida em `lib/infra/pg-chunk-index.ts`: cosseno + `websearch_to_tsquery`, juntadas
      por Reciprocal Rank Fusion (k = 60), score de 0 a 1; trechos fixos (glossário) fora da busca.
      Testes no PGlite com pgvector, sem rede (16 testes; 4 mutações pegas)
- [x] `VectorRetriever` na porta `Retriever`, com as portas `Embedder` e `ChunkIndex`: glossário
      primeiro, depois até `topK` trechos da busca, sem repetir; pergunta vazia não gasta embedding;
      jogo não indexado vira `ManualInvalidError`. Embedder em `lib/llm/embeddings.ts` (confere as
      1536 dimensões). `RETRIEVER=vector` exige `DATABASE_URL` e `EMBEDDINGS_API_KEY` no boot.
      Com RAG o breakpoint de cache vai para o system prompt (o bloco do manual muda a cada
      pergunta). Os 4 `it.todo` antigos do `vector.test.ts` viraram 7 testes reais.
      Ingestão feita na Fase Py. **Limite por IP** (2026-12-07): 60 perguntas por hora por IP com
      `RETRIEVER=vector` (`EMBEDDING_QUESTIONS_PER_HOUR`), contadas no Postgres (janela fixa,
      `db/migrations/0002_rate_limits.sql`), porque cada instância da Vercel tem memória própria.
      A tabela guarda um HMAC do IP, nunca o IP; janelas velhas são apagadas a cada contagem.
      Acima do limite: 429 `too_many_questions` com `Retry-After`, antes do embedding e do modelo;
      requisição inválida não gasta cota; vale também com a chave da própria pessoa (o embedding é
      do servidor). IP do `x-forwarded-for` (a Vercel escreve), senão `x-real-ip`, senão `unknown`
- [x] Cuidados que os evals vão cobrar: o **glossário de símbolos vai sempre** no contexto; o
      `(Fonte: …)` continua com a seção e a página certas; o modo "aula do zero" precisa do manual
      quase inteiro (medir; se perder, ele fica no modo inteiro). Conferido em 2026-12-08:
      - o glossário vai como trecho fixo, e os 9 casos de ícone passam nos dois modos;
      - as citações passam (35/35 no `rag`);
      - a aula do zero saía incompleta no `rag`, então agora vai sempre com o manual inteiro.
- [x] Flag `retrieval_mode = full_context | rag` lida no servidor (PostHog), com o padrão
      `full_context` se o PostHog estiver fora. É o primeiro uso de feature flag (2026-12-07):
      `lib/server/retrieval-mode.ts`, um POST no `/flags?v=2` com a chave pública, sem SDK novo;
      tempo limite de 800 ms e resposta guardada 5 min por visitante; qualquer falha, cota estourada
      ou variante desconhecida vira `full_context`. O PostHog recebe um id anônimo (HMAC do IP),
      nunca o IP. A escolha fica na rota (`chooseRetrieval`), então o `handleChat` não mudou; o
      limite por IP só conta no modo `rag`. `RETRIEVAL_MODE=rag|full_context` fixa o modo (evals).
      Só vale com `RETRIEVER=vector`. **Tarefa do usuário:** criar no PostHog a flag multivariada
      `retrieval_mode` (variantes `full_context` e `rag`) quando for ligar o modo vector
- [x] Evals medem também latência (p50/p95) e tokens de entrada, nos dois modos (2026-12-07):
      o servidor manda no fim da resposta `inputTokens` (o prompt inteiro, com o cache, contado
      igual nos 3 provedores: `promptTokens`) e `retrievalMode`; o runner mede a latência até o
      último byte (`askBotMeasured`) e o relatório ganha `performance` (p50/p95 de latência, média e
      p50 de tokens de entrada, custo total e os modos vistos), também numa linha no terminal.
      Comparar = duas rodadas com `RETRIEVAL_MODE=full_context` e `rag` no servidor
- [x] Rodada real nos dois modos (Haiku 5.5, effort low, prompt 2026-12-04.2, 2026-12-08).
      **6: Siege** (44 casos, com o trecho de títulos errados ainda no `clean.md`): `full_context`
      43/44, armadilhas 9/9, 48.591 tokens de entrada, p50 3,0 s / p95 11,0 s, US$ 0,0472; `rag`
      43/44 mas **armadilhas 8/9** (Valkyrie: disse que não achou, sem a frase-padrão, e falou em
      "trechos"), 6.837 tokens (−86%), p50 3,5 s / p95 8,1 s, US$ 0,0365.
      **Exemplo**, 14 casos, contra o Neon (`0002_rate_limits.sql` aplicada antes):
      `full_context` 14/14, latência p50 1,5 s / p95 3,9 s, 2.234 tokens de entrada em média,
      US$ 0,0025; `rag` 14/14, p50 2,3 s / p95 6,8 s, 2.244 tokens, US$ 0,0032. O exemplo tem só 4
      trechos além do glossário: com topK 4 o RAG manda o manual inteiro, então não economiza
      tokens e ainda paga o embedding e perde o cache do manual. Não decide nada sobre manual
      grande. Servidores: `rulebot-eval-full-context` (porta 3120) e
      `rulebot-eval-rag` (3121) no `.claude/launch.json` da pasta Projects
- [x] `docs/decisions/rag-vs-full-context.md`: acerto, citação certa, alucinação em pergunta fora do
      manual, tokens de entrada, custo com e sem cache, latência. Termina com a decisão
      (2026-12-08). **Decisão: `full_context` continua o padrão**; o `rag` não liga enquanto errar
      armadilha. Próximo: ajustar o prompt para o modo `rag` (frase-padrão quando a regra não está
      nos trechos; nunca falar em "trechos") e rodar o Siege em `rag` de novo, 2 ou 3 vezes
- [x] Prompt `2026-12-08.1` para o modo `rag` (2026-12-08, 5 testes novos em `prompt.test.ts`).
      Siege: `full_context` 44/44, e `rag` 44/44 nas 2 rodadas, com armadilhas 9/9 e ~7 mil tokens.
      Ainda falta, antes de ligar o `rag`:
      - 6 a 8 respostas por rodada ainda falam em "trecho";
      - a busca às vezes não traz a parte certa (preparação, aula do zero).
      Detalhes em `docs/decisions/rag-vs-full-context.md`
- [x] Gabarito reprova resposta que fala da busca (aprovado pelo usuário em 2026-12-08). Vale para
      "o trecho que tenho", "os trechos disponíveis", "o contexto fornecido" e "the excerpts I have".
      "Trecho" sozinho continua valendo: "o trecho mais próximo é a seção X" é português comum, e o
      `full_context` disse isso. A primeira versão, que pegava a palavra solta, reprovou essa frase
      e foi estreitada. Ao regradar as rodadas `rag` de antes, 4 a 5 de 44 respostas reprovam.
      Tentei reforçar o prompt com "escreva 'o manual não diz'" (`2026-12-08.2`), mas o
      `full_context` caiu para 41/44: a armadilha do torneio deixou de abrir com a frase-padrão.
      Voltei ao `2026-12-08.1`
- [x] Aula do zero no modo `rag` vai com o manual inteiro (2026-12-08):
      - `isTeachingRequest` (`lib/core/answer-mode.ts`) reconhece "me ensina a jogar", "como se
        joga", "explica do zero", "teach me", "how to play" e "explain from scratch";
      - `chooseRetrieval` recebe a pergunta (`chatQuestion(body)` na rota) e devolve o manual
        inteiro, sem gastar cota nem consultar o PostHog;
      - pergunta pontual continua no `rag`.
- [x] Resultado em `docs/RESULTADOS.md` (2026-12-08). Rodada final do `rag`: 38/44, com as 6
      falhas todas por falar em "trechos que tenho" e nenhuma regra inventada. A aula do zero foi
      com o manual inteiro e passou. **Fase R fechada: `full_context` continua o padrão**
- [x] Depois (fora da fase): fazer o `rag` parar de falar em "trechos" sem piorar o `full_context`
      (2026-12-08: nota fixa depois dos trechos, só no `rag`. Siege 42/44: vazamentos de 6 para 2,
      os 2 na explicação depois de "não encontrei" em armadilhas. Nota reforçada para cobrir essa
      explicação: 43/44 às 19:00 (reprovada, 1 armadilha falou em "trechos") e 43/44 às 20:00
      (aprovada, 1 pergunta comum falou em "trechos"). Ainda falta: zerar isso e passar em 2
      rodadas seguidas, com 1 hora entre elas por causa do limite de 60 perguntas por IP)
      - 2026-12-11, depois de corrigir os títulos do Siege e reingerir: duas rodadas `rag` seguidas
        aprovadas, com 1 hora entre elas. 14:50 UTC: 55/58, nenhuma resposta falou da busca.
        15:52 UTC: 57/58, armadilhas 15/15; uma resposta usou "os trechos sobre fim de jogo" no
        sentido de partes do manual, que o gabarito aceita. A falha que se repete é
        `rainbow-six-siege-padrao-jogadores` (cita Multijogador e não diz "2"). O `full_context`
        do mesmo dia: 56/58. **Decisão do usuário (2026-12-11):**
        o `rag` espera o experimento 001 terminar (2027-01-20 ou 300 respostas avaliadas numa
        variante), para não misturar os dois efeitos; até lá, `full_context`. O experimento terminou em
        2026-12-22; antes de ligar, falta medir o `rag` com o prompt novo e as listas da Fase E
- [x] No relatório de aprovação, separar "falou da busca" de "respondeu em vez de não encontrei"
      (2026-12-08): armadilha que só falou da busca ganha motivo próprio; as duas continuam
      reprovando. 3 testes; mutações 5 de 5

## Fase Py · Ingestão em Python (junto com a Fase R)
- [x] `ingestion/` com `uv` e `pytest`: `clean.md` → chunks por seção e página → embeddings → upsert
      no Neon. CLI: `uv run ingest --game rainbow-six-siege` (`--dry-run` sem gasto, `--force`).
      Trecho = título `##` ou mais fundo, com o caminho dos títulos pais (`2. Turno › 2.1 Comprar`)
      e a página (`(p. N)` do título ou marcador `<!-- p. N -->`; intervalo se atravessar páginas);
      seção acima de 1200 caracteres é dividida entre parágrafos; o glossário é um trecho fixo só.
      O texto do embedding leva a seção na frente. Manual sem mudança (hash + modelo) não gasta
      embedding de novo; a troca é numa transação só (falha no meio mantém a versão anterior).
      Driver `pg8000` (Python puro, roda no 3.15 do Windows). Testes num Postgres de verdade: o
      PGlite com pgvector atrás de um socket local (`@electric-sql/pglite-socket`), com as mesmas
      migrações; sem Docker. 27 testes; 10 de 11 mutações pegas (a que sobrou era código morto,
      removido). No Siege: 183 trechos
- [x] Contrato entre as linguagens: `contracts/chunks/clean.md` + `expected.json` (regras no
      `LEIA.md`), conferido no `pytest`; o Vitest carrega o mesmo `expected.json` e confere
      glossário fixo, busca e citação com página (`tests/lib/infra/chunk-contract.test.ts`)
- [x] Relatório comparativo dos evals em Python (lê `evals/results/*.json`, gera as tabelas e
      gráficos da Fase R; os resultados continuam fora do Git). Feito em 2026-12-08:
      - comando `uv run relatorio`, em `ingestion/src/ingestion/report.py`, só com a biblioteca
        padrão;
      - escreve `evals/results/relatorio/relatorio.md` (uma linha por rodada, mais a comparação
        `rag` × `full_context` por jogo) e 3 gráficos SVG feitos à mão, sem matplotlib, que pode não
        ter versão pronta para o Python 3.15 no Windows;
      - jogo tirado do id do caso; modo tirado do `retrievalMode` de cada caso, e a rodada mista vira
        "rag (1 de 44 no manual inteiro)";
      - 16 testes; 3 de 3 mutações pegas.
      Com as 10 rodadas reais (8 do Siege), o `rag` usa 85% menos tokens e custa 19% menos por
      pergunta no Siege, na média de 4 rodadas de cada modo
- [x] Job do `pytest` no `.github/workflows/ci.yml`, junto dos testes TypeScript (job `ingestion`,
      com Node para o PGlite e `uv run --locked`)
- [x] README: como ingerir um jogo (seção "RAG: ingerir um jogo", também no README.en)
- [x] Ingerir de verdade no Neon (2026-12-07): `exemplo` (5 trechos) e `rainbow-six-siege` (183);
      rodar de novo pula o manual sem mudança. `npm run buscar -- <jogo> "<pergunta>" [topK]` mostra
      o que o `VectorRetriever` mandaria ao modelo (~1 s por busca). A conferência achou um defeito:
      com `websearch_to_tsquery` puro a parte de palavras exigia **todas** as palavras da pergunta
      e nunca contribuía; agora vira OR das palavras com 4+ letras (`keywordQuery`, 2 testes novos).
      Pergunta em inglês acha o trecho em português (embedding multilíngue). Ainda falta corrigir
      os níveis de título do `clean.md` do Siege (Introdução dentro de Sumário; Piso principal
      dentro de Linha de visão), o que deixa a seção citada errada
      - Corrigido pelo usuário em 2026-12-11, conferido contra o Sumário do manual: Introdução,
        Piso principal e Áreas Piso superior viraram seções próprias; Proteção ficou dentro de
        Ação Atirar; Inclinar-se e Endireitar-se dentro de Ação Mover-se. Reingerido no Neon (183
        trechos). Eval com Haiku 5.5 low: `full_context` 56/58 e `rag` 55/58, os dois jogos
        aprovados (armadilhas 15/15). As falhas são perguntas de ícone respondidas só com
        "(Fonte: Glossário de símbolos)", sem página, e uma de número de jogadores no `rag`; nenhuma
        ligada aos títulos. O `rag` agora cita, por exemplo, "Piso principal › Porta e janela, p. 7"
- [x] Resultado em `docs/RESULTADOS.md` (2026-12-08). **Fase Py fechada**

## Fase X · Feature flags e experimento A/B (pedida em 2026-12-07)
- [x] Identificador anônimo de sessão (sem cookie) enviado à rota, para a flag ser estável na conversa
      (2026-12-08).
      - O navegador cria um UUID no primeiro pedido da conversa (`newSessionId`, em
        `lib/ui/chat-body.ts`) e o manda no corpo de todo pedido (`chatRequestBody`).
      - Ele fica só em memória: sem cookie, localStorage ou sessionStorage (conferido no navegador).
        Página nova ou outro jogo começam outra sessão.
      - A rota valida o formato (`chatSessionId`; formato estranho é ignorado), e o `chooseRetrieval`
        manda ao PostHog o HMAC de `session:<id>`. Sem sessão, continua usando o IP.
      - Conferido no navegador: 2 perguntas na mesma conversa levaram o mesmo id.
      - 14 testes novos; 2 de 2 mutações pegas.
- [x] `docs/experiments/001-resposta-curta-primeiro.md` escrito **antes** de rodar: hipótese
      ("uma frase de resposta primeiro e os detalhes depois aumenta a taxa de 👍 sem piorar o
      acerto"), variantes, métrica primária (taxa de 👍), guardrails (taxa de "não encontrei" e
      evals offline) e o aviso sobre o tráfego pequeno (2026-12-08). O que ficou decidido:
      - **Variantes:** a consulta pontual de hoje já abre com uma frase, então o `short_first` vai
        além: uma frase com a fonte, exceção só se mudar a resposta, e os detalhes oferecidos numa
        linha.
      - **Amostra:** cerca de 300 respostas avaliadas por variante, ou 6 semanas, o que vier primeiro.
      - **Regra de decisão:** escrita antes de rodar. Resultado inconclusivo mantém o `control`.
- [x] A variante muda o system prompt: cada variante tem o próprio cache. O prompt continua um só
      por idioma (as duas variantes passam nos evals antes de ir ao ar). Código feito em 2026-12-08:
      - `buildSystemPrompt(style)`: o `control` é o prompt de sempre e o `short_first` troca só a
        seção da consulta pontual (o teste confere o resto byte a byte);
        `promptVersion("short_first")` = `<versão>+short_first`;
      - `lib/server/flags.ts`: uma chamada ao PostHog lê as duas flags; `retrieval_mode` e
        `answer_style` recebem o mesmo id anônimo (`anonymousVisitorId`);
      - `chooseAnswerStyle` na rota; `ANSWER_STYLE` fixa o estilo para os evals;
      - 20 testes novos; 2 de 2 mutações pegas.
- [x] Evals das duas variantes (exemplo e Siege, `ANSWER_STYLE=control` e `short_first`), com o
      sim do usuário em 2026-12-08; custaram cerca de US$ 0,05.
      - `control`: 14/14 e 44/44.
      - `short_first`: 14/14 e 43/44, armadilhas 6/6 e 9/9. A falha foi uma fonte sem página.
      - As duas passam no A3. O texto do `short_first` sai cerca de 20% a 40% mais curto, exceto
        na aula do zero. Detalhes no documento do experimento
- [x] Medição: o servidor manda `answerStyle` no fim da resposta e o navegador põe `variant` em
      `answer_received`, `answer_feedback` e `answer_not_found_shown`. Muda o teste exato da Fase M:
      pedir aprovação (aprovado em 2026-12-08).
      - No schema, o `variant` é opcional e só aceita `control` ou `short_first`, então os testes
        antigos dos eventos não mudaram.
      - `feedbackProps` tira o modelo e a variante da resposta avaliada.
      - Conferido num pedido real: o fim da resposta trouxe `answerStyle: "control"`.
      - 11 testes novos; 1 de 1 mutação pega
- [x] **No ar desde 2026-12-09** (flag `answer_style` criada pelo usuário, 50/50, 100% das pessoas;
      as 6 semanas terminariam em 2027-01-20; **encerrado em 2026-12-22**, inconclusivo, `control`
      continua). Passos que eram do usuário. O código está pronto
      desde 2026-12-08 (commit 60221ab):
      1. Pôr `NEXT_PUBLIC_POSTHOG_KEY` (e `NEXT_PUBLIC_POSTHOG_HOST`, se não for o padrão EU) na
         Vercel, em Production. Sem isso, o site publicado não lê as flags nem manda eventos.
      2. Rodar `vercel --prod`.
      3. Criar no PostHog a flag multivariada `answer_style`, com as variantes `control` e
         `short_first`, 50/50 (os evals e a medição já estão prontos).
      4. Avisar o Claude da data em que ligou: ela marca o começo das 6 semanas do experimento.
      Depois disso: conferir o primeiro evento com `variant` no PostHog e montar o gráfico de 👍 por
      `variant`
- [x] Rodar, registrar o resultado e a decisão no mesmo documento; resultado em `docs/RESULTADOS.md`

## Fase O · Observabilidade do LLM (pedida em 2026-12-07)
Complementa a F5 (log de uso) com traces em produção. Detalhes em `docs/observabilidade.md`.
- [x] ~~Telemetria do AI SDK (OpenTelemetry) exportada para o Langfuse~~ → **PostHog** (decidido em
      2026-12-08): o site já usa, é uma conta a menos. Um `$ai_generation` por resposta, enviado pelo
      servidor com um POST, sem SDK. Sem `$ai_input`/`$ai_output_choices`: nada do manual nem da pergunta
- [x] Cada trace: modelo, provedor, tokens de entrada e saída, cache, custo, latência,
      `retrieval_mode`, `answer_style` e ids dos chunks usados. Erro do provedor: só o tipo e o
      status. Testes: a chave não aparece no registro; gravador que falha não quebra a resposta;
      pedido inválido não vira trace. O id é o mesmo das flags (HMAC da sessão)
- [x] ~~Sentry~~: **agora não** (decidido em 2026-12-08)
- [x] Alertas simples: erro por provedor subindo, custo médio acima de um limite, p95 alto.
      Definidos em `docs/observabilidade.md`; criados no PostHog pelo usuário em 2026-12-09
      (erros por hora acima de 5, custo médio diário acima de US$ 0,02, p95 diário acima de 20 s)
- [x] Ver os primeiros traces chegando em produção (depende de `NEXT_PUBLIC_POSTHOG_KEY` na Vercel)
- [x] Resultado em `docs/RESULTADOS.md`

## Refatoração do site (2026-12-09) ✅
Detalhes, achados e custos em [docs/PLANO-REFATORACAO.md](PLANO-REFATORACAO.md). Nada mudou o
que vai para o modelo (teste dourado intacto), então não houve evals pagos.
- [x] Fases 1 a 10 e 12, uma sessão por fase, com checagem independente a cada 2 fases. Juntas no
      `main` em `293efc7`; CI verde no GitHub (lint, knip, build, Storybook e E2E). Publicada com
      `vercel --prod` e conferida no ar pelo usuário (2026-12-09)
- [x] O que mudou para quem usa: CSP estrita com nonce e cabeçalhos de segurança (as páginas passam
      a ser renderizadas a cada visita), Markdown das respostas sem imagens, erros da `/api/chat`
      com `code` estável nos dois idiomas, cache das flags com limite
- [x] O que mudou por dentro: código morto removido, catálogo único de modelos e preços
      (`lib/core/models.ts`), `handleChat` dividido em 4 módulos, ESLint e knip, E2E com Playwright
      e modelo falso (21 testes), testes de 1219 para 1434
- [x] Backup da versão de antes: branch `versao/pre-refatoracao` no GitHub, no commit `236cae3`.
      Para comparar: `git diff versao/pre-refatoracao main`
- [ ] Fase 11 (opcional, pulada): B2 (prompt montado das partes, com hash fixo) e B5 (miudezas)
- [x] App Android: lista dos `code` de erro no `docs/CONTRATO-API.md` do app (2026-12-09). O app
      não decide nada pelo `code`: mostra o `error`; os `code` de chave não acontecem no app

## Fase C · Conta e favoritos (planejada em 2026-12-05; movida para depois da Fase O em 2026-12-07)
Objetivo: a pessoa entra com Google ou GitHub e salva os jogos favoritos para achá-los rápido no
catálogo. O resto do site continua funcionando sem conta.

**C0 · Decisões**
- [x] Decisões do usuário (2026-12-05):
      - **Login: Better Auth** com **Google e GitHub** (sem senha, sem e-mail). O Auth.js só recebe
        correções de segurança desde set/2025 e o próprio time recomenda o Better Auth para projetos
        novos
      - **Banco: Postgres no Neon**, pelo Marketplace da Vercel (plano grátis: 1 GB por projeto,
        desliga sozinho sem uso). Guarda contas, sessões e favoritos; serve depois para a A6 e o app
      - **Favoritar só com login**: sem conta, a estrela leva para "Entrar"
      - **A chave do provedor de LLM continua só no navegador**: guardar a chave na conta ficou fora
        (vira alvo de ataque e muda a promessa de privacidade do site)
      - ~~Créditos pré-pagos~~: descartado em 2026-12-01 (substituído pelo "traga sua chave", F10)
- [ ] Registrar as decisões em `docs/DESIGN.md` (telas) e no README (arquitetura)
- [x] **Tarefas do usuário** (contas são dele; o Claude passa o passo a passo):
      criar o banco Neon pela Vercel; criar o app OAuth do Google (Google Cloud Console) e o do
      GitHub (Developer settings), cada um com a URL de retorno local (`http://localhost:3100`) e a
      do site. Variáveis: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
      `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` (no `.env.local` e na Vercel; nunca no Git)

**C1 · Regras dos favoritos** (`lib/core/favorites.ts`, puro)
- [x] Porta `FavoritesStore` em `lib/core/ports.ts`: `list(userId)`, `add(userId, gameId, createdAt)`,
      `remove(userId, gameId)`; fake em memória em `tests/helpers/memory-favorites-store.ts`.
      O `add` recebe a data de fora (o núcleo não lê o relógio) e repetir o par mantém a primeira data
- [x] Regras (2026-12-09): só ids que existem no catálogo (`GameNotFoundError`); favoritar duas
      vezes não duplica nem muda a ordem (devolve `"already"`); remover o que não está lá não é
      erro; ordem estável (mais recente primeiro, empate pelo id); jogo que saiu do catálogo some da
      lista sem quebrar (fica guardado e volta se o jogo voltar) e não ocupa lugar no teto; teto de
      100 por pessoa (`FavoritesLimitError`; favoritar de novo um que já está, no teto, não é erro).
      16 testes; 9 de 9 mutações pegas

**C2 · Banco** (`lib/infra/`)
- [x] **Decisão (2026-12-09): SQL puro, sem Drizzle.** A Fase R já usa migrações SQL em
      `db/migrations/` com a porta `SqlClient` (Neon em produção, PGlite nos testes); um segundo
      jeito de falar com o banco só somaria dependência. O Better Auth fala com o Postgres direto,
      e as tabelas dele entram no C3 como migração SQL, revisada como as outras
- [x] Tabela `favorites` em `db/migrations/0003_favorites.sql` (`user_id`, `game_id`,
      `created_at`, chave primária nos dois ids). `game_id` sem chave estrangeira: o catálogo vive em
      `manuais/`. **A ligação com o usuário (apagar junto com a conta) fica para o C3**, quando a
      tabela de usuários do Better Auth existir. `PgFavoritesStore` em `lib/infra/pg-favorites-store.ts`
- [x] Os **mesmos testes de contrato** rodam no fake e no Postgres de verdade em memória (PGlite),
      sem rede e sem gastar o banco do Neon (`tests/lib/infra/favorites-store-contract.test.ts`,
      9 casos × 2). Mais um teste do esquema (o banco recusa par repetido e data vazia); 8 de 8
      mutações no SQL e na migração pegas
- [x] **Tarefa do usuário:** rodar `npm run db:migrate` no Neon para criar a tabela (só precisa
      antes de o C4 ir ao ar; não mexe nas tabelas que já existem). Junto com as tabelas do C3

**C3 · Login** (`lib/server/auth.ts`, o único arquivo que importa o Better Auth, como o
`lib/llm/provider.ts` faz com os SDKs)
- [x] Better Auth 1.7.30 com Google e GitHub, sessão em cookie `httpOnly`, `secure` (em https),
      `sameSite=lax`; rota `app/api/auth/[...all]/route.ts` (feito em 2026-12-09). Tabelas do Better
      Auth em `db/migrations/0004_auth.sql`, em SQL puro; um teste roda o `getMigrations` do próprio
      Better Auth no PGlite migrado e exige que nada falte. Os favoritos ganharam a ligação com o
      usuário (apagar a conta apaga sessões e favoritos)
- [x] `lib/env.ts` valida as variáveis novas com Zod. **Sem elas, o login fica desligado** e o site
      funciona como hoje (`/api/auth/*` responde 503 `auth_disabled`); ligado pela metade → erro
      claro na subida, com o nome da variável. Segredo com 32+ caracteres (nunca aparece no erro);
      `BETTER_AUTH_URL` sem caminho e https num deploy da Vercel
- [x] Nenhum dado da sessão, e-mail ou token nos logs: o log do Better Auth só leva a mensagem, com
      e-mails trocados por `[e-mail]`. Além do pedido: a sessão não guarda IP nem navegador, os tokens
      do provedor ficam cifrados, telemetria do Better Auth desligada
- [x] Achado: o Better Auth **desliga a checagem de origem com `NODE_ENV=test`**; a configuração a
      deixa sempre ligada, e os testes de CSRF e de retorno para fora do site valem como na produção.
      31 testes novos; 24 de 24 mutações pegas
- [x] **Tarefas do usuário** (no C0): criar os apps OAuth do Google e do GitHub, gerar o segredo,
      pôr as variáveis no `.env.local` e na Vercel e rodar `npm run db:migrate` no Neon

**C4 · API dos favoritos** (`lib/server/favorites-handler.ts`, testável sem Next, como o `handleChat`)
- [x] `GET /api/favoritos` (lista, `{ favorites: [...] }`), `PUT /api/favoritos/<gameId>`
      (`{ gameId, status: "added" | "already" }`) e `DELETE` (204), feito em 2026-12-09
- [x] 401 `not_signed_in` sem sessão; 404 `game_not_found` para jogo fora do catálogo; 400
      `invalid_request` para id inválido; 503 `auth_disabled` com o login desligado. Além do pedido:
      409 `too_many_favorites` no teto de 100 e 500 `internal_error` (o log só leva o nome do erro).
      Mensagens em pt-BR e en (`?locale=en`), no mesmo formato `{ code, error }` da `/api/chat`
- [x] Mudanças só com `Origin` igual ao do site (`BETTER_AUTH_URL`; sem `Origin`, recusa), antes
      de olhar a sessão: 403 `forbidden_origin`. Todas as respostas com `Cache-Control: no-store`.
      A sessão vem do cookie do Better Auth (`sessionUserId`), testada com sessão de verdade no
      PGlite: cookie trocado, vencido ou de conta apagada não vale. 42 testes novos; 17 de 17
      mutações pegas. Conferido no servidor local: com o login desligado, 503 e o site normal
- [ ] App Android: as mudanças exigem `Origin` do site, então o app vai precisar de outro caminho
      (ex.: token do Better Auth) quando ganhar login. Fica para a fase do app

**C5 · Telas** (stories e testes pt/en antes do componente; textos nos catálogos de mensagens)
- [x] `SiteHeader`: "Entrar" abre a escolha Google / GitHub; logado, avatar com menu (nome, "Sair")
      (2026-12-10). `AccountMenu` (visual) + `AccountButton` (ligado à API) no canto do cabeçalho de
      todas as páginas; o navegador fala com as rotas do Better Auth por `fetch`
      (`lib/ui/account-client.ts`), então o Better Auth continua só no servidor. Login desligado
      (`isLoginEnabled()` no servidor): o canto nem aparece e nada é pedido; fora do ar, fica vazio. Depois do login volta para a mesma página. O avatar é a
      **inicial do nome** numa peça laranja, sem a foto do Google/GitHub: a CSP só aceita imagem do
      próprio site, e assim o provedor não fica sabendo de cada visita. Nunca mostra o e-mail. O
      cliente é testado contra o Better Auth de verdade no PGlite. 30 testes novos; 9 de 9 mutações
      pegas (uma escapou na primeira rodada, e o teste do Esc foi fortalecido)
- [x] Estrela no `GameCard`: hoje o card inteiro é um link, e botão dentro de link não vale (HTML e
      acessibilidade). O card vira um bloco com o link no título esticado sobre o card e a estrela
      como botão irmão, com `aria-pressed` (2026-12-10). **Ajuste:** o rótulo é fixo ("Favoritar
      <jogo>") e o `aria-pressed` diz se está marcado; trocar o rótulo junto com o `aria-pressed` faz
      o leitor de tela dizer "Remover <jogo> dos favoritos, pressionado", que confunde. Sem login no
      servidor, não há estrela. Os E2E passaram a achar o link dentro do título (antes achavam o
      título dentro do link); o que eles conferem não mudou
- [x] Sem login, a estrela leva para "Entrar" e volta ao catálogo depois (2026-12-10): ela abre a
      escolha Google / GitHub no cabeçalho (evento `easyboardgame:sign-in`) com o foco no Google; o
      login volta para a página de onde saiu
- [x] Seção "Seus favoritos" no topo do catálogo, carregada no navegador (2026-12-10,
      `FavoritesCatalog` + `lib/ui/favorites-client.ts`): só os favoritos vêm da API; a lista de
      jogos sai do servidor como antes. Ordem da API (mais recente primeiro); jogo que saiu do
      catálogo não aparece; com a seção, a lista de baixo ganha o título "Todos os jogos". Erro ao
      carregar mostra um aviso e não esconde o catálogo. **Achado nos E2E:** cada 503 (login
      desligado) ou 401 (sem login) vira erro no console do navegador a cada visita. Agora o
      servidor diz às páginas se o login está ligado, o catálogo pergunta a sessão (uma vez,
      junto com o cabeçalho) e só pede os favoritos de quem entrou; ao sair, a seção some
- [x] Estrela atualiza na hora e volta atrás se a API falhar (2026-12-10), com a mensagem da API
      (ex.: limite de 100) ou uma genérica se a rede cair; clique duplo enquanto salva não manda
      dois pedidos. 48 testes novos (cliente testado contra o handler real); 21 de 21 mutações
      pegas (uma escapou na primeira rodada, e o teste da ordem da seção foi fortalecido)
- [x] Contraste AA de todo par novo: nenhum par novo; estrela usa `accent` e `card-foreground`
      sobre `card`, e os avisos `destructive` sobre `card` e `muted-foreground` sobre `muted`, todos
      já na tabela do `DESIGN.md`

**C6 · Privacidade e conta**
- [x] Página "Sua conta": o que guardamos (nome, e-mail e foto vindos do Google/GitHub, favoritos),
      "Sair" e **"Excluir minha conta"** (apaga usuário, sessões e favoritos; direito previsto na LGPD)
      (2026-12-10). `/conta` (`AccountView`, fora dos buscadores) e "Sua conta" no menu do cabeçalho.
      A foto aparece só como "o endereço da foto (o site não a mostra)". Excluir usa o
      `/api/auth/delete-user` do próprio Better Auth, ligado em `lib/server/auth.ts`; o banco apaga em
      cascata sessões, contas ligadas e favoritos. Como não há senha, o Better Auth só aceita com
      login de menos de 1 dia (`freshAge`); senão a tela pede para entrar de novo. Confirmação antes,
      com o foco em "Cancelar". Testado no Postgres de verdade (PGlite): apaga só a pessoa, limpa o
      cookie, recusa sem sessão, com sessão antiga e vindo de outro site
- [x] Texto curto de privacidade nos dois idiomas, ligado no rodapé (2026-12-10): a página
      `/privacidade` (já no rodapé) ganhou a seção "Conta e favoritos (opcional)", com link para
      "Sua conta", e a introdução deixou de dizer que o site não tem login
- [x] O chat continua funcionando sem login (teste de regressão) (2026-12-10): terceiro servidor
      nos E2E com o login **ligado** (apps OAuth e banco fictícios), `e2e/login-on.spec.ts`: "Entrar"
      e estrelas aparecem, a estrela abre o "Entrar", o chat responde, "Sua conta" convida a entrar,
      nenhum pedido de favoritos e nenhum erro no console. O Better Auth lê o esquema do banco na
      primeira chamada; como o banco é fictício, só a resposta "ninguém entrou" do `get-session` é
      simulada no navegador (a mesma conferida contra o Better Auth real nos testes de unidade).
      41 testes novos (unidade e componentes) e 5 E2E; 12 de 12 mutações pegas

**C7 · Fechamento**
- [x] README / README.en (como configurar o login e o banco), `.env.example`, `npm run
      conferir-deploy` sem mudanças no que sobe (2026-12-10). Seção "Login com Google e GitHub":
      apps OAuth com os endereços de retorno (no GitHub, um app com os dois ou um para cada), o que
      aparece na tela, "Sua conta" e a exclusão; Deploy: variáveis do login na Vercel,
      `db:migrate` contra produção e o smoke com login; Estrutura e E2E com as peças novas
      (porta 3109). O `.vercelignore` não mudou: tudo da Fase C está em `app/`, `components/`,
      `lib/` e `messages/`; as migrações rodam do computador e não sobem
- [x] Conferência no navegador com login de verdade (o usuário entra com a conta dele; o Claude
      não digita senha) e depois no site publicado
      - 2026-12-11, no site publicado: GitHub entrou de primeira; o Google deu `redirect_uri_mismatch`
        até o usuário pôr o endereço de retorno do site no app OAuth do Google. Com os dois, o
        favorito ficou salvo depois de sair e entrar
- [x] Favoritos junto com a página (pedido do usuário, 2026-12-11): no site publicado, "Seus
      favoritos" e as estrelas apareciam um instante depois, porque o navegador fazia dois pedidos
      seguidos (sessão, depois favoritos) e a lista pulava. Agora o catálogo lê a sessão e os
      favoritos no servidor (`lib/server/initial-session.ts`) e a página já chega com o cabeçalho,
      as estrelas e a seção; o `AccountButton` e o `FavoritesCatalog` aceitam o estado inicial e
      aí não pedem nada. Se a leitura falhar, o navegador carrega como antes; o log leva só o nome
      do erro. Sem cookie de sessão, nenhuma consulta ao banco. Conferido no servidor local com
      login: deslogado, nenhum pedido a `/api/` ao abrir o catálogo. 15 testes novos; 12 de 12
      mutações pegas

## Fase D · App Android nativo (antecipada em 2026-12-08, antes da Fase C)
Objetivo: um app Android nativo que faz o mesmo que o site: catálogo, chat com o manual,
"traga sua chave", conta e favoritos. Ordem decidida em 2026-12-01: o site ia até a fase de
conta. **Em 2026-12-08 o usuário antecipou o app:** catálogo, chat e chave agora; login e
favoritos do app entram depois da Fase C.
- [x] Decisões (2026-12-08): **Kotlin + Jetpack Compose**; mínimo **Android 8 (API 26)**;
      distribuição por **APK no GitHub Releases**. Registradas em `docs/DESIGN.md`. (A pasta
      `android/` neste repositório foi trocada por um repositório próprio em 2026-12-09, abaixo)
- [x] iOS fora (2026-12-09): sem Mac e sem a conta paga da Apple, não há caminho nativo grátis.
      O app é só Android, APK para uso próprio (sem loja). No iPhone, o site como web app
- [x] Ferramentas nesta máquina (2026-12-09): JDK 17 da Microsoft. O `sdkmanager` novo chama o
      "Android CLI", cujo Java próprio o Smart App Control do Windows bloqueia; por isso o SDK vem
      pelo próprio Gradle (licença aceita em `Sdk/licenses`), que roda no JDK instalado
- [x] Esqueleto do app (2026-12-09): Gradle 9.9.3 com wrapper, AGP 9.5.3 (Kotlin embutido),
      Compose BOM 2026.12.00, `compileSdk` 37.2 (exigido pelo AndroidX atual), `minSdk` 26.
      `parseGames` lê o `GET /api/jogos` (ignora campo novo, erro de formato próprio): 8 testes,
      vistos falhando antes; mutações 5 de 5 depois de 1 teste reforçado
- [x] **Repositório próprio** (2026-12-09, decisão do usuário): o app saiu deste repositório para o
      [EasyBoardGame-Android](https://github.com/RafaelNAIP/EasyBoardGame-Android), público, com CI
      própria, README e `docs/CONTRATO-API.md`. Motivo: estudo e portfólio, e o site sem código
      que não usa. O contrato da API fica documentado lá; mudou a API aqui, atualizar lá
- [x] O app usa o mesmo servidor: o manual nunca vai para o aparelho, só as respostas (2026-12-09:
      `BuildConfig.SERVER_URL` aponta para o site em produção)
- [x] Catálogo no app (2026-12-09): `CatalogLoader` + `CatalogViewModel` + tela Compose, com falha
      de rede, de servidor e de formato separadas e "Tentar de novo". Testes de tela com Robolectric
      (modo `LEGACY`: o Smart App Control bloqueia a DLL nativa dele)
- [x] `GET /api/jogos` (2026-12-08): catálogo em JSON na ordem do site, só com uma lista fechada de
      campos públicos do `meta.json` (nunca o manual), cache público de 5 min, 500 sem detalhes.
      5 testes; conferido no servidor local
- [x] API para o app (2026-12-09): **nenhuma mudança no servidor**. O app fala o mesmo protocolo do
      `useChat` (corpo com `parts`, stream do AI SDK v5, chave no `x-llm-key`, erros em JSON com
      `error`). O formato do stream foi conferido gerando uma resposta real com modelo de mentira, sem
      gastar tokens. Contrato em `docs/CONTRATO-API.md` do repositório do app. Atenção: o servidor só
      aceita `locale` `pt-BR` ou `en`, exatos
- [x] Chave da Anthropic guardada só no aparelho (2026-12-09): AES-256-GCM com chave do Android
      Keystore, campo seguro (mascarado, sem sugestão do teclado), mesma regra de formato do servidor,
      "Esquecer chave". A cifra do Keystore só roda em aparelho: nos testes, AES-GCM em memória
- [x] Chat com a resposta em partes (2026-12-09): `ChatClient` (HTTP com stream),
      `ChatViewModel`, Markdown próprio (parágrafos, títulos, listas, tabelas, negrito, itálico,
      código) e selo `§3.1 · p. 3` portado de `lib/ui/citations.ts` com os mesmos casos de teste.
      Sugestões da conversa vazia e mensagens de erro iguais às do site, em pt e en
- [ ] Login com o mesmo provedor da "Conta e favoritos"; favoritos sincronizados com o site
- [x] Mesmo tema escuro e tokens do `docs/DESIGN.md` (2026-12-09): `EbgTokens` com os valores do
      `globals.css`, papéis do Material 3 preenchidos por eles e teste de contraste AA de cada par
- [x] Mesma regra de TDD (2026-12-09): 112 testes na JVM, cada parte vista falhando antes e
      conferida com mutações (as sobreviventes viraram teste ou estão anotadas como equivalentes)
- [ ] **Testar num aparelho de verdade** (precisa do usuário): instalar o APK de debug, conferir o
      Keystore, o stream e o teclado. Sem isso o app não foi visto rodando
- [ ] **Primeiro APK no GitHub Releases** do EasyBoardGame-Android (publicar: pedir antes). Falta
      decidir a assinatura do APK de release (chave de assinatura guardada fora do repositório)
- [ ] Escolha de modelo no app (hoje vai sem `model` e o servidor usa o padrão)

## Fase A · Adicionar jogos: tutorial, revisão e contribuição (antecipada em 2026-12-01)
Objetivo: qualquer pessoa consegue preparar um jogo, provar que o bot responde bem com ele e
mandar para o EasyBoardGame. Hoje só o mantenedor adiciona jogos: cria a pasta em `manuais/`
no próprio computador e publica de novo.

Escolhida pelo usuário antes do fim da F10. Ainda faltam na F10: erros da Anthropic, lista de
modelos, limites e o campo da chave na tela.

**Como vai funcionar para quem é de fora**
1. A pessoa escolhe um jogo cujo manual pode ser publicado (licença livre ou autorização da
   editora). Manual de editora sem licença não entra no repositório público.
2. Gera o `clean.md` com o prompt do tutorial, numa conversa com uma IA que leia PDF.
3. Escreve as perguntas de teste do jogo e roda a **revisão** no próprio computador, com a
   própria chave. No Haiku custa cerca de US$ 0,02.
4. Manda por **Pull Request no GitHub**, com o relatório da revisão. O GitHub confere o
   formato sozinho, sem gastar tokens, e o mantenedor aprova.
5. Envio pelo próprio site (upload e fila de revisão) só depois da "Conta e favoritos" (A6).

**A1 · Tela `/tutorial`** (feita em 2026-12-03: +40 testes, 20 mutações pegas)
- [x] Link "Adicionar um jogo" no `SiteHeader` (sempre, antes das ações da conta) e página
      `/tutorial` estática
- [x] Passo a passo em cartões numerados (`TutorialView`), cada um com o que fazer e "Deu certo se:":
      escolher o jogo e conferir a licença → gerar o `clean.md` com IA → `meta.json` →
      perguntas de teste → validar e revisar → enviar. O passo 5 usa `npm run validar` e
      `npm run eval -- <id>`; trocar pelo `npm run revisar` quando a A4 existir
- [x] Bloco do prompt com botão "Copiar prompt". O texto vem de
      [docs/PROMPT-CLEAN-MD.md](PROMPT-CLEAN-MD.md), lido no build (`extractPrompt` pega o
      bloco ` ````text `); cerca quebrada faz o build e os testes falharem
- [x] Componentes novos (`TutorialStep`, `CopyButton`) com teste e story antes, tokens semânticos, AA.
      Conferido no navegador: 6 passos, prompt inteiro, sem rolagem lateral em 375 px, console
      limpo. A cópia em si não pôde ser vista: o painel de navegador do app nega a área de
      transferência, e aí aparece o aviso "Não consegui copiar", como previsto
- [x] Tutorial e prompt para qualquer IA que leia PDF (2026-12-19), depois do teste com o Dixit no
      Gemini: os textos não falam só do Claude; o prompt entrega editora e licença no `meta.json`
      (perguntando, `local` na dúvida), cobre jogo sem ícones, pede as figuras no lugar certo, manda
      reler antes de anotar contradição e evita `mustInclude` que reprova resposta certa. Em pt e en
- [x] Dixit no site (2026-12-19, decisão do usuário; licença `local`, fora do GitHub): `clean.md` feito
      no Gemini com o prompt do tutorial e corrigido; `npm run revisar` com o Haiku: 21/21,
      armadilhas 9/9
- [x] Prompt sem travar (2026-12-19), depois do teste com o Coup: a IA se recusou a entregar porque a
      etapa 4 exigia conferir palavra por palavra. Agora entrega sempre e lista as dúvidas, avisa na
      etapa 1 se não vê as páginas, deixa as palavras do texto como estão e, sem número impresso,
      usa a página do PDF contando a capa. Em pt e en
- [x] Coup no site (2026-12-19, decisão do usuário; licença `local`, fora do GitHub):
      `npm run revisar` com o Haiku: 22/23, armadilhas 9/9. A falha: contestar com sucesso o bloqueio
      da Ajuda Externa (respondeu que não encontrou)
- [x] Splendor no site (2026-12-19, decisão do usuário; licença `local`, fora do GitHub): primeiro
      teste do prompt corrigido, que entregou os arquivos e acertou as páginas, mas ainda reescreveu
      frases e pôs marcadores em palavras comuns (corrigido à mão). `npm run revisar` com o Haiku:
      37/37, armadilhas 9/9

**A2 · Validador do manual (sem tokens)**
- [x] Regra pura `lib/core/manual-lint.ts` + `npm run validar <id>`, com mensagem clara por problema
      (feito em 2026-12-02: 49 testes, 12 mutações pegas, 1 equivalente). Também acusa nota de
      transcrição entre colchetes (`[Imagem: …]`), que o modelo confunde com ícone; as duas
      do 6: Siege viraram `> Figura: …` e `(Nota: …)`. Os dois jogos passam sem erro nem aviso:
  - `meta.json` válido (Zod) e `id` igual à pasta;
  - glossário de símbolos antes da primeira página;
  - todo `[marcador]` do texto está no glossário, escrito igual, e toda entrada é usada;
  - nenhum emoji nem símbolo solto entre colchetes;
  - `<!-- p. N -->` em ordem crescente, sem pular página;
  - nenhum `[ilegível]` sobrando;
  - tamanho do manual em tokens (estimado) e custo da escrita do cache
- [x] Rodar o validador em `npm test` para todos os jogos de `manuais/`
      (`tests/manuais/validador.test.ts`; conferido que falha com um jogo quebrado)

**A3 · Perguntas padrão (contra alucinação)**
Feito em 2026-12-02: +48 testes e 20 bugs injetados, todos pegos. Um deles só foi pego depois
de um teste novo, o de campo com erro de digitação no gabarito.json. **Ainda não rodou contra o
modelo de verdade** (gasta tokens: pedir OK antes).
- [x] Gabarito por jogo em `manuais/<id>/gabarito.json` (Zod, `evals/gabarito-file.ts`). O
      `evals/gabarito.ts` agora só carrega os arquivos. Regras: id sem repetir, campo
      desconhecido é erro, `not_found` sem termos nem página, pelo menos 1/3 `not_found`.
      Os casos antigos foram migrados; os ids do 6: Siege mudaram de `r6-…` para
      `rainbow-six-siege-…`. O `gabarito.json` do 6: Siege fica só local (pasta ignorada no git)
- [x] Perguntas geradas automaticamente para todo jogo (`evals/standard-cases.ts`):
  - **básicas:** número de jogadores (confere com o `meta.json`), como se vence, preparação;
  - **ícones:** "o que significa o [x]?" para cada entrada do glossário, que precisa citar uma
    das páginas da entrada;
  - **armadilhas** (sempre "não encontrei"): expansão inventada com o nome do jogo, preço,
    regra oficial de torneio (antes era outro jogo, xadrez; ver a rodada abaixo), regra da casa. A de "melhor estratégia" saiu, porque muitos manuais
    trazem dicas (o 6: Siege tem, na p. 33)
  - O 6: Siege ganha 29 perguntas padrão e o exemplo, 9
- [x] Nova checagem no `grade()`: **toda página citada em (Fonte: …) existe no manual**, para
      pegar página inventada. Também aceita `expectedCitation` com várias páginas (qualquer uma vale)
- [x] A Etapa 6 do prompt (docs/PROMPT-CLEAN-MD.md) entrega o `gabarito.json` pronto e não
      repete as perguntas padrão
- [x] Critério de aprovação (`evals/approval.ts`): 100% das armadilhas, nenhuma página
      inventada e pelo menos 90% do resto; sem armadilha nenhuma, reprova. O `npm run eval`
      mostra aprovado/reprovado por jogo
- [x] Rodado contra o modelo (Haiku 5.5 · low, 2026-12-02).
  - **1ª rodada: 56/59.** As 3 falhas eram culpa da pergunta, e não do bot:
    - **jogadores:** o manual de exemplo não diz o número, só o `meta.json` diz; o bot respondeu
      "não encontrei", certo. Agora a pergunta só é gerada quando o manual traz os dois números
      numa linha que fala de jogador;
    - **armadilha do xadrez:** o bot recusou certo, mas com uma frase antes. Trocada por "regra
      oficial de torneio", que parece do jogo e testa melhor a alucinação.
    - O usuário aprovou as duas mudanças, e foram 6 mutações, todas pegas.
  - **2ª rodada: 57/58, os dois jogos APROVADOS.** Armadilhas 6/6 e 9/9, nenhuma página inventada.
  - A falha que sobrou é `rainbow-six-siege-consulta-cubos-de-carga`: a resposta está certa, mas
    cita a p. 11 (onde começa a seção "Escolha da equipe") e não a p. 12 (onde está a regra).
    É o mesmo caso da p. 24 de Contestar. Aceitar `["11", "12"]` no gabarito precisa do OK do usuário

**A4 · Comando de revisão** (feita em 2026-12-03: +42 testes, 22 mutações, 21 pegas e 1 equivalente)
- [x] `npm run revisar <id> [--sim]` (`scripts/revisar.ts`): valida (A2), roda as perguntas padrão
      e as do jogo contra o servidor local e grava `evals/results/revisao-<id>-<data>.md` com
      aprovado/reprovado, motivos, placar, todas as perguntas e cada falha com a resposta citada
      (`evals/review-report.ts`). Um jogo por vez; id fora do formato → erro de uso
      (`evals/review-args.ts`). Sai com 1 se reprovar
- [x] Custo estimado por modelo antes de gastar (`evals/review-cost.ts`: 1 escrita do cache + por
      pergunta leitura do cache, entrada e saída pelo tipo; preços do docs/LIMITES.md) e
      confirmação "s/N"; sem terminal, só com `--sim`. Se o site local não responde, para antes
      de gastar. A tela `/tutorial` e o README agora mandam usar o `npm run revisar`.
      Testado sem gastar tokens: sem argumento, id inválido e sem servidor. **Ainda não rodou
      uma revisão de verdade** (gasta tokens: pedir OK antes)

**A5 · Contribuição por Pull Request** (feita em 2026-12-03: +19 testes, 11 mutações pegas)
- [x] `CONTRIBUTING.md` + modelo de PR (`.github/pull_request_template.md`: licença do manual e
      onde ela está, relatório da revisão, checklist)
- [x] GitHub Actions (`.github/workflows/ci.yml`): `npm ci`, `typecheck`, `npm test` e
      `npm run validar -- --publicar` em todo PR e push na main, sem chave e sem tokens.
      **Ainda não rodou no GitHub**: conferir a primeira execução depois do push
- [x] Campos `publisher` e `license` no `meta.json`. Decisão de 2026-12-03: **lista fechada**
      (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `autorizacao`, `local`). No uso normal são
      opcionais; com `--publicar` (o que o CI roda) são obrigatórios e `local` é recusada.
      O `npm run revisar` só avisa. O exemplo ganhou `CC0-1.0`; o 6: Siege (local) ganhou `local`
- [x] Licença do código: **MIT** (decisão de 2026-12-03), no `LICENSE`, que exclui os manuais

**A6 · Envio pelo site (depois da "Conta e favoritos")**
- [x] Skill `/criar-manual` do Claude Code (2026-12-04, `.claude/skills/criar-manual/SKILL.md`): lê o
      PDF de `manuais-fonte/<id>/` (fora do Git e do deploy), segue as regras do
      `docs/PROMPT-CLEAN-MD.md`, grava os três arquivos e roda o validador. As dúvidas ficam numeradas
      (D1, D2…) com página, local e pergunta direta em `manuais-fonte/<id>/duvidas.md`, para
      responder pelo número e retomar em outra conversa
- [ ] Upload do `clean.md` + `meta.json` + gabarito por quem está logado; validador no servidor
- [ ] Fila "em revisão" visível só para o mantenedor; aprovar publica o jogo
- [ ] Decidir antes onde ficam os arquivos enviados e quem responde pelos direitos (perguntar ao usuário)

## Fase V · Visual (oficializada em 2026-12-09)
Objetivo: o site deixa de parecer básico, **com o usuário decidindo cada escolha visual** e o
Claude executando. Ordem: V0 a V2 → C5 (telas do login e da estrela, já no visual novo) → V3 a V5.

**Como as decisões são tomadas (vale para toda a fase)**
- Nada de tela em branco: para cada decisão, 2 ou 3 versões lado a lado no Storybook
  (`Propostas/…`); o usuário escolhe ou mistura. As propostas não escolhidas são apagadas depois
- Toda escolha entra no `docs/DESIGN.md` com a data; o visual só muda com a aprovação do usuário
- Cada etapa termina com capturas antes/depois (celular e computador) para o usuário aprovar
- Continua valendo: só tokens semânticos nos componentes, WCAG AA testado, textos pt/en, stories e
  testes antes do componente, mobile first

**V0 · Diagnóstico**
- [x] Capturas de todas as telas (celular e computador) em `docs/design/v0/` e a lista do que parece
      básico, em `docs/design/diagnostico.md` (2026-12-09). Maior falta: nenhuma imagem, uma cor de
      superfície para tudo, tipografia sem personalidade e zero movimento
- [x] **Tarefa do usuário** (2026-12-09): incomoda a simplicidade de fontes e cores e a falta de
      animação; quer identidade própria. Referências: Ludopedia, BoardGameGeek, Meeplestarter e a wiki
      de Elden Ring da Fextralife (o que levar de cada uma está no diagnóstico)
- [x] **Decisão do usuário** (2026-12-09): imagens dos jogos = "capa gerada" com as cores do manual
      (`coverColors` no `meta.json`), **sem ícone** por enquanto; ícone e capas com licença ficam para
      outra versão

**V1 · Direção**
- [x] 3 direções visuais aplicadas à mesma tela (catálogo e chat no celular), como stories em
      `components/propostas/` (Storybook: "Propostas/V1 · Direções"; `npm run storybook`). Capturas
      lado a lado em `docs/design/v1/` (2026-12-09). A · Compêndio de regras, B · Mesa de jogo,
      C · Arcade colorido; as três com "capa gerada" (cor e ícone do jogo, sem arte de terceiros)
- [x] **Decisão do usuário** (2026-12-09): **B · Mesa de jogo**, registrada no `DESIGN.md`

**V2 · Fundamentos**
- [x] Tokens novos conforme a direção (2026-12-09): paleta Mesa de jogo (tampo de madeira escuro com
      veios, cards em madeira clara, cores de meeple; o feltro verde foi trocado pelo tampo a pedido do
      usuário, comparação em `docs/design/v2/fundos.png`), Nunito, `--radius: 1rem`, sombra de peça, veios de madeira no fundo, `animate-piece-in` e
      `prefers-reduced-motion`; contraste AA de todo par em `tests/ui/theme.test.ts`. Card do catálogo
      com a capa gerada e a sombra de peça. Capturas depois em `docs/design/v2/` (antes: `v0/`)
- [x] Painel de ajuste no Storybook (2026-12-09): "Propostas/V2 · Painel de ajuste", com controles
      de cores, cantos, tamanho do texto e espaçamento no catálogo e no chat reais, o CSS para copiar e
      o contraste AA recalculado a cada mudança
- [x] **Decisão do usuário** (2026-12-10): valores do painel aprovados como estão (paleta do tampo)

**V3 · Telas, uma por vez** (depois do C5)
- [x] Catálogo → página do jogo e chat → tela da chave → erros e estados vazios → cabeçalho; cada
      tela com 2 versões e a escolha do usuário (as cinco aplicadas em 2026-12-10)
      - Catálogo (2026-12-10): "1 · Caixas na prateleira" (capa grande com o nome impresso, dois
        por linha no celular) e "2 · Fichas de jogo" (linhas com capa pequena, favoritos como
        atalhos no topo), maquetes em `components/propostas/catalogo-v3.stories.tsx` (Storybook:
        "Propostas/V3 · Catálogo") e capturas em `docs/design/v3/`. **Escolha do usuário
        (2026-12-10): 1 · Caixas na prateleira**, aplicada no `GameCard` e no `GameGrid`: o nome
        impresso na capa sobre uma faixa da madeira escura do tema (creme sobre fundo, par AA; a
        maquete usava branco e preto, trocados por tokens), caixa 4:5 no celular e 4:3 a partir do
        tablet, 2/3/4 colunas; no celular só jogadores e tempo (descrição e idioma do manual a
        partir do tablet). O teste da grade "1/2/3 colunas" virou "2/3/4" pela escolha. 4 testes
        novos, 8 de 8 mutações pegas, E2E 26 de 26
      - Página do jogo e chat (2026-12-10): "1 · Conversa na mesa" (balões; a resposta num cartão
        creme, faixa e miniatura com as cores da capa) e "2 · Fichas de regra" (cada pergunta vira
        uma ficha com a pergunta de título e a página como etiqueta; capa esmaecida no topo), em
        `components/propostas/chat-v3.stories.tsx` ("Propostas/V3 · Chat") e capturas em
        `docs/design/v3/`. **Escolha do usuário (2026-12-10): 2 · Fichas de regra**, aplicada no
        `ChatView`: cada pergunta e a resposta dela numa ficha de madeira com a lombada laranja (a
        pergunta é o título; os dois `article` "Sua pergunta" e "Resposta do EasyBoardGame"
        continuam, então leitores de tela e E2E leem igual), a capa do jogo esmaecida atrás do
        nome no cabeçalho (`coverColors` vindo da página) e as sugestões em lista com "Comece por
        aqui". Diferente da maquete: a citação continua no meio do texto, sem etiqueta no canto,
        porque uma resposta pode citar várias páginas, uma por frase. 18 testes novos (nenhum
        antigo mudou), 13 de 13 mutações pegas (duas escaparam e viraram testes: duas respostas
        seguidas; "Consultando" só na última ficha). Os E2E passaram a zerar as variáveis do login:
        com o `.env.local` preenchido, o `next start` as lia e o servidor não subia
      - Tela da chave (2026-12-10): "1 · Três passos" (provedor, chave e modelo numerados; a
        explicação abre e fecha) e "2 · Ficha compacta" (um card com a lombada das respostas,
        provedor numa barra, explicação sempre à vista com cadeado, modelos como tabela de
        preços), sem chave e com a chave salva, em `components/propostas/chave-v3.stories.tsx`
        ("Propostas/V3 · Chave") e capturas em `docs/design/v3/`. **Escolha do usuário
        (2026-12-10): 2 · Ficha compacta**, aplicada no `KeySettings`: ficha com a lombada laranja,
        provedor numa barra (o segmento mostra só "Claude/Gemini/GPT"; o rádio de verdade fica
        transparente por cima do segmento e guarda o nome inteiro, então E2E e leitor de tela não
        mudam), explicação com cadeado, a chave salva num selo com "Esquecer chave", e os modelos
        como tabela de preços. 8 testes novos (nenhum antigo mudou), 11 de 12 mutações pegas (a
        que escapou tira o `aria-hidden` do cadeado, que o lucide já põe sozinho). Primeira
        tentativa com o rádio `sr-only` quebrou 4 E2E (o Playwright não marca rádio de 1 px)
      - Erros e estados vazios (2026-12-10): o catálogo não tem busca, então os casos são o erro
        do chat, "jogo não encontrado" e o catálogo vazio. "1 · Na própria ficha" (o erro toma o
        lugar da resposta na ficha, lombada vermelha, botões ali; caixas de jogo tracejadas nos
        vazios) e "2 · Aviso na mesa" (ficha "sem resposta" e o aviso acima do campo; "não
        encontrado" já oferece os jogos; vazio numa ficha com lombada). As duas trazem um atalho
        novo, "Abrir chave e modelo", nos erros da chave. Em
        `components/propostas/erros-v3.stories.tsx` ("Propostas/V3 · Erros") e capturas em
        `docs/design/v3/`. **Escolha do usuário (2026-12-10): 2 · Aviso na mesa**, aplicada: o
        erro do chat saiu da conversa e virou um aviso acima do campo (`ErrorState` com as ações
        como botões de texto), a última ficha diz "Sem resposta." com a lombada apagada, e erros
        que a chave resolve (`isKeyErrorKind`: chave, modelo, saldo) ganham "Abrir chave e
        modelo", que abre o painel. `EmptyState` virou ficha com lombada e ícone opcional (dados
        no catálogo vazio); a página "não encontrado" mostra os jogos do catálogo abaixo da ficha
        (falha ao ler o catálogo não vira 500: só some a lista). 16 testes novos e 1 E2E por
        idioma (nenhum antigo mudou), 16 de 16 mutações pegas (duas escaparam e viraram testes:
        "Sem resposta." só na última ficha; o atalho não fecha o painel já aberto). Visto no
        celular: o cabeçalho do site corta "Entrar" (já era assim; fica para a tela do cabeçalho)
      - Cabeçalho (2026-12-10): no celular com login ligado, hoje "Entrar" sai cortado. "1 ·
        Gaveta" (no celular, marca + "Entrar"/inicial + menu; "Adicionar um jogo" e o idioma numa
        gaveta com rótulos inteiros) e "2 · Tudo à vista" (no celular, "+" e globo "EN" ao lado
        de "Entrar"). No computador as duas são iguais: tudo na barra, com o globo no idioma. Em
        `components/propostas/cabecalho-v3.stories.tsx` ("Propostas/V3 · Cabeçalho") e capturas
        em `docs/design/v3/`. **Escolha do usuário (2026-12-10): 1 · Gaveta**, aplicada: no
        celular, "Adicionar um jogo" e o idioma saem da barra (`hidden md:flex`) e o botão "Mais
        opções" (`MobileMenu`, depois da conta) abre uma gaveta com o link e os idiomas (o atual
        marcado com `aria-current`); Esc devolve o foco ao botão, escolher um link fecha. No
        computador a barra ficou como era (sem o globo da maquete). "Menu" virou "Mais opções" /
        "More options" porque o teste de mensagens não aceita texto igual nos dois idiomas. Com o
        login ligado, "Entrar" agora cabe no celular (borda em 348 px de 412). 10 testes novos e
        1 E2E por idioma rodando no computador e no Pixel 7 (nenhum antigo mudou), 16 de 16
        mutações pegas (duas escaparam e viraram testes: foco volta ao botão no Esc; "Adicionar
        um jogo" também fecha). Numa das 4 rodadas completas dos E2E, o de login ligado (pt-BR)
        falhou uma vez com erro de hidratação do React (#418); não voltou em 2 rodadas completas
        nem em 15 repetições dele: fica anotado como intermitente

**V4 · Acabamento**
- [x] Estados de carregamento, animações leves (respeitando `prefers-reduced-motion`), ícone do
      site e imagem de compartilhamento (Open Graph)
      - Hoje (2026-12-10): nenhum `loading.tsx`, nenhum ícone do site, nenhuma imagem Open Graph;
        o `prefers-reduced-motion` já zera as animações no CSS global. Duas versões, cada uma com
        ícone, imagem de compartilhamento e carregamento no celular: "1 · Dado na mesa" (o dado
        do cabeçalho como ícone; nome grande sobre caixas de jogo; o formato da tela pulsando) e
        "2 · Meeple" (meeple escuro num quadrado laranja; uma ficha de regra com a página;
        meeple pulando e "Abrindo o manual…"). Em 16 px o dado vira borrão e o meeple continua
        legível. Em `components/propostas/acabamento-v4.stories.tsx` ("Propostas/V4 ·
        Acabamento") e captura em `docs/design/v4/`.
      - **Escolha (2026-12-10): o ícone do dado (versão 1), o carregamento da versão 2 com o dado
        pulando no lugar do meeple, e a imagem de compartilhamento da versão 2 com o dado.**
        Ícone em `/<idioma>/icon` (32 px) e `/<idioma>/apple-icon` (180 px), imagem em
        `/<idioma>/opengraph-image` (1200×630, texto no idioma da página), todos PNG gerados com
        `next/og` (rotas sob o idioma porque o middleware redirecionaria `/icon`). As cores vêm de
        `lib/ui/brand-colors.ts`, conferidas contra os tokens do tema. O endereço absoluto da
        imagem usa `VERCEL_PROJECT_PRODUCTION_URL` na Vercel. Carregamento `PageLoading`:
        "Arrumando a mesa…" no catálogo e "Abrindo o manual…" no jogo, com `role="status"`, e o
        dado parado com movimento reduzido. O catálogo foi para o grupo `(catalogo)` e o jogo
        ganhou um `layout.tsx` que confere se ele existe antes do carregamento: com o
        `loading.tsx` a resposta já sai com 200, e o 404 de jogo inexistente tinha quebrado (o E2E
        pegou). 12 testes novos e 1 E2E por idioma (ícones e imagem existem, são PNG do tamanho
        certo, e o robô de rede social lê a imagem no `<head>`); nenhum teste antigo mudou. 14 de
        14 mutações pegas (uma escapou, espaço em volta do domínio, e virou teste)

**V5 · Tema por jogo** (era o "Pós-MVP · Tema por jogo")
- [x] Campo `theme` no `meta.json` (Zod) + validação de contraste AA com fallback para o tema base
      - `theme` aceita qualquer parte dos 19 tokens de cor (`lib/core/theme.ts`), só `#rrggbb`;
        token desconhecido invalida o `meta.json` (erro de digitação não some calado). O catálogo
        mistura as cores do jogo com o tema base e confere os mesmos 22 pares AA do tema base;
        se algum falhar, o jogo continua no catálogo sem o tema e o log lista os pares com a
        razão medida. `BASE_THEME` e `CONTRAST_PAIRS` são conferidos contra o `globals.css` e o
        teste de contraste do tema base. O cálculo de contraste foi para `lib/core/contrast.ts`
        (o `lib/ui/contrast.ts` reexporta)
- [x] Aplicar o tema do jogo como variáveis CSS no container do chat
      - `themeStyle` põe cada cor como `--token` no `style` do container do chat; os componentes
        não mudaram. A página passa o jogo por `toChatGame`. Story "Telas/ChatView · Com tema do
        jogo" (mesa verde). Junto com o item acima: 21 testes novos (o teste do tema base só
        passou a lista de pares para fora do `describe`, sem mudar nenhum par), 15 de 15
        mutações pegas (uma escapou, o limite exato de 4,5, e virou teste)
- [x] Stories de cada componente com o tema de cada jogo; o usuário escolhe o tema de cada jogo
      - Duas propostas por jogo ao lado do tema base, no ChatView de verdade (resposta com
        citações e erro de chave), cada uma medindo o próprio AA com a mesma conferência do
        catálogo; todas passam (menor contraste de texto entre 5,08 e 5,39). Jogo de Exemplo:
        "A · Feltro verde" (fundo e fichas verdes, laranja igual) e "B · Madeira com verde"
        (madeira de sempre, destaque verde-claro no lugar do laranja). Siege: "A · Azul-noite
        tático" (fundo e fichas azul-escuros, laranja do manual) e "B · Concreto e laranja"
        (cinza-concreto, laranja do manual). Em `components/propostas/temas-v5.stories.tsx`
        ("Propostas/V5 · Tema por jogo") e capturas em `docs/design/v5/`
      - Escolha do dono (2026-12-10): Jogo de Exemplo "B · Madeira com verde" e Siege "A ·
        Azul-noite tático", gravados no `theme` de cada `meta.json`. O do Siege fica só local
        (o manual não vai para o git). `tests/manuais/temas.test.ts` confere o tema escolhido de
        cada jogo e que o tema de todo jogo em `manuais/` passa no AA (o catálogo descartaria o
        tema calado); 4 testes novos, 2 mutações pegas

**Fim da Fase V** (2026-12-10): as escolhas do V3 ao V5 (telas, ícone, carregamento,
compartilhamento e tema de cada jogo) entraram no `docs/DESIGN.md`, aprovadas pelo dono. As maquetes
em `components/propostas/` foram apagadas; as capturas continuam em `docs/design/`. Fica só o
"Propostas/V2 · Painel de ajuste", que o `DESIGN.md` indica para experimentar cores.

**App Android:** usa os mesmos tokens do `DESIGN.md`; quando o visual mudar, acompanha numa etapa
própria da Fase D.

## ~~v2 · RAG~~
Virou a Fase R (2026-12-07).

# Retrato de 2026-12-22 (movido em 2026-12-23)
As Fases G e E, os itens abertos e o rumo do projeto como estavam no PLANO.md antes da fase final. Os `[ ]` daqui não são
mais marcados: cada um continua no PLANO.md, na etapa final ou em "Fora da fase final".

## Onde estamos (2026-12-22)
- **No ar:** o site com a Fase G (teste grátis, desde 2026-12-21) e a Fase E (respostas mais versáteis, desde 2026-12-22)
- **Agora:** o piloto da Fase G (falta o usuário escolher a loja e a comunidade) e o acompanhamento da Fase E no PostHog
- **Parado por falta de verba para evals:** o PR 4 da Fase E, o modo `rag` e os modelos novos na lista
- **Depois:** o resto da Fase A e, se aprovado, o FAQ oficial ([proposta](PLANO-FAQ.md))
- **Concluído:** F0 a F11 e as fases L, P, M, R, Py, X, O, C, D, A e V, com a refatoração. O registro completo de
  cada uma está em [docs/PLANO-HISTORICO.md](PLANO-HISTORICO.md); **não é preciso ler para uma tarefa nova**.
  O que sobrou delas está em "Itens abertos das fases anteriores", aqui embaixo

## Fase G · Teste grátis com limite de gasto (aprovada em 2026-12-19)
Objetivo: alguém numa loja ou comunidade pergunta **sem chave e sem cadastro**, e o dono gasta no
máximo **US$ 5 por mês**. Custos, travas, riscos e itens de cada etapa em
[docs/PLANO-TESTE-GRATIS.md](PLANO-TESTE-GRATIS.md).
- **Limites:** 5 perguntas por dia por pessoa no teste aberto (US$ 2 por mês no total); 15 com convite
  de loja (US$ 1,50 por mês cada); no site todo, US$ 0,50 por dia e US$ 5 por mês
- **Só** Haiku 5.5, effort low, com o manual inteiro. Banco fora do ar = grátis desligado
- [x] G1 · Regra e contagem (`lib/core/free-tier.ts`, porta `UsageStore`, tabelas no Neon) — migração 0005
      aplicada e trava provada no Neon com 60 pedidos ao mesmo tempo em 2026-12-20 (detalhe no
      docs/PLANO-TESTE-GRATIS.md)
- [x] G2 · Rota do chat com a chave separada do grátis (`FREE_API_KEY`, `FREE_TIER`) — feito em
      2026-12-20, publicado em 2026-12-21. Detalhe no docs/PLANO-TESTE-GRATIS.md
- [x] G3 · Tela: contador "Fichas na mesa", cartão de limite e privacidade — feito em 2026-12-20,
      publicado em 2026-12-21 (`GET /api/free`; detalhe no docs/PLANO-TESTE-GRATIS.md)
- [x] G4 · Convites por link e QR code (`npm run convite`) — feito em 2026-12-20, publicado em 2026-12-21
      (migração `0006_invite_show_name.sql` aplicada no Neon em 2026-12-20; detalhe no docs/PLANO-TESTE-GRATIS.md)
- [ ] G5 · Evals com os limites, publicação e piloto de 30 dias com 1 loja e 1 comunidade
      (2026-12-21: textos revistos, medição do gasto e dos bloqueios prontas e evals com 6.000 tokens de
      resposta em 139/139; aviso na tela quando a resposta é cortada pelo limite. **No ar desde
      2026-12-21**, conferido com uma pergunta grátis no site. Alertas de 50% e 80% criados no PostHog em 2026-12-22. Faltam o
      primeiro convite e os 30 dias do piloto)
- [ ] G6 · App Android (depois do piloto)

**Só o usuário pode fazer:** falar com a loja e a comunidade do piloto. A chave já está na Vercel
(2026-12-21). O limite de US$ 5 do workspace e a recarga automática desligada foram conferidos pelo usuário em
2026-12-22.

## Fase E · Respostas mais versáteis (aprovada em 2026-12-21)
Origem: "O que é stamina?" no 6: Siege voltou como "não encontrei", e o manual responde com o nome
Resistência (p. 11). Objetivo: o bot fica **livre para entender a pergunta e preso ao manual para
afirmar a regra**. Detalhes, riscos e decisões em [docs/PLANO-VERSATILIDADE.md](PLANO-VERSATILIDADE.md).
- **Decisões de 2026-12-21:** anda junto com o piloto da Fase G; o experimento 001 termina antes do prazo,
  como inconclusivo, quando o prompt novo for publicado; o bot pode concluir juntando regras, marcando
  que é conclusão e citando todas elas
- [x] E1 · Medir como está hoje: perguntas com outros nomes, de conclusão, vagas e armadilhas novas
      (53 casos, `npm run eval -- --e1`. Ponto de partida em 2026-12-21, 3 rodadas: 143 de 159; outros
      nomes 29 de 42, conclusões 36 de 36, vagas 24 de 24, armadilhas 54 de 57, nenhuma com regra inventada)
- [ ] E2 · Prompt novo: entende sinônimos e outras línguas, conclui com fonte, mostra a regra mais próxima
      (prompt `2026-12-22.1` no `main` desde 2026-12-22, PR 2: 153 de 159, outros nomes 36 de 42, armadilhas
      57 de 57; só "stamina" falha. O aviso de conclusão está no PR 4, que piorou o resultado (592 de 612) e ficou
      para depois, sem verba para medir de novo (decisão do usuário, 2026-12-22). Falta decidir se a recusa mostra as regras próximas. **No ar desde 2026-12-22**)
- [ ] E3 · Lista "outros nomes" por jogo (arquivo opcional, validador, bloco do manual e lista de
      exemplo implementados. Medido em 2026-12-22 com as listas locais: 601 de 612; no E1, 155 de 159 e
      outros nomes 40 de 42; "stamina" entendida em 6 de 6. O bot às vezes cita a lista para a pessoa: correção no PR 4, adiada)
- [ ] E4 · Comparar effort low e medium (só se ainda faltar)
- [ ] E5 · Publicar e acompanhar a taxa de "não encontrei" (**no ar desde 2026-12-22**, com o prompt `2026-12-22.1`,
      conferido no site com "Como funciona a stamina?": respondeu com Resistência, p. 11; na tela, convite
      discreto abaixo da última resposta concluída que começa com a frase de recusa, sem nova chamada ao modelo;
      resultados dos evals em `docs/RESULTADOS.md`. Falta comparar no PostHog as taxas de "não encontrei" e de 👎)

## Itens abertos das fases anteriores
Só o que falta. O contexto de cada um está na mesma fase do [histórico](PLANO-HISTORICO.md).

**Evals e modelos (gastam tokens: perguntar antes)**
- [ ] Fase P · Evals de cada modelo novo **antes de liberar**: responder só pelo manual, citar a página, frase exata de
      "não encontrado", idioma da pergunta e ícones do glossário. Modelo que não passar não entra na lista. Gemini e
      GPT esperam as chaves, que o usuário vai providenciar
- [ ] Fase P · Mesmo system prompt para todos (cache e um texto só); se algum modelo precisar de ajuste, decidir com os
      evals, sem criar um prompt por provedor
- [ ] Fase R · Medir o modo `rag` com o prompt novo e as listas da Fase E antes de ligar a flag `retrieval_mode`. Até lá,
      `full_context`

**App Android** ([EasyBoardGame-Android](https://github.com/RafaelNAIP/EasyBoardGame-Android))
- [ ] Fase D · **Testar num aparelho de verdade** (precisa do usuário): instalar o APK de debug, conferir o Keystore, o
      stream e o teclado. Sem isso o app não foi visto rodando
- [ ] Fase D · **Primeiro APK no GitHub Releases** (publicar: pedir antes). Falta decidir a assinatura do APK de release
      (chave de assinatura guardada fora do repositório)
- [ ] Fase D · Escolha de modelo no app (hoje vai sem `model` e o servidor usa o padrão)
- [ ] Fases C e D · Login com o mesmo provedor do site e favoritos sincronizados. As mudanças exigem `Origin` do site,
      então o app vai precisar de outro caminho (ex.: token do Better Auth)

**Envio de jogos pelo site (A6)**
- [ ] Decidir antes onde ficam os arquivos enviados e quem responde pelos direitos (perguntar ao usuário)
- [ ] Upload do `clean.md` + `meta.json` + gabarito por quem está logado; validador no servidor
- [ ] Fila "em revisão" visível só para o mantenedor; aprovar publica o jogo

**Outros**
- [ ] Fase C · Registrar as decisões das telas de conta e favoritos em `docs/DESIGN.md` (o README já descreve a arquitetura)
- [ ] Refatoração · Fase 11 (opcional, pulada): B2 (prompt montado das partes, com hash fixo) e B5 (miudezas)

## Git e GitHub
- Repositório: https://github.com/RafaelNAIP/EasyBoardGame
- **Antes de qualquer `git push`, perguntar ao usuário e esperar o "sim".** Commit local pode;
  push nunca sem pedir, nem quando o push anterior foi aprovado.
- O `.gitignore` deixa de fora todo `manuais/*` exceto os liberados (hoje só `manuais/exemplo/`).
  Jogo novo com licença liberada: adicionar `!manuais/<id>/` no `.gitignore` no mesmo commit.
- Nunca versionar `.env.local`, chaves ou `evals/results/` (as respostas citam o manual).

## Rumo do projeto e direitos autorais (revisto em 2026-12-01)
- **Código aberto, portfólio e uso próprio**, sem fins lucrativos. Cada pessoa usa a **própria
  chave** da Anthropic ("traga sua chave", F10); no máximo um link de doação no rodapé.
  Em 2026-12-19 o usuário aprovou também um **teste grátis com teto de US$ 5 por mês** (Fase G).
- O código é do projeto; o **texto, os ícones e as imagens dos manuais são das editoras** (as
  regras em si não são protegidas, LDA art. 8º, II, mas o `clean.md` é quase cópia literal).
- **Decisão do usuário:** publicar no Vercel os jogos que ele adicionar (ex.: 6: Siege), ciente do
  risco. Se chegar qualquer aviso de editora: **tirar o deploy do ar e remover o jogo**.
- Mesmo assim, os manuais de editoras **não vão para o repositório público** (lá qualquer um baixaria
  o texto inteiro). Como eles chegam ao deploy é decisão da F11.
- Nada de logo ou arte do jogo na UI; o nome só para identificar o jogo; crédito à editora.
- Preferir jogos com manual liberado (domínio público, Creative Commons ou autorização por escrito;
  "PDF grátis no site" não é licença).

# Fase final (etapas concluídas, movidas do PLANO.md)

## Etapa 2 · RAG em produção
Última medição (2026-12-11, prompt antigo, 58 casos do Siege e do Exemplo): `rag` 55 e 57, `full_context` 56. Histórico em
[docs/decisions/rag-vs-full-context.md](decisions/rag-vs-full-context.md).

**O que a leitura do código mostrou em 2026-12-23:**
- O teste grátis usa sempre o manual inteiro (`app/api/chat/route.ts`). Ligar só a flag atingiria apenas quem traz chave
- Só Exemplo e 6: Siege estão no banco. Os outros são pequenos: o RAG custaria mais e não ajudaria
- A busca usa a pergunta como foi escrita e não conhece a lista de outros nomes: "stamina" pode não achar Resistência
- O limite é de 60 perguntas por hora por IP. O Siege tem 77 casos, então uma rodada para no meio; e uma loja, com todos
  no mesmo Wi-Fi, também bateria nele
- No `rag`, o texto da pergunta vai para a OpenAI (embeddings), e a página de privacidade precisa dizer isso
- A chave de embeddings foi criada para 60 dias, por volta de 2026-12-07: vence no começo de fevereiro de 2027

**Tarefas**
- [x] Busca com os outros nomes (2026-12-23): a pergunta leva junto o termo do manual quando usa um nome da lista
      (`searchQuestion`). Só a busca vê isso; o modelo recebe a pergunta como foi escrita
- [x] Medir o Siege em `rag` (2026-12-23, 2 rodadas, US$ 0,16): **reprovado, 79 de 83 em cada**. Acerto parecido com o do
      manual inteiro (95,2% contra 96,0%), sem regra inventada. O que reprova: em uma armadilha por rodada o bot recusa certo
      e fala em "trechos que tenho". Com cache quente, o `rag` saiu mais caro (US$ 0,00099 contra 0,00078) e mais lento
      (3,5 s contra 1,8 s, do computador local); ganha com cache frio
- [x] Uma tentativa só no `rag` (2026-12-23): etiqueta `<secao>`, nota sem a palavra "trechos" e corretor mais rígido.
      **Aprovado: 80 e 81 de 83, com 22 de 22 armadilhas nas duas rodadas.** O manual inteiro não mudou
- [x] Escolher o modo pelo tamanho (2026-12-23): `rag` só no manual acima de **45 mil letras** (cerca de 20 mil tokens, umas
      15 páginas cheias) e aprovado nos evals em `rag`. Hoje, só o 6: Siege. Os menores e a aula do zero continuam com o
      manual inteiro. A flag `retrieval_mode` fica como botão de desligar
- [x] Falha na busca, no banco ou no limite por hora: responde com o manual inteiro, não com erro (2026-12-23). A busca
      tem 5 segundos; passou disso, conta como falha. Quem usa a própria chave paga o manual inteiro nessa resposta
- [x] Teste grátis também com `rag` (decisão do usuário, 2026-12-23), com a mesma regra. Com cache frio, uma pergunta do
      Siege cai de cerca de US$ 0,0065 para perto de US$ 0,001
- [x] Privacidade em pt e en (2026-12-23): nos manuais grandes, a pergunta também pode ir para a OpenAI
- [x] Eval com casos de conversa (`before`) e 11 conversas no gabarito do Siege (2026-12-23)
- [x] Medir o Siege em `rag` com conversas (2026-12-23): uma rodada reprovada e uma aprovada. O bot desmentia respostas
      certas quando a regra anterior não vinha na busca
- [x] **Decisão (2026-12-23): `rag` só na primeira pergunta.** Da segunda em diante, manual inteiro, como já é no site. Nas
      perguntas soltas, em 4 rodadas, o `rag` fez 320 de 332 (87 de 88 armadilhas); o manual inteiro, em 3, fez 238 de 249
      (64 de 66)
- [x] `RETRIEVER=vector` criada na Vercel e site publicado (2026-12-23). Sem a flag, todos seguem com o manual inteiro
- [x] **Aprovação: 2 rodadas seguidas aprovadas nas 83 perguntas soltas do Siege** (2026-12-23). Das 4 rodadas, 3 passaram
- [x] Usuário: flag `retrieval_mode` criada no PostHog (2026-12-23). A chave de embeddings vence no começo de fevereiro de 2027
- [x] Conferido no site (2026-12-23): 1ª pergunta em `rag` (5,4 s, US$ 0,00098, p. 28 e 9 certas); a continuação em
      `full_context` (2,7 s, US$ 0,0062). O trace no PostHog não foi aberto

**Se não passar:** o manual inteiro continua, e o resultado documentado é a entrega. Não baixar o critério para ligar.
