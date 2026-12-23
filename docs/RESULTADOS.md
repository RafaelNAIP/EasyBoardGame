# Resultados por fase

Um parágrafo por fase concluída: o que mudou, os números reais e o que ficou parcial.
É a fonte para currículo e portfólio: **nada aqui além do que existe e foi medido.**

## Fase M · Métricas de produto (2026-12-07)

**O que mudou.** O site passou a medir o próprio uso com o PostHog (região EU). Sete eventos com
schemas Zod estritos (`lib/analytics/events.ts`): pergunta feita, resposta recebida, "não
encontrei", 👍/👎, troca de modelo, chave adicionada (só o provedor) e tipo de erro. A latência, os
tokens, o custo e o uso do cache de cada resposta são medidos no servidor e chegam ao navegador no
fim do stream. O custo sai de uma tabela de preços única que segue a contagem de tokens de cada
provedor (Anthropic, Google, OpenAI). Cada resposta ganhou 👍/👎, e o site ganhou uma página de
privacidade em português e inglês.

**Privacidade.** Modo cookieless (sem cookie nem armazenamento no navegador, conferido), sem IP,
sem autocapture, sem gravação de sessão. Não existe campo de evento onde caiba a pergunta, a
resposta ou a chave; testes passam chaves falsas em cada campo e conferem que nada é enviado.

**Números.** 1010 testes (+80 na fase), 11 de 12 mutações pegas (a que sobrou era código
repetido, removido). Conferência real: 4 eventos chegaram ao PostHog com o ID anônimo do modo
cookieless; a primeira pergunta do jogo de exemplo no Haiku 5.5 custou ~US$ 0,00037 (escrita de
2.211 tokens no cache). Dashboard no PostHog com funil de ativação (abriu um jogo → 1ª pergunta →
2ª pergunta), perguntas por jogo, taxa de 👍, custo médio e latência p50/p95.

**Parcial.** O site tem menos de 10 visitas: ainda não há número de uso, taxa de 👍 ou conversão
que signifique alguma coisa. O gráfico de "não encontrei" espera o primeiro evento desse tipo. Os
eventos só valem no site publicado depois do deploy com `NEXT_PUBLIC_POSTHOG_KEY` na Vercel.

**Para o currículo (en).** Instrumented product analytics (PostHog, cookieless) with a typed,
strict event schema that makes leaking prompts or API keys impossible by construction; server-side
cost, latency and cache metrics per answer; activation funnel and quality dashboard (feedback rate,
cost, p50/p95 latency).

## Fase R · RAG contra o manual inteiro (2026-12-08)

**O que mudou.** O bot ganhou um segundo modo de contexto, ao lado do manual inteiro com prompt
cache (`full_context`). O modo `rag` funciona assim:
- os manuais viram trechos com embedding (OpenAI `text-embedding-3-small`) no Neon com pgvector;
- a busca é híbrida, por sentido (cosseno) e por palavra exata (full-text do Postgres), e as duas
  listas se juntam por Reciprocal Rank Fusion;
- o modelo recebe o glossário de símbolos, que vai sempre, e os 8 trechos mais próximos.

O resto da fase:
- **Escolha do modo:** uma feature flag do PostHog escolhe o modo por visitante, com id anônimo
  (HMAC do IP) e queda para `full_context` em qualquer falha. Pedido de aula do zero vai sempre
  com o manual inteiro.
- **Limite:** o embedding é pago pelo servidor, por isso há um limite de 60 perguntas por hora por
  IP, contado no Postgres com HMAC do IP.
