# Experimento 001 · Resposta curta primeiro

**Estado:** escrito antes de rodar (2026-12-08). **No ar desde 2026-12-09** (flag `answer_style`
no PostHog, `control` e `short_first` 50/50, 100% das pessoas). O prazo de 6 semanas terminaria em
2027-01-20. **Encerrado em 2026-12-22, inconclusivo.**
**Fase:** X (feature flags e experimento A/B).

Tudo o que está aqui foi decidido **antes** de ver qualquer dado: a hipótese, as variantes, as
métricas, o tamanho da amostra e a regra de decisão. Mudar algum desses pontos depois de ligar o
experimento invalida o resultado. Se for preciso mudar, encerra-se este experimento e abre-se o 002.

## Hipótese

Em perguntas pontuais ("posso fazer X?", "quantas cartas eu compro?"), a pessoa está no meio da
partida e quer só a regra. **Responder em uma frase, com a fonte, e oferecer os detalhes só se ela
pedir aumenta a taxa de 👍, sem piorar o acerto.**

Hipótese nula: a taxa de 👍 é a mesma nas duas variantes.

## Variantes

O sorteio é por **conversa** (id anônimo de sessão, feito na Fase X). A pessoa vê sempre a mesma
variante até recarregar a página ou trocar de jogo. Divisão de 50% para cada lado.

| | `control` (o de hoje) | `short_first` |
|---|---|---|
| Consulta pontual | Resposta direta em uma frase, justificativa curta com a fonte, exceções relevantes. Até dois parágrafos curtos | Resposta direta em uma frase com a fonte. Exceções só se mudarem a resposta, em no máximo uma linha. Termina oferecendo os detalhes numa linha curta |
| Aula do zero | Igual nas duas | Igual nas duas |
| "Não encontrei" | Igual nas duas | Igual nas duas |

- Cada variante é um system prompt fixo, com versão própria em `PROMPT_VERSION`. Cada uma tem o
  próprio cache. O prompt continua um só para todos os idiomas.
- A flag é a `answer_style` no PostHog, multivariada, com as variantes `control` e `short_first`.
  Ela é independente da `retrieval_mode`, que está desligada em produção.
- Se o PostHog falhar ou demorar, a conversa fica em `control`, o mesmo padrão da `retrieval_mode`.

## Métricas

**Primária:** taxa de 👍 por resposta avaliada, ou seja 👍 / (👍 + 👎), na comparação `short_first`
contra `control`.

**Secundárias**, que não decidem nada sozinhas:
- **Taxa de avaliação:** respostas com 👍 ou 👎 sobre o total de respostas. Se uma variante fizer
  as pessoas avaliarem menos, a primária pode enganar.
- **Tokens de saída e custo por resposta:** devem cair no `short_first`.
- **Latência até o fim da resposta.**
- **Segunda pergunta na mesma conversa.** Mostra se as pessoas continuam usando o bot.

**Guardrails.** Qualquer um deles para o experimento:
1. **Antes de ir ao ar,** as duas variantes passam no gabarito completo (A3) do exemplo e do 6:
   Siege, com o Haiku 5.5 effort low. Nenhuma armadilha errada, nenhuma página inventada e pelo
   menos 90% das respostas certas.
2. **No ar, "não encontrei":** a taxa de `answer_not_found_shown` no `short_first` não pode passar
   de 1,5 vez a do `control`. Resposta curta não pode virar recusa.
3. **No ar, erros:** a taxa de `chat_error` não pode subir em nenhuma variante.

## O que falta medir para rodar

Os eventos de hoje não dizem a variante. Antes de ir ao ar:
- o servidor manda a variante (`answerStyle`) junto com as métricas do fim da resposta, como já faz
  com `retrievalMode`;
- o navegador acrescenta `variant` (`control` ou `short_first`) a `answer_received`,
  `answer_feedback` e `answer_not_found_shown`. O schema continua estrito: só esses dois valores.

A análise é um gráfico do PostHog com quebra por `variant`. O produto "Experiments" do PostHog não
entra: ele espera o `distinct_id` do navegador, e aqui quem sorteia é o servidor.

## Tamanho da amostra e o aviso sobre o tráfego

