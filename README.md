**Português** | [English](README.en.md)

# EasyBoardGame

Um chat que tira dúvidas de regras de jogos de tabuleiro usando **só o manual oficial** e mostra a seção e a página de
cada resposta, para você conferir.

**[Abrir o site](https://easyboardgamevercelapp.vercel.app/pt-BR)**: dá para perguntar de graça, sem cadastro, em português ou inglês.
Projeto de estudo e portfólio, de código aberto e sem fins lucrativos. No código, ele se chama RuleBot.

![Catálogo do site com quatro jogos: 6: Siege, Coup, Dixit e Splendor](docs/img/catalogo-pt.webp)

## O caso

### O problema

Todo mundo já parou uma partida para procurar uma regra no manual. Perguntar a um chatbot comum é rápido, mas ele pode misturar
edições, inventar uma regra e soar seguro do mesmo jeito. Aqui, o bot só afirma o que está no manual, diz de que página tirou e,
quando a regra não está lá, abre a resposta com "Não encontrei isso no manual".

![Uma resposta no chat, com o selo da seção e da página ao lado de cada regra](docs/img/resposta-pt.webp)

*A tela do chat com o jogo fictício que acompanha o código.*

### Como eu decido se está bom

Por testes de resposta (evals), não por impressão. São **204 perguntas com gabarito**, e uma parte são armadilhas: perguntas que o
manual não responde. Um jogo só entra com 100% das armadilhas e das perguntas de ícone, nenhuma página inventada e
pelo menos 90% do resto. As regras de
decisão são escritas antes de medir.

| Decisão | O que os números mostraram |
|---|---|
| Modelo | Haiku 5.5 e Sonnet 5.5 empataram em 72 de 73. As 73 perguntas custaram cerca de US$ 0,05 no Haiku e US$ 0,96 no Sonnet. Ficou o Haiku |
| Entender outros nomes ("stamina" para Resistência) | O prompt novo e uma lista de nomes por jogo levaram de 143 para 155 acertos em 159 |
| RAG ou manual inteiro | Acerto parecido em perguntas soltas; o RAG foi pior em conversas. Cada um ficou onde é melhor (abaixo) |

### RAG ou manual inteiro?

Os manuais pequenos vão inteiros no prompt, com cache. O maior deles tem cerca de 48 mil tokens, e nele comparei os dois caminhos,
com 83 perguntas soltas e o mesmo modelo:

| | RAG (4 rodadas) | Manual inteiro (3 rodadas) |
|---|---|---|
| Respostas certas | 320 de 332 (96,4%) | 238 de 249 (95,6%) |
| Armadilhas certas | 87 de 88 | 64 de 66 |
| Mediana de tempo | 3,4 s | **1,8 s** |
| Custo por pergunta, cache quente | US$ 0,0010 | **US$ 0,0008** |
| Custo por pergunta, cache frio (calculado) | **US$ 0,0012** | US$ 0,0064 |

A diferença de acerto é pequena e pode ser sorte. O ganho do RAG é o custo quando o cache está frio, o caso comum num site com
pouco movimento. Por isso ele responde **só a primeira pergunta** da conversa, e só no manual grande. Se a busca falhar, o manual
inteiro responde. A medição completa, com os limites dela, está em
[docs/decisions/rag-vs-full-context.md](docs/decisions/rag-vs-full-context.md).

### O que deu errado

- **O RAG desmentia respostas certas.** Na segunda pergunta de uma conversa, se a regra anterior não vinha na busca, o bot dizia que ela
  não estava no manual: 5 de 11 conversas. Melhorar a busca baixou para 1 de 11, mas não resolveu. A saída foi mandar o manual
  inteiro da segunda pergunta em diante.
- **Um ajuste no prompt piorou outra coisa.** Um reforço contra o bot falar em "trechos" derrubou o manual inteiro de 44 para 41 acertos em
  44. Os evals pegaram antes de ir ao ar, e o ajuste foi desfeito.
- **O experimento A/B terminou inconclusivo.** Foi encerrado antes do prazo, porque o prompt novo mudaria as duas versões. A métrica
  principal não foi consultada.
- **Defeito conhecido:** em 5 de 612 respostas, o bot citou a lista interna de outros nomes como se fosse parte do manual. Duas
  tentativas de corrigir erraram mais armadilhas, e nenhuma entrou.

### Quanto custa manter

O teste grátis tem um teto de **US$ 5 por mês**, com limites por pessoa, por rede e por dia, e também na conta da Anthropic. Se o banco que
conta as perguntas falhar, o grátis para, em vez de gastar sem controle. Depois do limite, a pessoa pode usar a própria chave, que
fica só no navegador dela.

### O que ficou de fora

- **Uso real:** o teste com jogadores está começando. Ainda não há número de uso que signifique alguma coisa.
- **Gemini e GPT:** funcionam com a chave da pessoa, mas ainda não passaram pelos evals.
- **App Android:** [catálogo e chat prontos](https://github.com/RafaelNAIP/EasyBoardGame-Android), mas ainda não testado num celular de verdade.

### Como foi feito

Next.js 15, TypeScript, AI SDK 5, Claude, Postgres com pgvector (Neon), Better Auth, next-intl, PostHog e ingestão em Python. Os testes vêm
antes do código: são mais de 2.600 testes de unidade e de componente, 38 de ponta a ponta e 43 em Python. O código foi escrito com
assistentes de IA (Claude Code e Codex); as decisões de produto, de gasto e de publicação são minhas. Os números de cada fase
estão em [docs/RESULTADOS.md](docs/RESULTADOS.md), e o que falta, no [PLANO.md](PLANO.md).

## Como rodar

Requisitos: Node 20+.

```bash
npm install
cp .env.example .env.local
```

Abra `.env.local` e preencha **`ANTHROPIC_API_KEY`** com a sua chave do Claude
(gere em https://console.anthropic.com → *API Keys*) e deixe **`ALLOW_SERVER_KEY=true`**.
O `.env.local` está no `.gitignore`; nunca commite a chave.

**Traga sua chave.** Fora do teste grátis (abaixo), o site não paga as perguntas de ninguém: cada
pessoa manda a própria chave no header `x-llm-key`. Vale chave da Anthropic (Claude), do Google (Gemini) ou da OpenAI
(GPT): o provedor sai do nome do modelo (`claude-…`, `gemini-…`, `gpt-…`), e o painel
"Chave e modelo" guarda uma chave por provedor, só no navegador. Sem chave e sem o teste
grátis, a rota responde 401 e o modelo nem é chamado. Com `ALLOW_SERVER_KEY=true`, quem não manda chave usa a chave do
servidor do `LLM_PROVIDER` (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` ou
`OPENAI_API_KEY`; uso local e evals). **Em produção (Vercel) não defina `ALLOW_SERVER_KEY`** (o
padrão é `false`) nem as chaves: se a flag for ligada num deploy da Vercel (production ou
preview), o servidor recusa a configuração e ninguém usa a chave do servidor.

**Teste grátis (Fase G, no ar desde 2026-12-21).** A rota atende quem não manda chave, com um
teto de US$ 5 por mês (plano em [docs/PLANO-TESTE-GRATIS.md](docs/PLANO-TESTE-GRATIS.md)), mas ele só
liga com `FREE_API_KEY` (chave de um workspace só do teste, com limite mensal), `FREE_TIER_SECRET`
(32 caracteres ou mais; assina o cookie da pessoa e esconde pessoa e IP no banco) e `DATABASE_URL`
(com as migrações 0005 e 0006 aplicadas). Sem as duas primeiras, o site fica como antes; só uma delas, ou sem o
banco, o servidor não sobe; `FREE_TIER=off` desliga sem erro. Vale só para pedidos do próprio site
(cabeçalho `Origin`), sempre com Haiku 5.5 e effort low (o modo, manual inteiro ou RAG, segue a mesma regra de quem traz a chave). A tela (G3) lê o saldo em
`GET /api/free` (só leitura: não reserva, não chama o modelo, não cria cookie, `Cache-Control: no-store`;
devolve `{ "enabled": false }` com o grátis desligado ou o banco com erro ou lento, e, ligado, `limit`,
`questionsLeft` e, se bloqueado, o mesmo `code` e `resetsAt` do POST). Sem chave própria e com o grátis
ligado, o chat abre pronto, com as "fichas" do dia; no limite, um cartão leva à chave própria.

**Convites do teste grátis (G4).** Uma loja ou comunidade ganha um link `/convite/<código>` (e um QR
code): quem abre recebe o cookie assinado `rb_invite` (o id do convite, nunca o código), tem 15
perguntas por dia em vez de 5, sem limite por IP, e o gasto vai para o saldo do próprio convite
(US$ 1,50 por mês). O convite é conferido no banco a cada pergunta: desligar vale na hora, e a pessoa
volta ao teste aberto (o cookie é apagado). Abrir o link não gasta pergunta; um código errado, vencido
ou desligado leva ao catálogo com o mesmo aviso, sem dizer o motivo. Com `--mostrar-nome`, a tela diz
"Acesso oferecido por Loja X". Quem cuida dos convites usa, com a `DATABASE_URL` no `.env.local`
(e a `FREE_TIER_SECRET`, só para o gasto aparecer no `listar`):

```
npm run convite -- criar "Nome do grupo" [--dias 30] [--mostrar-nome] [--url https://...]
npm run convite listar
npm run convite -- renovar <id> [--dias 30]
npm run convite trocar <id>      # código novo; o link antigo para de valer
npm run convite desligar <id>
npm run convite ligar <id>
```

`criar` e `trocar` mostram o link uma única vez (só o hash fica no banco) e gravam o QR code em SVG,
de 10 cm, na pasta `convites/` (ignorada pelo git; o QR é gerado localmente, nunca por um serviço
externo). O endereço base é `--url`, a variável `SITE_URL` ou o site publicado. O comando avisa
quando há mais de 2 convites ligados: o teto de US$ 5 só comporta o teste aberto (US$ 2) e dois convites.

**Limites.** Cada pergunta tem até 2000 caracteres e só as últimas 20 mensagens da conversa vão
para o modelo (`lib/core/limits.ts`). O limite de requisições por IP fica no firewall da Vercel,
não no código: no painel do projeto, *Firewall → Configure → New Rule*, condição *Request Path*
igual a `/api/chat`, ação *Rate Limit* por IP (ex.: 20 requisições a cada 60 s). O plano Hobby
permite 1 regra de rate limit por projeto.

```bash
npm run dev        # http://localhost:3000
npm test           # Vitest (projetos "unit" e "components")
npm run typecheck  # tsc --noEmit (strict)
npm run lint       # ESLint 9 (eslint-config-next, flat config em eslint.config.mjs)
npm run knip       # arquivos, exports e dependências sem uso (knip.json)
npm run test:e2e   # Playwright no navegador, contra o build de produção (modelo falso, sem tokens)
npm run storybook  # catálogo de componentes em http://localhost:6006
npm run eval       # evals contra o /api/chat rodando (gasta tokens)
npm run revisar -- <id>  # revisão de um jogo para o Pull Request (pede confirmação antes de gastar)
```

Evals: com o `npm run dev` rodando, `npm run eval` faz cada pergunta pela rota real:
- as perguntas padrão de cada jogo;
- o `manuais/<id>/gabarito.json` de cada jogo.

Ele corrige, imprime ✓/✗ por caso e mostra se cada jogo foi aprovado ou reprovado. Também grava
`evals/results/<data>.json`. `npm run eval -- <id>` roda um jogo só. Outra porta:
`EVAL_BASE_URL=http://localhost:3100 npm run eval`. `EVAL_CONCURRENCY` (padrão 2) limita as
perguntas simultâneas. Sai com código 1 se algum caso falhar.
Mudou a correção ou o gabarito? `npm run eval:regrade` recorrige a última rodada salva sem gastar
tokens (ou `npm run eval:regrade -- evals/results/<arquivo>.json` para uma específica).

E2E: `npm run test:e2e` roda `npm run build && npm run start` na porta 3107 e abre o Chromium do
Playwright (na primeira vez: `npx playwright install chromium`). O fluxo smoke, nos dois idiomas, é
home → jogo de exemplo → pergunta → resposta em streaming com citação de página, e falha com
qualquer erro no console do navegador. O LLM é um modelo falso (`E2E_FAKE_LLM=1`, escolhido só no
`lib/server/container.ts`): nenhum token é gasto e o PostHog fica desligado. O `playwright.config.ts`
define todas as variáveis, então o seu `.env.local` não entra. O `E2E_FAKE_LLM=1` é recusado num
deploy da Vercel (o build falha). O E2E também cobre as telas de erro (sem chave, pergunta longa, limite por hora), o painel de chave de cada provedor, a troca de idioma e o smoke num celular (projeto `mobile`). As telas de erro vêm de um segundo servidor na porta 3108, sem chave do servidor e com `E2E_QUESTION_LIMIT=1` (uma pergunta por IP por hora, contador em memória); essa variável é recusada num deploy da Vercel, como a `E2E_FAKE_LLM`. Um terceiro servidor, na porta 3109, roda com o login **ligado** (apps OAuth e banco fictícios) e confere que, sem entrar, o chat e o catálogo funcionam como antes. O E2E refaz o build em `.next/`. No GitHub, o job `check` roda, nesta ordem: `lint`, `typecheck`, `knip`, `test`, `validar --publicar`, `build`, `build-storybook` e `test:e2e`.

## Adicionar um board game

Cada jogo é uma pasta em `manuais/` com dois arquivos obrigatórios e arquivos opcionais. Não há upload nem banco: o jogo
entra no catálogo assim que a pasta é commitada e o app é publicado de novo.

```
manuais/<game-id>/
  meta.json   # metadados do catálogo (validados com Zod)
  clean.md    # o manual inteiro, em Markdown, no formato descrito abaixo
  gabarito.json  # perguntas de teste do jogo (opcional, recomendado)
  outros-nomes.json  # equivalentes dos termos do manual (opcional)
```

### Passo a passo
1. **Escolha o `<game-id>`:** um slug com `a-z`, `0-9` e hífen (ex.: `ticket-to-ride`).
   Ele vira a URL `/jogo/<game-id>`.
2. **Crie `manuais/<game-id>/meta.json`** (o `id` precisa ser **igual** ao nome da pasta).
3. **Crie `manuais/<game-id>/clean.md`** seguindo a estrutura abaixo. No Claude Code, a skill
   `/criar-manual` (`.claude/skills/criar-manual/`) gera os três arquivos a partir do PDF em
   `manuais-fonte/<game-id>/manual.pdf`, perguntando cada ícone com a página.
4. **Valide:** `npm run validar <game-id>` confere o formato sem gastar tokens:
   - glossário no topo;
   - todo `[marcador]` definido no glossário;
   - nenhum símbolo solto nem nota entre colchetes;
   - páginas em ordem;
   - `meta.json` válido;
   - `outros-nomes.json` válido, se existir (lista não vazia de objetos com `termo` do manual e
     `nomes` equivalentes, sem nomes ambíguos entre termos nem campos extras).

   Mostra também o tamanho estimado e o custo do cache. O `npm test` roda o mesmo validador
   em todos os jogos.
5. **Confira no app:** `npm run dev` e veja se o jogo aparece no catálogo. Se não aparecer,
   o terminal mostra um aviso `[catalog] jogo "<game-id>" ignorado: <motivo>`.
6. **Escreva as perguntas de teste** em `manuais/<game-id>/gabarito.json` (formato na Etapa 6 de
   [docs/PROMPT-CLEAN-MD.md](docs/PROMPT-CLEAN-MD.md)), com pelo menos 1/3 de perguntas cuja
   resposta **não** está no manual.

   O `npm run eval -- <game-id>` junta essas perguntas com as **perguntas padrão**, que o site
   gera para todo jogo:
   - número de jogadores, como se vence e preparação;
   - uma pergunta por ícone do glossário;
   - armadilhas que precisam dar "não encontrei".

   O jogo é **aprovado** com 100% das armadilhas e das perguntas de ícone, nenhuma página inventada
   nas fontes citadas e pelo menos 90% das demais perguntas. São de ícone as perguntas padrão do
   glossário e as do `gabarito.json` com `id` começando por `icone-`.
7. **Para mandar ao repositório**, o `meta.json` precisa de `publisher` (editora) e `license`
   (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0` ou `autorizacao`; `local` é só para uso no seu
   computador). `npm run validar -- <game-id> --publicar` confere, e é o que o GitHub roda em todo
   Pull Request. Passo a passo da contribuição: [CONTRIBUTING.md](CONTRIBUTING.md).
8. **Revise:** com o `npm run dev` rodando, `npm run revisar <game-id>` valida o manual, mostra
   quantas perguntas vai fazer e o custo estimado por modelo, e pede confirmação (`--sim` pula;
   `--en` também faz as perguntas padrão em inglês).
   Depois grava `evals/results/revisao-<game-id>-<data>.md`, o relatório para o Pull Request
   (também na tela `/tutorial` do site).

### `meta.json`

```json
{
  "id": "ticket-to-ride",
  "name": "Ticket to Ride",
  "manualVersion": "Edição brasileira, rev. 2015",
  "language": "pt-BR",
  "description": "Construa rotas de trem pelo mapa.",
  "minPlayers": 2,
  "maxPlayers": 5,
  "playTimeMinutes": 60
}
```

| Campo | Obrigatório | Observação |
|---|---|---|
| `id` | sim | igual ao nome da pasta |
| `name` | sim | nome exibido no catálogo |
| `manualVersion` | sim | edição/revisão do manual; regras mudam entre edições |
| `language` | sim | idioma do manual (`pt-BR`, `en`…). O bot responde no idioma da pergunta, mesmo se o manual for em outro |
| `description`, `minPlayers`, `maxPlayers`, `playTimeMinutes`, `coverImage` | não | aparecem no card do catálogo |
| `coverColors` | não | 1 a 3 cores `#rrggbb` tiradas do manual (caixa, equipes, peças) para a capa gerada do card; sem elas, a capa usa as cores do tema |
| `theme` | não | cores do jogo na página do chat, por token do tema (`{"background": "#0f2a1d", "card": "#1a3d2b"}`; tokens em `lib/core/theme.ts`), só `#rrggbb`. Se a mistura com o tema base não passar no contraste AA, o jogo usa o tema base e o log diz quais pares falharam |

Campos fora dessa lista são descartados.

### Estrutura do `clean.md`

O bot **só sabe o que está neste arquivo** e cita as seções e páginas dele. Então:
transcreva o manual inteiro, sem resumir, e preserve a numeração original.

````markdown
# <Nome do jogo> — Manual de Regras (<edição>)

## Glossário de símbolos
- **[moeda]**: círculo dourado com "$". Recurso usado para pagar cartas. (p. 2)
- **[ação]**: seta circular branca. Indica uma ação extra no turno. (p. 3)

## 1. Objetivo (p. 2)
Texto da regra, como está no manual...

## 2. Preparação (p. 2)
### 2.1 Componentes (p. 2)
...

## 3. Turno (p. 3)
Pague 2 [moeda] para jogar uma carta...

## Perguntas frequentes / Errata (p. 12)
...
````

**Regras do formato:**

1. **Glossário de símbolos logo no topo.** Todo ícone que o manual usa (dados, recursos, cartas,
   tokens, marcadores do tabuleiro) ganha uma entrada com:
   - um nome curto entre colchetes;
   - uma descrição visual breve (forma, cor, desenho), para o usuário reconhecer o ícone na mesa;
   - o significado;
   - a página onde aparece.

   Sem o glossário, uma frase como "pague 2 [ícone]" vira "pague 2" e a regra perde o sentido.
2. **Marcador no lugar de cada ícone.** No texto, substitua todo ícone pelo nome dele no
   glossário, entre colchetes, sempre com o mesmo nome: `[moeda]`, nunca `[moedas]` ou `[dinheiro]`.
3. **Títulos com o número de seção e a página do manual original:** `## 3. Turno (p. 3)`.
   Use `##` para seções e `###` para subseções. Se o manual não tiver numeração de página,
   omita o `(p. N)`; não invente.
4. **Texto fiel.** Transcreva sem resumir, reinterpretar ou acrescentar regras da casa.
   Exemplos e casos especiais do manual entram, porque são onde as dúvidas aparecem.
5. **Tabelas, listas e exemplos** viram Markdown simples (tabela ou lista).
6. **FAQ e erratas oficiais** entram no fim, numa seção própria com a fonte (página ou
   documento oficial e data).
7. **Fica de fora:** capa, créditos, índice, propaganda e textos de ambientação sem regra.

> Dica: o modelo lê bem páginas de PDF e pode ajudar a propor o glossário e a transcrição.
> Revise tudo à mão antes de commitar: ícones pequenos e parecidos são onde ele erra.

Veja um exemplo completo em `manuais/exemplo/`.

## Estrutura

```
app/
  globals.css                Tailwind + tokens do tema (validados por tests/ui/theme.test.ts)
  [locale]/layout.tsx        casca HTML com <html lang>, fonte Nunito, tema escuro, mensagens
  [locale]/(catalogo)/page.tsx  catálogo (listGames), renderizado a cada visita por causa do nonce da CSP
  [locale]/(catalogo)/loading.tsx  "Arrumando a mesa…" (no grupo para não envolver as outras páginas)
  [locale]/jogo/[id]/layout.tsx  confere se o jogo existe antes do carregamento (id desconhecido → 404)
  [locale]/jogo/[id]/page.tsx  página do jogo, renderizada a cada visita
  [locale]/jogo/[id]/loading.tsx  "Abrindo o manual…"
  [locale]/icon, apple-icon, opengraph-image  ícone do site e imagem de compartilhamento (PNG gerado)
  [locale]/tutorial/page.tsx "adicionar um jogo"; lê o prompt de docs/PROMPT-CLEAN-MD(.en).md
  [locale]/not-found.tsx     404 no idioma do site
  [locale]/conta/page.tsx    "Sua conta": dados guardados, sair, excluir (Fase C)
  api/auth/[...all]/route.ts Better Auth (503 com o login desligado)
  api/favoritos/             favoritos de quem entrou
  api/free/route.ts          GET: saldo do teste grátis (só leitura; lógica em lib/server/free-balance.ts)
  convite/[code]/route.ts    link do convite (G4): troca o código pelo cookie rb_invite e vai ao catálogo
  api/chat/route.ts          adaptador Next: lê o JSON, valida uma vez (parseChatRequest) e chama answerChat
i18n/                        next-intl: idiomas (routing.ts), mensagens por pedido, Link com idioma
messages/pt-BR.json, en.json textos da tela (mesmas chaves nos dois)
middleware.ts                / → /pt-BR ou /en (navegador ou cookie NEXT_LOCALE), hreflang, CSP com nonce
                             (lib/server/security-headers.ts; demais cabeçalhos em next.config.ts)
components/                  UI (marca EasyBoardGame); cada componente tem *.stories.tsx
  ui/ brand/ catalog/ feedback/ account/ privacy/
  brand/account-button.tsx   "Entrar" / menu da conta no cabeçalho (fala com /api/auth por fetch)
  catalog/favorites-catalog.tsx  estrelas e seção "Seus favoritos"
  chat/chat-screen.tsx       liga o useChat ao ChatView (envia gameId no body)
  chat/chat-view.tsx         tela do chat (apresentação pura, testada pelas stories)
  chat/markdown.tsx          Markdown das respostas + selos de citação
lib/
  core/                      DOMÍNIO PURO (sem React, Next ou SDK de LLM)
    types.ts                 GameMeta, ContextChunk, Message, Config, AnswerMode...
    schemas.ts               Zod: GameId, GameMeta, Config, ChatRequest
    ports.ts                 ManualStore (porta de leitura dos manuais) + nomes de arquivo
    errors.ts                GameNotFoundError, ManualInvalidError
    retriever.ts             interface Retriever
    retrievers/full-text.ts  devolve o clean.md inteiro (ignora a pergunta)
    retrievers/vector.ts     RAG: glossário + trechos mais próximos da pergunta
    catalog.ts               listGames / getGame a partir de meta.json
    context.ts               formatManualBlock (chunks → <manual>) e lastUserQuestion
    prompt.ts                SYSTEM_PROMPT, NOT_FOUND_ANSWER, PROMPT_VERSION
  infra/fs-manual-store.ts   ManualStore sobre node:fs
  llm/provider.ts            ÚNICO ponto que conhece o SDK do provedor (modelo + cache)
  llm/embedding-provider.ts  exceção: modelo de embeddings (sem server-only, os scripts usam)
  llm/errors.ts              erros do provedor (429, 529…) → mensagens amigáveis
  server/chat-handler.ts     orquestra: Zod → Retriever → system + manual (cacheado) → streamText
  server/chat-request.ts     chave, validação, modelo e histórico do corpo (parseChatRequest)
  server/chat-messages.ts    monta as mensagens do modelo (ordem e breakpoint do cache)
  server/chat-metrics.ts     métricas da resposta (Fase M) e trace (Fase O)
  server/log.ts              redact/loggableError: nada de chave no log
  server/container.ts        composition root: escolhe Retriever/Store/modelo pela Config
  server/auth.ts             ÚNICO ponto que importa o Better Auth
  server/initial-session.ts  sessão e favoritos lidos no servidor para o catálogo
  ui/account-client.ts       sessão, entrar, sair e excluir pelo navegador
  ui/favorites-client.ts     favoritos pelo navegador
  llm/fake-model.ts          modelo falso do E2E (E2E_FAKE_LLM=1)
  env.ts                     Zod das env vars (falha cedo sem API key)
  config.ts                  env → Config do domínio
manuais/exemplo/             jogo fictício para dev, evals e E2E (fora das listas do site publicado)
e2e/
  fixtures.ts                `test` que falha com erro no console; textos dos dois idiomas
  smoke.spec.ts              home → jogo → pergunta → resposta com citação (npm run test:e2e)
  errors.spec.ts             erros amigáveis: sem chave, pergunta longa, limite (429)
  key-panel.spec.ts          chave de cada provedor: salvar, valer, esquecer
  locale.spec.ts             troca de idioma no meio do fluxo
  login-on.spec.ts           login ligado, sem entrar: chat e catálogo como antes
playwright.config.ts         build + start nas portas 3107, 3108 e 3109, variáveis do E2E (modelo falso)
tests/
  helpers/memory-manual-store.ts   fake de ManualStore em memória
  helpers/render-story.tsx         renderiza uma story com os decorators do Storybook
  lib/**.test.ts                   espelha lib/ (projeto "unit", Node)
  ui/**.test.ts                    contraste do tema, citações, mensagens de erro, auto-scroll
  evals/**.test.ts                 grade, askBot (contra o handler real), relatório
  components/**.test.tsx           testes das stories (projeto "components", jsdom)
evals/
  types.ts                   EvalCase, EvalResult
  gabarito.ts                carrega os casos: perguntas padrão + manuais/<id>/gabarito.json
  standard-cases.ts          perguntas padrão (jogadores, vitória, ícones, armadilhas)
  approval.ts                critério de aprovação de um jogo
  grade.ts                   corrige uma resposta (frase de not_found, termos, citação)
  sections.ts                seções do manual: a seção certa vale quando a fonte vem sem página
  ask-bot.ts                 POST /api/chat e leitura do stream SSE
  spelled-numbers.ts         número por extenso vale como algarismo ("dois" = 2)
  report.ts                  concorrência, resumo, tabela e JSON do relatório
  runner.ts                  liga tudo: `npm run eval`
  regrade.ts                 recorrige uma rodada salva: `npm run eval:regrade`
  results/                   relatórios JSON de cada rodada
scripts/
  validar.ts                 npm run validar
  revisar.ts                 npm run revisar
  deploy-files.ts            o que o .vercelignore deixa subir e o que nunca pode subir
  conferir-deploy.ts         npm run conferir-deploy
.vercelignore                lista do que sobe no deploy (ver Deploy)
vercel.json                  deploy só pela CLI
```

## Como o manual entra no prompt (e por que é cacheado)

Em `lib/server/chat-handler.ts` (chamado pela rota `app/api/chat/route.ts`):

```ts
const messages: ModelMessage[] = [
  { role: "system", content: buildSystemPrompt() },          // estático
  cacheableSystemMessage(manualBlock, deps.llm.provider),    // manual + cache_control
  ...convertToModelMessages(uiMessages),                     // histórico (muda a cada turno)
];
```

Na Anthropic, `cacheableSystemMessage` adiciona
`providerOptions.anthropic.cacheControl = { type: "ephemeral" }`, que vira um
breakpoint `cache_control` no bloco de system. O provedor cacheia **todo o prefixo
até ali** (system prompt + manual). A primeira pergunta sobre um jogo paga a escrita no
cache; as seguintes, dentro do TTL (~5 min, renovado a cada acerto), pagam ~10% do
preço de input pelo manual e respondem mais rápido.

Para o cache funcionar, o prefixo tem de ser **idêntico byte a byte**: nada de data,
id de request ou score dentro de `SYSTEM_PROMPT` ou de `formatManualBlock`.

Para conferir, cada resposta loga no terminal do `npm run dev`:

```
[api/chat] uso { gameId: 'exemplo', model: 'claude-haiku-5-5', inputTokens: 25,
  outputTokens: 180, cacheReadTokens: 0, cacheWriteTokens: 1900 }
```

Na 1ª pergunta de um jogo, `cacheWriteTokens > 0`; nas seguintes (dentro do TTL),
`cacheReadTokens > 0`. Se `cacheReadTokens` ficar 0 entre perguntas do mesmo jogo, algo no
prefixo está variando. O log nunca inclui o conteúdo da conversa.

## Métricas de produto (PostHog)

Com `NEXT_PUBLIC_POSTHOG_KEY` definida, o site manda eventos para o PostHog (região EU); sem ela,
nada é enviado. Os eventos ficam em `lib/analytics/events.ts`, cada um com um schema Zod estrito:
`question_asked`, `answer_received` (latência, tokens de saída, custo e cache, medidos no
servidor), `answer_not_found_shown`, `answer_feedback` (👍/👎), `model_switched`, `byok_key_added`
(só o provedor) e `chat_error` (só o tipo). Na Fase X, os eventos de resposta (`answer_received`,
`answer_not_found_shown` e `answer_feedback`) ganharam `variant` (`control` ou `short_first`), a variante do experimento 001. Não existe campo onde caiba a pergunta, a resposta ou a
chave; evento fora do schema é descartado.

Modo mais privado: sem cookies nem armazenamento no navegador (cookieless), sem perfis, sem
autocapture e sem gravação de sessão. No projeto do PostHog, ligue o "cookieless mode" e o
"Discard client IP data". O custo de cada resposta sai de `lib/core/pricing.ts`.

**Feature flags (Fase X).** O servidor lê as flags do PostHog numa chamada só por visitante. A
`retrieval_mode` escolhe entre o manual inteiro e o RAG; a `answer_style` escolhe o estilo de
resposta do experimento 001 (`docs/experiments/001-resposta-curta-primeiro.md`). O visitante é a
conversa: o navegador cria um id aleatório só em memória (sem cookie) e o PostHog recebe um HMAC
dele, nunca o id nem o IP. O segredo desse HMAC é a `EMBEDDINGS_API_KEY` (sem ela, um aleatório por
instância): trocar essa chave muda o id de todo visitante e mistura as variantes de um experimento
em andamento. Cada visitante fica no máximo 5 minutos no cache das flags, que guarda até 5 000
visitantes por instância (os mais antigos saem). Se o PostHog falhar, vale o padrão (`full_context` e `control`).
`RETRIEVAL_MODE` e `ANSWER_STYLE` fixam cada um, para os evals. O relatório do eval grava o modelo e a
variante que o **servidor** informou em cada resposta (`misto` se as respostas discordarem); não
precisa repetir as variáveis no terminal do eval.

**Traces do LLM (Fase O).** Com o PostHog ligado, o servidor manda um `$ai_generation` por resposta
(AI observability): modelo, tokens, cache, custo, latência, modo, variante, ids dos trechos e, em
caso de erro, só o tipo e o status. Nunca a pergunta, a resposta, o manual ou a chave. Os alertas
sugeridos estão em `docs/observabilidade.md`.

## RAG: ingerir um jogo (Fases R e Py)

O modo padrão manda o manual inteiro (`RETRIEVER=full-text`). Com `RETRIEVER=vector`, cada pergunta
busca só os trechos mais próximos num Postgres com pgvector (Neon). A busca junta sentido
(embeddings) e palavra exata (full-text). O glossário de símbolos vai sempre junto. Como o servidor
paga os embeddings, cada IP tem até 60 perguntas por hora nesse modo (contadas no Postgres).

Só usa RAG o jogo com `clean.md` acima de 45 mil letras (`RAG_MIN_MANUAL_CHARS`; umas 15 páginas cheias) **e**
aprovado nos evals nesse modo (`RAG_APPROVED_GAMES`, em `lib/core/rag-games.ts`; hoje, só o 6: Siege). Os
outros, e a aula do zero, usam o manual inteiro. Para esses jogos, a flag `retrieval_mode` do PostHog liga ou
desliga o modo de cada visitante (`full_context` ou `rag`; sem PostHog ou sem a flag, fica `full_context`).
Vale também no teste grátis. Se a busca falhar, o manual inteiro responde. `RETRIEVAL_MODE=rag` ou
`full_context` fixa o modo e ignora a regra e a flag: é só para os evals e testes locais, nunca na Vercel.

**Manual grande novo:** ingerir (abaixo), passar em 2 rodadas seguidas do eval com `RETRIEVAL_MODE=rag` e só
então entrar em `RAG_APPROVED_GAMES`. Até lá, ele responde com o manual inteiro.

**Conversas.** Só a primeira pergunta usa `rag`; da segunda em diante vai o manual inteiro. Nos evals, quando a regra de uma
resposta anterior não vinha na busca, o bot dizia que ela não estava no manual. Para medir conversas, um caso do
`gabarito.json` pode trazer `before`, com as perguntas e respostas anteriores já escritas: `"before": [{ "question": "O que faz a granada flash?", "answer": "…" }]`.

1. No `.env.local`: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` e `EMBEDDINGS_API_KEY` (ver `.env.example`).
2. Criar as tabelas (uma vez, e de novo quando surgir migração nova em `db/migrations/`):
   `npm run db:migrate`.
3. Ingerir um jogo com o [uv](https://docs.astral.sh/uv/) (pasta `ingestion/`, em Python):

   ```bash
   cd ingestion
   uv run ingest --game exemplo --dry-run   # só mostra os trechos: sem banco e sem gasto
   uv run ingest --game exemplo             # embeddings (text-embedding-3-small) + grava no banco
   ```

   Manual sem mudança não é reprocessado (`--force` refaz). Se o Windows bloquear o `ingest.exe`,
   use `uv run python -m ingestion.cli --game exemplo`.

As regras de divisão em trechos (seção, página, glossário fixo) são um contrato entre o Python e o
TypeScript, em `contracts/chunks/`; o `pytest` e o Vitest conferem o mesmo arquivo. Testes da
ingestão: `cd ingestion && uv run pytest` (precisa do `npm ci` na raiz: o Postgres de teste é o
PGlite, em memória).

**Comparar os modos.** Rode `npm run eval` duas vezes, com o servidor em `RETRIEVAL_MODE=full_context`
e depois em `rag`. Em seguida, `cd ingestion && uv run relatorio` lê os `evals/results/*.json` e
escreve em `evals/results/relatorio/` (fora do Git):
- `relatorio.md`, com uma linha por rodada: acerto, tokens de entrada, custo, custo por pergunta e
  latência p50/p95, além da comparação do `rag` contra o `full_context` por jogo;
- três gráficos SVG.

Se o Windows bloquear o `.exe`, use `uv run python -m ingestion.report`. Os números da Fase R e a
decisão estão em `docs/decisions/rag-vs-full-context.md`: `rag` só nos manuais grandes aprovados, `full_context` no resto.

## Login com Google e GitHub (Fase C)

O login é opcional e fica **desligado** enquanto as variáveis estiverem em branco: o site funciona
como sempre, e `/api/auth/*` responde 503 (`code: "auth_disabled"`). Para ligar, preencha no
`.env.local` (e na Vercel) `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL` (o
endereço do site, ex.: `http://localhost:3000`), `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET`
e a `DATABASE_URL`, e rode `npm run db:migrate`. Faltando uma, o servidor não sobe e diz qual.

**Apps OAuth (uma vez por endereço).** O endereço de retorno é `<BETTER_AUTH_URL>/api/auth/callback/<provedor>`:
- Google: no Google Cloud Console, um "ID do cliente OAuth" do tipo "Aplicativo da Web", com os
  dois retornos `http://localhost:3000/api/auth/callback/google` e
  `https://<seu-site>/api/auth/callback/google`.
- GitHub: um app com os dois retornos (`http://localhost:3000/api/auth/callback/github` e
  `https://<seu-site>/api/auth/callback/github`) ou dois apps, um local e um do site. Com dois, o
  `.env.local` fica com o app local e a Vercel com o do site. O retorno não leva idioma (`/pt-BR`).

Com o login ligado, o cabeçalho mostra "Entrar" (logado: a inicial do nome e o menu com "Sua conta"
e "Sair") e cada jogo do catálogo ganha uma estrela; quem não entrou e clica na estrela vê o
"Entrar". Os favoritos aparecem no topo do catálogo. No catálogo, o servidor lê a sessão e os
favoritos antes de mandar a página, que já chega com o cabeçalho, as estrelas e "Seus favoritos"
(se a leitura falhar, o navegador carrega como antes). Com o login desligado, nada disso aparece e
as páginas não fazem nenhum pedido a `/api/auth` nem a `/api/favoritos`.

- [Better Auth](https://www.better-auth.com), só em `lib/server/auth.ts`; tabelas em
  `db/migrations/0004_auth.sql` (SQL puro, como o resto).
- Cookie da sessão `HttpOnly`, `SameSite=Lax` e, em https, `Secure`. Pedidos de outro site e retornos
  para fora do site são recusados.
- A sessão não guarda IP nem navegador, os tokens do Google/GitHub ficam cifrados, a telemetria do
  Better Auth está desligada e o log não leva e-mail nem token.
- A página **Sua conta** (`/conta`, fora dos buscadores) mostra o que guardamos e tem "Sair" e
  "Excluir minha conta". Excluir usa o `POST /api/auth/delete-user` do Better Auth e apaga, em
  cascata, sessões, contas ligadas e favoritos. Como não há senha, só vale com login de menos de
  1 dia (`freshAge`); senão a página pede para entrar de novo. O texto para quem usa está em
  `/privacidade`, seção "Conta e favoritos".
- Favoritos (com login): `GET /api/favoritos`, `PUT` e `DELETE /api/favoritos/<gameId>`. Erros no
  formato `{ code, error }`: `auth_disabled` (503), `not_signed_in` (401), `forbidden_origin` (403,
  mudança que não veio do site), `invalid_request` (400), `game_not_found` (404),
  `too_many_favorites` (409, teto de 100) e `internal_error` (500). Nunca em cache.

## Erros da API (`POST /api/chat`)

Todo erro devolvido **antes** do stream tem o formato `{ "code": "...", "error": "..." }`:
`code` é estável (o app Android decide pelo `code`, nunca pelo texto) e `error` é uma mensagem
pronta para mostrar, no idioma do campo `locale` do pedido (`pt-BR` ou `en`; outro valor ou
ausente → `pt-BR`). O corpo nunca traz detalhes internos (nem problemas do schema, nem mensagens
de exceção). O texto fica em `lib/llm/friendly-errors.ts`.

| HTTP | `code` | Quando |
|---|---|---|
| 400 | `invalid_request` | corpo fora do formato (sem `gameId`, `gameId` inválido, `messages` vazio ou malformado) |
| 400 | `invalid_model` | `model` não é um modelo Claude, Gemini ou GPT |
| 400 | `model_needs_own_key` | outro modelo pedido usando a chave do servidor (só com chave própria) |
| 400 | `question_too_long` | uma mensagem do usuário passou do limite de caracteres |
| 401 | `missing_key` | sem chave no cabeçalho `x-llm-key` e sem chave do servidor |
| 401 | `invalid_key` | chave com formato inválido |
| 404 | `game_not_found` | `gameId` não existe no catálogo |
| 429 | `too_many_questions` | limite por IP do modo RAG (cabeçalho `Retry-After`) |
| 429 | `free_person_limit`, `free_ip_limit`, `free_group_limit`, `free_site_day_limit`, `free_site_month_limit` | teste grátis: limite da pessoa, do IP, do grupo, do dia ou do mês do site. Traz `resetsAt` (ISO) e `Retry-After` |
| 429 | `free_ip_unknown` | teste grátis: não deu para ler o IP, então não conta nem atende |
| 422 | `free_input_too_large` | teste grátis: o manual do jogo passa de 100 mil tokens |
| 503 | `free_unavailable` | teste grátis: o banco falhou ou demorou mais de 5 s, então não atende |
| 500 | `manual_unavailable` | o manual do jogo existe mas está inválido |
| 500 | `internal_error` | qualquer outra falha do servidor |

Erros do provedor de IA (sobrecarga, saldo, chave rejeitada…) chegam **dentro** do stream (HTTP 200),
como `errorText` já traduzido. `GET /api/jogos` usa o mesmo formato no 500 (`internal_error`);
o idioma vem de `?locale=en`.

## Decisões de arquitetura

### (a) Trocar de provedor de LLM sem reescrever o app

- **Um único adaptador:** `lib/llm/provider.ts` é o único arquivo que importa um SDK
  de provedor (hoje Anthropic, Google e OpenAI). Ele expõe três coisas:
  `getLanguageModel(llm, apiKey, model)`, que escolhe o provedor pelo nome do modelo,
  `cacheableSystemMessage(text, provider)` e `generationProviderOptions(llm)`.
  Única exceção: `lib/llm/embedding-provider.ts` (o modelo de embeddings da OpenAI), sem
  `server-only`, porque o `npm run buscar` roda fora do Next e usa o mesmo modelo do servidor.
- **AI SDK como contrato comum:** a rota usa `streamText` e `ModelMessage`, que já são
  agnósticos de provedor. A UI usa `useChat`, que nem sabe qual modelo está do outro lado.
- **Cache como detalhe do provedor:** a rota só diz "esta mensagem é cacheável"; quem
  traduz isso para `cache_control` (Anthropic) ou para nada (Google e OpenAI, cache
  automático por prefixo) é o adaptador.
- **Config validada:** `LLM_PROVIDER` e `LLM_MODEL` vêm do ambiente via Zod
  (`lib/env.ts` → `lib/config.ts`). Trocar de provedor é instalar o pacote
  `@ai-sdk/<provedor>`, adicionar um `case` no adaptador e mudar duas env vars.
- **Prompt neutro:** o system prompt não usa sintaxe específica de um modelo, e os
  evals chamam a rota HTTP. Dá para comparar provedores com o mesmo gabarito.

### (b) Dois modos de contexto sem reescrever o app

- **`Retriever` é a costura:** o servidor só chama `retriever.getContext(question, gameId)` e recebe
  `ContextChunk[]`. No manual inteiro vem 1 trecho; no RAG vêm o glossário e os 8 trechos mais próximos,
  com a seção em `ContextChunk.source`. As citações funcionam igual nos dois.
- **Composition root:** só `lib/server/container.ts` escolhe as implementações. O `VectorRetriever` recebe as
  portas `Embedder` e `ChunkIndex` pelo construtor.
- **Cache no RAG:** como os trechos mudam a cada pergunta, o ponto de cache vai para o system prompt, e eles
  entram depois dele.
- **Domínio puro e testável:** `lib/core/` não depende de Node, Next nem SDK. O acesso a disco entra pela porta
  `ManualStore`, e os testes usam um fake em memória.

## Deploy (Vercel, pela CLI)

O deploy sai do seu computador, não do GitHub: o `vercel.json` desliga o deploy automático a cada
push (`git.deploymentEnabled: false`), e o `.vercelignore` é uma lista do que **pode** subir
(começa com `/*` e libera pasta por pasta). Assim os manuais que só existem na sua máquina chegam
à Vercel sem passar pelo repositório público. Jogo novo só sobe se ganhar uma linha
`!/manuais/<id>` no `.vercelignore`.

1. **Uma vez só:** instale a CLI (`npm i -g vercel`), entre com `vercel login` e ligue a pasta a
   um projeto com `vercel link`. Não crie chave de provedor nem `ALLOW_SERVER_KEY`: cada pessoa
   usa a própria chave. Login (opcional): crie na Vercel as variáveis de *Login com Google e
   GitHub* (com o app GitHub do site e `BETTER_AUTH_URL` = o endereço publicado) e rode
   `npm run db:migrate` contra o banco de produção.
2. **Antes de cada deploy:**
   ```bash
   npm test && npm run typecheck
   npm run conferir-deploy   # lista o que sobe e falha se houver .env, chave ou evals/results
   ```
3. **Publicar:** `vercel --prod`.
4. **Smoke test** no endereço publicado: `/` leva a `/pt-BR` (ou `/en`); o catálogo mostra os
   jogos; a página de um jogo mostra o crédito da editora embaixo do campo; sem chave (e sem o grátis
   ligado), a tela pede a chave; com o grátis ligado, o chat abre com as fichas; com a sua chave, uma pergunta volta com `(Fonte: …)`. Com o login ligado: "Entrar com
   Google" e "com GitHub" voltam logado, a estrela guarda o favorito depois de recarregar e
   "Sua conta" mostra seus dados.
5. **Rate limit (uma vez só):** crie a regra do firewall descrita em *Limites* e confira: com a
   sua chave, mande perguntas seguidas; a 21ª dentro de 60 s precisa receber 429.

**Plano de retirada.** Se uma editora pedir para tirar o manual:
1. apague a linha `!/manuais/<id>` do `.vercelignore` e rode `npm run conferir-deploy` (o jogo
   some da lista) e `vercel --prod`;
2. os deploys antigos continuam no ar com o manual nos próprios endereços: liste com `vercel ls`
   e remova cada um com `vercel remove <endereço-do-deploy>`;
3. responda ao aviso dizendo o que foi removido e quando.

## Contribuir

Veja o [CONTRIBUTING.md](CONTRIBUTING.md). Os comentários do código são escritos em **inglês**;
o site está em português e inglês (`/pt-BR/…` e `/en/…`): todo texto da tela fica em
`messages/pt-BR.json` e `messages/en.json`, nunca solto no componente.

## Licença

Código: [MIT](LICENSE). Os manuais em `manuais/` seguem a licença de cada um, indicada no `meta.json`.
