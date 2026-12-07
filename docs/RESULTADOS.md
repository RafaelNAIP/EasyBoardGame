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