- **Evals:** passaram a medir latência p50/p95, tokens de entrada e custo, nos dois modos.
- **Gabarito:** passou a reprovar respostas que falam da busca para a pessoa ("o trecho que
  tenho…").
- **Migrações:** em SQL puro, lidas igual pelo TypeScript e pela ingestão em Python (Fase Py).

**Números (6: Siege, 44 casos, Haiku 5.5 effort low).** O `full_context` passou 44/44:
- 48,8 mil tokens de entrada por pergunta;
- US$ 0,046 pelas 44 perguntas;
- p50 de 2,9 s.

O `rag` usa cerca de 7 mil tokens (−86%) e custa US$ 0,036 com o cache quente. Com o cache frio,
que é o caso comum com pouco tráfego, sai cerca de 9 vezes mais barato só na entrada. Os
problemas que o eval mostrou no `rag`:
- **Armadilha:** a pergunta da Valkyrie não abriu com a frase-padrão. Foi corrigido com uma
  versão nova do prompt, a `2026-12-08.1`.
- **Aula do zero incompleta:** levou à regra de mandar o manual inteiro nesse caso.
- **Respostas que dizem "o trecho que tenho":** 4 a 5 de 44 por rodada.

Um reforço no prompt contra esse último problema piorou o `full_context` (41/44) e foi desfeito:
o eval pegou a regressão antes de ela chegar ao site.

Na rodada final, já com a aula do zero no manual inteiro, o `rag` fez 38/44. As 6 falhas foram
todas por dizer "os trechos que tenho", sem nenhuma regra inventada.

**Decisão.** O `full_context` continua o padrão. O motivo e o próximo passo estão em
`docs/decisions/rag-vs-full-context.md`.

**Parcial.** O modo `rag` ainda não foi ligado para ninguém no site: a flag `retrieval_mode` não
existe no PostHog, e `RETRIEVER=vector` não está em produção. Cada modo rodou poucas vezes (n de 1
a 3), então diferença de um caso pode ser sorte. O `clean.md` do Siege ainda tem um trecho com
títulos em nível errado.

**Para o currículo (en).** Built and evaluated a hybrid RAG pipeline (pgvector + Postgres
full-text, Reciprocal Rank Fusion) against full-context prompting with prompt caching. Decided by
eval numbers (accuracy, hallucination traps, citation correctness, p50/p95 latency, input tokens,
cached and uncached cost) instead of assumptions. Cut input tokens by 86% while keeping the
full-context mode as the default until the RAG mode passes every trap. Server-side feature flag
with a privacy-preserving visitor id, and a per-IP rate limit for the server-paid embeddings.

## Fase Py · Ingestão em Python (2026-12-08)

**O que mudou.** A ingestão do RAG é um projeto Python à parte (`ingestion/`, com `uv` e
`pytest`).
- `uv run ingest --game <id>` faz o caminho todo: `clean.md` → trechos por seção e página →
  embeddings → Neon.
- Manual sem mudança não gasta embedding de novo, e a troca de versão acontece numa transação só.
- As regras de divisão são um contrato entre as linguagens (`contracts/chunks/`), que o `pytest` e o
  Vitest conferem no mesmo arquivo.
- Os testes do banco rodam num Postgres de verdade, o PGlite com pgvector atrás de um socket local,
  sem Docker.
- `uv run relatorio` lê os resultados dos evals e gera a tabela por rodada, a comparação `rag` ×
  `full_context` por jogo e 3 gráficos SVG, só com a biblioteca padrão.

**Números.**
- 43 testes em Python, também na CI.
- Mutações: 10 de 11 pegas na ingestão (a que sobrou era código morto, removido) e 3 de 3 no
  relatório.
- Ingeridos no Neon: `exemplo` (5 trechos) e 6: Siege (183).
- Pelo relatório, com 8 rodadas reais do Siege, o `rag` usa 85% menos tokens de entrada e custa 19%
  menos por pergunta, na média de 4 rodadas de cada modo.

Os níveis de título do `clean.md` do Siege foram corrigidos em 2026-12-11 e o manual foi reingerido.
No eval seguinte (Haiku 5.5, 58 casos), o `full_context` acertou 56 e o `rag` 55, os dois jogos
aprovados, com a seção certa nas citações do `rag`.

**Para o currículo (en).** Wrote the RAG ingestion pipeline in Python (uv, pytest): section- and
page-aware chunking, idempotent re-ingestion with atomic swaps, and a cross-language chunking
contract checked by both pytest and Vitest. Database tests run against real Postgres + pgvector
(PGlite over a socket) without Docker. Also wrote a stdlib-only eval report generator (Markdown
tables and SVG charts) that compares retrieval modes.

## Fase O · Observabilidade do LLM (2026-12-08)

**O que mudou.** Cada resposta do bot vira um trace no PostHog (`$ai_generation`), enviado pelo
servidor: modelo, tokens, cache, custo, latência, modo de busca, variante do experimento e ids dos
trechos. Um erro do provedor também vira trace, só com o tipo e o status HTTP.
- Sem SDK: um POST para o endpoint de captura, com 1 s de limite. Se o PostHog falhar, o trace se
  perde e a resposta segue.
- O id do trace é o mesmo id anônimo das feature flags, então custo e latência se quebram por
  variante.
- Langfuse e Sentry ficaram de fora: seriam mais contas para números que o PostHog já mostra.

**Números.** 13 testes novos (1.203 no total). Mutações: 7 de 7 pegas. Os testes conferem que a
chave do usuário, ecoada na mensagem de erro do provedor, não chega ao trace.

**Parcial.** Ainda sem traces de produção: falta a chave do PostHog na Vercel. Os 3 alertas (erros,
custo médio, p95) estão definidos em `docs/observabilidade.md` e precisam ser criados no PostHog.

**Para o currículo (en).** Added server-side LLM tracing to PostHog AI observability: one
`$ai_generation` per answer with tokens, cache hits, cost, latency, retrieval mode, A/B variant and
retrieved chunk ids, keyed by the same anonymous id as the feature flags. Prompts, answers and API
keys never leave the server, enforced by tests; telemetry failures never affect the answer.

## Fase E · Respostas mais versáteis (medida em 2026-12-21 e 2026-12-22)

**O que mudou.** O prompt passou a interpretar sinônimos e perguntas em outros idiomas e a permitir
conclusões que juntam regras com fontes do próprio manual. Cada jogo pode ter uma lista opcional de
outros nomes, validada contra o manual e incluída no bloco estático de contexto. O chat ganha um
convite para reformular a pergunta após uma recusa, sem gastar outra pergunta do teste grátis.

**Números (Haiku 5.5, effort low).** Os mesmos 53 casos do E1, em três rodadas cada:

| Tipo | E1 (base) | E2 (prompt) | E3 (lista) |
|---|---:|---:|---:|
| Outros nomes | 29/42 | 36/42 | 40/42 |
| Conclusão | 36/36 | 36/36 | 35/36 |
| Vagas | 24/24 | 24/24 | 24/24 |
| Armadilhas | 54/57 | 57/57 | 56/57 |
| **Total** | **143/159** | **153/159** | **155/159** |

No gabarito completo, o prompt `2026-12-22.1` com as listas obteve **601/612** (204 casos × 3 rodadas,
US$ 0,28), sem páginas inventadas. O defeito conhecido é que o bot citou a lista interna de outros
nomes em 5 das 612 respostas, como se ela fizesse parte do manual. O corretor não detectava isso. Em 2026-12-23 ele passou a
detectar, e as mesmas respostas, recorrigidas, ficaram em **597/612** (PR 4: 591/612).

Duas tentativas de corrigir isso mudando só o texto de apoio foram medidas em 2026-12-23 (US$ 0,55): 597 e 598 de 612, mas
com 7 e 5 armadilhas erradas, contra 4. **Nenhuma entrou**, porque a regra escrita antes exigia não errar mais armadilhas.

**Decisão.** O PR 4 tentou marcar as conclusões, impedir referências à lista e detectá-las no
corretor. O prompt `2026-12-22.2` obteve 592/612, deixou de abrir com a frase de recusa em quatro
armadilhas e ainda citou a lista em quatro respostas. Sem verba para novos evals, o usuário decidiu
manter o PR 4 aberto e adiado e publicar o prompt `2026-12-22.1`, já medido.

**Publicado em 2026-12-22.** No site, "Como funciona a stamina?" no 6: Siege foi respondida com
Resistência (p. 11). **Parcial:** faltam as taxas de "não encontrei" e de 👎 antes e depois, no PostHog.
Detalhes em
[PLANO-VERSATILIDADE.md](PLANO-VERSATILIDADE.md).

## Fase final · RAG em produção (2026-12-23)

**O que mudou.** O 6: Siege, o único manual grande, passou a responder a primeira pergunta de cada conversa com `rag`, com a
chave da pessoa e no teste grátis. As continuações, a aula do zero e os jogos pequenos usam o manual inteiro. Se a busca falhar
ou passar de 5 segundos, o manual inteiro responde. Uma flag desliga o modo sem publicar o site.

**Números.** Em 83 perguntas soltas, o `rag` acertou 320 de 332 em 4 rodadas (96,4%), com 87 de 88 armadilhas; o manual inteiro,
238 de 249 em 3 rodadas (95,6%), com 64 de 66. No teste do site, uma pergunta de cada: US$ 0,00098 com `rag` e US$ 0,0062 com o
manual inteiro fora do cache. O `rag` demora mais: mediana de 3,4 s contra 1,8 s nos evals.

**O que deu errado.** Em conversas, o bot desmentia respostas certas quando a regra delas não vinha na busca. Buscar também com
a pergunta anterior reduziu isso de 5 para 1 em 11 conversas, mas não resolveu. A saída foi usar o manual inteiro nas
continuações.

**Parcial.** Ainda não há uso real para dizer quanto se economiza. As rodadas de cada modo são de dias seguidos.

**Para o currículo (en).** Shipped a hybrid RAG mode to production behind a server-side flag, scoped by evals to where it
matched full-context accuracy (96.4% vs 95.6% on 83 questions), with automatic full-context fallback.