A taxa de 👍 de hoje é desconhecida: o site teve menos de 10 visitas. A conta abaixo supõe 70% hoje.
Para detectar uma alta de 10 pontos (de 70% para 80%) com significância de 5% e poder de 80%, são
precisas cerca de **300 respostas avaliadas por variante**, umas 600 no total.

Com o tráfego de hoje, isso **não vai acontecer em tempo razoável**. Por isso a regra de parada é
fixa e decidida agora:
- **Para** quando uma das variantes chegar a 300 respostas avaliadas **ou** depois de **6 semanas no
  ar**, o que vier primeiro;
- **ou antes**, se um guardrail disparar.
- Ninguém olha a métrica primária para decidir antes disso. Os guardrails podem ser olhados a
  qualquer momento.

## Regra de decisão

- **`short_first` vira o padrão** se a taxa de 👍 for maior com p < 0,05 (teste de duas proporções)
  e nenhum guardrail disparou.
- **`control` continua** se a taxa de 👍 do `short_first` for menor com p < 0,05, ou se um guardrail
  disparou.
- **Inconclusivo**, que é o resultado mais provável com pouco tráfego: o `control` continua, e o
  resultado é registrado como inconclusivo, com os números. Não se troca o padrão por uma diferença
  que pode ser sorte. A economia de tokens do `short_first`, que é certa, entra como argumento para
  um experimento 002 com mais tráfego, não como vitória deste.

## Guardrail 1: evals antes de ir ao ar (2026-12-08)

Haiku 5.5 effort low, manual inteiro, prompt `2026-12-08.1`. Esta seção só registra o guardrail; nada
acima foi mudado.

| | Exemplo (14) | 6: Siege (44) | Armadilhas |
|---|---|---|---|
| `control` | 14/14 | 44/44 | 6/6 e 9/9 |
| `short_first` | 14/14 | 43/44 | 6/6 e 9/9 |

- **A falha do `short_first`:** no ícone de destruição laranja, a fonte citou o glossário sem a
  página. O A3 aceita até 10% de respostas erradas, e as duas variantes **passaram**.
- **Tamanho das respostas do `short_first`** (texto, no Siege): consulta pontual com 497 caracteres
  em média, contra 633 no `control`; "não encontrei" com 254, contra 448; aula do zero com 5.946,
  contra 6.614, quase igual, como planejado.
- **Tokens de saída:** quase não mudaram (527 contra 620 em média). O Haiku conta o raciocínio
  junto, então o texto mais curto não vira tanta economia quanto parece.
- **Exemplo de resposta do `short_first`:** "Não. (Fonte: Ativação de um agente, p. 15)" e, em
  seguida, "Quer as exceções?".
- **Relatórios:** `2026-12-08T17-40-22-825Z` (`short_first`), `2026-12-08T17-42-40-209Z`
  (`control`, exemplo) e `2026-12-08T14-29-57-977Z` (`control`, Siege).

## Teste grátis entrou no ar (2026-12-21)

O teste grátis (Fase G) foi publicado em 2026-12-21, com o experimento rodando. Ele traz mais gente e vale
igual para as duas variantes, então não favorece nenhuma, mas o público muda a partir dessa data.

## Encerramento antes do prazo (decidido em 2026-12-21)

O usuário decidiu encerrar antes das 6 semanas, como **inconclusivo**, porque a Fase E vai mudar o prompt
das duas variantes. A decisão foi tomada **sem olhar a métrica primária**, e pela regra acima o `control`
continua. O experimento segue no ar até a publicação do prompt novo; a data real entra no resultado.

## Resultado

**Inconclusivo. O `control` continua.**

- **Período:** de 2026-12-09 a 2026-12-22, 13 dias dos 42 previstos. O usuário desligou a flag `answer_style`
  logo antes de o prompt da Fase E (`2026-12-22.1`) ir ao ar, e todos passaram para o `control`.
- **Motivo:** o prompt novo muda as duas variantes, e misturar as duas coisas invalidaria a comparação. A
  parada não veio da regra de parada nem de um guardrail.
- **Números:** a métrica primária não foi consultada para decidir. Respostas por variante, taxas e intervalo
  de confiança não foram levantados, então este registro não diz nada sobre qual variante é melhor.
- **Próximo passo:** testar a resposta curta de novo pede um experimento 002, com o prompt atual e mais tráfego.
