# Observabilidade do LLM (Fase O)

**Decidido em 2026-12-08:** os traces vão para o PostHog, que o site já usa (AI observability,
evento `$ai_generation`). Langfuse e OpenTelemetry ficaram de fora: seria mais uma conta e mais um
SDK para os mesmos números. Sentry também ficou de fora por enquanto.

## O que cada resposta manda

Um `$ai_generation` por resposta, enviado pelo servidor (`lib/server/llm-telemetry.ts`), com sucesso
ou com erro do provedor:

| Propriedade | De onde vem |
|---|---|
| `$ai_trace_id` | UUID aleatório por resposta |
| `$ai_model`, `$ai_provider` | modelo usado de fato |
| `$ai_input_tokens`, `$ai_output_tokens`, `$ai_cache_read_input_tokens`, `$ai_cache_creation_input_tokens` | o que o provedor informou (ausente = não informou, nunca zero inventado) |
| `$ai_total_cost_usd` + `$ai_cost_passthrough` | a nossa tabela (`lib/core/pricing.ts`); o PostHog não recalcula |
| `$ai_latency` | segundos, do pedido até o fim do stream |
| `$ai_stop_reason` | `stop`, `length`… |
| `$ai_is_error`, `$ai_error`, `$ai_http_status` | só o tipo do erro amigável (`keyRejected`, `rateLimited`…) e o status |
| `game`, `retrieval_mode`, `answer_style`, `chunk_ids`, `chunk_count` | o que entrou no prompt, só ids |
| `free_tier` | `true` só quando a resposta veio do teste grátis (Fase G). Ausente = chave própria. Nunca quem perguntou |

**Teste grátis (G2).** O mesmo vale para o `AnswerMetrics` que o servidor manda no fim do stream: o
campo `free` (`{ questionsLeft }`) só existe nas respostas do grátis, e é o que o G3 mostra na tela.
Quem usa a própria chave recebe exatamente o que recebia. Para o custo do grátis, filtre os
`$ai_generation` com `free_tier = true`.

**Nunca vão:** a pergunta, a resposta, o texto do manual, a chave, a mensagem do provedor (pode
ecoar a chave) e o IP, a pessoa ou o cookie do teste grátis. Não existe campo para isso, e um teste confere que a chave não aparece no
registro. Não há `$ai_input` nem `$ai_output_choices`.

O `distinct_id` é o mesmo id anônimo das feature flags (HMAC da sessão, ou do IP sem sessão), sem
perfil de pessoa (`$process_person_profile: false`). Assim dá para quebrar custo e latência pela
variante do experimento 001.

Se o PostHog cair ou demorar mais de 1 s, o trace se perde e a resposta segue. Pedido inválido
(400, 401, 404, 429) não chega ao modelo e não vira trace.

**Volume:** um evento por resposta. O plano grátis do PostHog cobre 100 mil eventos por mês, somando
os eventos do navegador.

## Alertas (criar no PostHog)

Criar exige a conta do PostHog, então fica com o dono do projeto. Cada alerta é um insight de
tendência sobre `$ai_generation` com um alerta de limite:

| Alerta | Insight | Dispara quando |
|---|---|---|
| Erros do provedor subindo | contagem de `$ai_generation` com `$ai_is_error = true`, por hora, quebrado por `$ai_provider` | mais de 5 numa hora |
| Custo médio alto | média de `$ai_total_cost_usd`, por dia | acima de US$ 0,02 por resposta |
| Latência alta | p95 de `$ai_latency`, por dia | acima de 20 s |

**De onde vêm os limites:** nos evals do 6: Siege com o Haiku 5.5, a resposta média custou
US$ 0,0007 e o p95 de latência foi 10,4 s. O limite de custo pega uma troca de modelo ou o cache
parando de funcionar. O de latência pega o dobro do p95 de hoje. Com o tráfego de hoje, erro é raro;
5 numa hora já é sinal de chave rejeitada em massa ou de provedor fora.
