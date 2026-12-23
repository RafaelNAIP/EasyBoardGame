# RAG ou manual inteiro? (Fase R, 2026-12-08)

## Pergunta

O bot manda o manual inteiro para o modelo a cada pergunta (`full_context`, com prompt cache).
A Fase R criou a alternativa `rag`: busca híbrida no Postgres (pgvector + full-text, RRF), que
manda só o glossário de símbolos e os 4 trechos mais parecidos com a pergunta. Vale trocar?

## Como foi medido

- Mesmo servidor, mesmo código, mesmo banco (Neon): só `RETRIEVAL_MODE` muda entre as rodadas.
- Haiku 5.5, effort low, prompt `2026-12-04.2`, concorrência 2, perguntas seguidas (cache quente).
- Gabarito de sempre: exemplo (14 casos) e 6: Siege (44 casos, 183 trechos no banco).
- Uma rodada por modo. Com n = 1, diferença de um caso pode ser sorte.
- O `clean.md` do Siege tem um trecho com níveis de título errados (ainda não corrigido).
- Relatórios em `evals/results/` (fora do git): `2026-12-08T12-40-42-385Z` (`full_context`) e
  `2026-12-08T12-42-18-162Z` (`rag`).

## Resultados

### 6: Siege (o que decide)

| | `full_context` | `rag` |
|---|---|---|
| Casos que passaram | 43/44 | 43/44 |
| Armadilhas (precisa 100%) | 9/9 | **8/9** |
| Respostas com fonte e página certas | 34/35 | 35/35 |
| "Aula do zero" | passou | passou |
| Tokens de entrada por pergunta (média) | 48.591 | 6.837 (−86%) |
| Custo das 44 perguntas, cache quente | US$ 0,0472 | US$ 0,0365 (−23%) |
| Latência p50 / p95 | 3,0 s / 11,0 s | 3,5 s / 8,1 s |

- **Erro do `full_context`:** na pergunta sobre cubos de carga, a fonte não citou a página 12.
- **Erro do `rag`:** na pergunta sobre as câmeras da Valkyrie, a resposta não começou com a
  frase-padrão "Não encontrei isso no manual". O bot não inventou regra: disse que não achou nada
  sobre a Valkyrie, mas em seguida explicou as câmeras em geral e escreveu que o perfil dela "não
  está nos trechos que eu tenho". O problema é próprio do RAG. Recebendo só trechos, o modelo não
  pode ter certeza de que a regra falta no manual inteiro, e passa a falar em "trechos", algo que a
  pessoa nunca vê.

### Jogo de exemplo

Os dois modos passaram 14/14. O `rag` foi mais lento (p50 de 2,3 s contra 1,5 s) e mais caro
(US$ 0,0032 contra US$ 0,0025). O manual tem só 4 trechos além do glossário, então o `rag` manda
tudo de qualquer jeito: paga o embedding e perde o cache sem economizar nada. Manual pequeno não
precisa de RAG.

## Custo sem cache: o número que muda com tráfego baixo

O custo acima é com o cache quente: as perguntas vieram em sequência, e quase todo o manual foi
lido do cache (US$ 0,01 por milhão de tokens no Haiku 5.5). O cache dura 5 minutos. Com o tráfego
de hoje (menos de 10 visitas), quase toda pergunta chega com o cache frio e paga a escrita do
manual (US$ 0,125 por milhão). Só a entrada, por pergunta do Siege:

| | Cache quente | Cache frio (escrita) |
|---|---|---|
| `full_context` (~48,6 mil tokens) | ~US$ 0,0005 | ~US$ 0,0061 |
| `rag` (~6,8 mil tokens, sem cache do manual) | ~US$ 0,0007 | ~US$ 0,0007 |

Com o cache frio, o `rag` sai cerca de 9× mais barato na entrada. Com o cache quente, os dois
ficam parecidos: US$ 0,00107 por pergunta no `full_context` e US$ 0,00083 no `rag`, na média da
rodada. A rodada do `full_context` também pagou algumas escritas de cache, e a resposta média
dele foi um pouco mais longa (662 tokens de saída, contra 582 no `rag`).

## Decisão

**O `full_context` continua o padrão.** O `rag` ainda não pode ser ligado para ninguém: falhou numa
armadilha, e o critério de aprovação (A3) exige 100% nelas. Em todo o resto, o `rag` empatou ou
ganhou no Siege: mesma taxa de acerto, citações melhores, 86% menos tokens e p95 menor. Também é o
único caminho para um manual que não caiba no contexto.

Próximos passos (o 1 e o 2 foram feitos no mesmo dia; ver abaixo):

1. Ajustar o prompt para o modo `rag`, sem quebrar o "um system prompt só".
2. Rodar de novo os evals do Siege em `rag`, 2 rodadas.
3. Ligar a flag `retrieval_mode` no PostHog para uma parte do tráfego e comparar 👍/👎 e "não
   encontrei" entre os dois grupos.
4. Manual pequeno (até uns 10 mil tokens) pode ficar sempre em `full_context`.

## Depois do ajuste no prompt (2026-12-08, prompt `2026-12-08.1`)

O prompt único ganhou quatro regras:

- o bloco `<manual>` pode trazer o manual inteiro ou só os trechos mais relevantes, e nos dois casos
  vale como o manual;
- regra que não está no bloco leva à frase-padrão, mesmo quando ele traz só trechos;
- depois da frase-padrão, não se explicam assuntos vizinhos;
- a resposta nunca fala em "trechos", "contexto" ou "bloco".

| 6: Siege (44 casos) | `full_context` | `rag`, 1ª rodada | `rag`, 2ª rodada |
|---|---|---|---|
| Casos que passaram | 44/44 | 44/44 | 44/44 |
| Armadilhas | 9/9 | 9/9 | 9/9 |
| Tokens de entrada (média) | 48.757 | 7.003 | 7.006 |
| Custo das 44 perguntas | US$ 0,0464 | US$ 0,0366 | US$ 0,0364 |
| Latência p50 / p95 | 2,9 s / 6,6 s | 3,4 s / 8,4 s | 3,5 s / 7,9 s |
| Respostas que falam em "trecho" | 0 | 8 | 6 |

Relatórios: `2026-12-08T14-29-57-977Z` (`full_context`), `2026-12-08T14-31-27-291Z` e
`2026-12-08T15-00-09-010Z` (`rag`).

A Valkyrie agora começa com a frase-padrão. O `full_context` não piorou: passou de 43/44 para
44/44.

Ainda há dois problemas no `rag`, e o gabarito não pega nenhum deles:

- **A regra contra falar em "trecho" não pegou de vez** (Haiku com effort low). Exemplo: "o trecho
  que tenho não menciona a Valkyrie".
- **A busca às vezes não traz a parte certa.** Algumas respostas dizem que o manual "não diz" algo
  que talvez esteja lá: na preparação, o posicionamento do Atacante; na aula do zero, a contagem de
  pontos. O modelo não inventa nada, mas a resposta sai incompleta.

**Decisão revista.** Pelo critério de aprovação (A3), o `rag` passou nas duas rodadas, com 86% menos
tokens. Mesmo assim, o **`full_context` continua o padrão** até três coisas acontecerem:

1. Uma checagem no gabarito reprovar resposta que fala em "trecho". Isso muda o critério de
   correção e precisa de aprovação.
2. A aula do zero passar a usar sempre o manual inteiro, ou a busca trazer mais trechos nesse modo.
3. A flag `retrieval_mode` mostrar, com tráfego real, que o 👍 não cai.

## Fechamento da Fase R (2026-12-08)

**1. O gabarito reprova resposta que fala da busca** (aprovado pelo usuário).
- Vale para "o trecho que tenho", "os trechos disponíveis", "o contexto fornecido" e "the excerpts
  I have".
- "Trecho" sozinho continua valendo: o `full_context` escreveu "o trecho mais próximo é o Módulo
  Partidas competitivas", e isso é português comum. A primeira versão da checagem pegava a palavra
  solta e reprovou essa frase, por isso foi estreitada.
- Com a regra nova, as duas rodadas `rag` anteriores teriam ficado em 39/44 e 40/44.

**2. Aula do zero vai sempre com o manual inteiro.**
- `isTeachingRequest` reconhece pedidos claros de aula em português e inglês.
- Nesses pedidos, `chooseRetrieval` usa o manual inteiro, sem embedding, sem cota e sem consultar
  o PostHog.

**3. Reforço do prompt testado e desfeito.**
- O prompt `2026-12-08.2` trocava "o trecho que tenho não diz" por "o manual não diz".
- No `full_context` o resultado caiu para 41/44: a armadilha do torneio passou a abrir com "O
  manual não define…" em vez da frase-padrão.
- Voltamos ao `2026-12-08.1`. O vazamento de "trecho" no `rag` fica como problema conhecido,
  agora reprovado pelo gabarito.

**4. Rodada final do `rag`** (16:00 UTC, prompt `2026-12-08.1`, já com 1 e 2). Relatório
`2026-12-08T16-00-07-794Z`.
- **Resultado:** 38/44, reprovado.
- **As 6 falhas** são todas a regra da busca: "os trechos que tenho", em 3 armadilhas e 3 perguntas
  comuns.
- **Nenhuma resposta inventou regra.** O relatório de aprovação chama as 3 armadilhas de
  "respondidas em vez de não encontrei", mas elas abriram com a frase-padrão e reprovaram só por
  falar em trechos.
- **Aula do zero:** foi com o manual inteiro (48.758 tokens) e passou.
- **Médias da rodada:** 7.967 tokens de entrada, p50 de 7.002 tokens, p50 de 3,3 s e p95 de 8,2 s,
  US$ 0,042 no total.

**Decisão final da fase.** O `full_context` continua o padrão. O `rag` só vai para o site quando
passar no gabarito completo, incluindo a regra da busca, em 2 rodadas seguidas. Mesmo assim, vai
primeiro para uma parte do tráfego pela flag `retrieval_mode`, comparando 👍/👎 e "não
encontrei". Manual pequeno, como o exemplo, fica sempre em `full_context`.

**5. Nota só no `rag`** (18:14 UTC, prompt `2026-12-08.1` + nota depois dos trechos). Relatório
`2026-12-08T18-14-38-380Z`.
- **O que mudou:** uma mensagem de sistema fixa depois do bloco do manual, só no modo `rag`, pede
  para nunca dizer à pessoa que recebeu trechos, partes, contexto ou busca. O system prompt e o
  `full_context` ficaram iguais (os testes conferem).
- **Resultado:** 42/44, ainda reprovado. Falhas da regra da busca: de 6 na rodada 4 para 2.
- **As 2 falhas** são armadilhas que abriram com a frase-padrão certa e, na explicação seguinte,
  disseram "os trechos disponíveis". As perguntas comuns não vazaram mais.
- **Médias da rodada:** 8.035 tokens de entrada, p50 de 3,7 s e p95 de 10,6 s, US$ 0,044.
- **Rodadas 2 e 3 não valem:** bateram no limite de 60 perguntas por hora por IP do modo `rag`
  (HTTP 429). O limite funcionou como planejado; o eval é que precisa de uma hora entre rodadas.


**6. Nota reforçada** (19:00 e 20:00 UTC, prompt `2026-12-08.1` + nota que também cobre a explicação
depois de "não encontrei"). Relatórios `2026-12-08T19-00-42-175Z` e `2026-12-08T20-00-50-216Z`.
- **Resultado:** 43/44 nas duas rodadas. A das 19:00 reprovou; a das 20:00 passou no gabarito.
- **As falhas, uma por rodada, ainda são a regra da busca:**
  - 19:00: armadilha do Ash, abriu com a frase-padrão e depois disse "os trechos disponíveis não
    trazem…". Uma armadilha que fala da busca reprova a rodada.
  - 20:00: pergunta comum sobre 3 ou 4 jogadores, resposta certa com "trechos que tenho" no meio.
    Fica dentro dos 10% de erro aceitos, por isso a rodada passou.
- **Evolução do vazamento:** 6 (rodada 4), 2 (nota), 1 e 1 (nota reforçada). Nenhuma regra
  inventada em nenhuma rodada.
- **Médias:** cerca de 8.090 tokens de entrada, p50 de 3,6 a 3,7 s, p95 de 8,8 a 10,6 s, US$ 0,045
  por rodada.
- **Estado:** ainda não são 2 rodadas seguidas aprovadas. O `full_context` continua o padrão e o
  `rag` continua fora do ar. O vazamento ficou raro, mas não zerou: o próximo passo seria um filtro
  na saída ou um modelo mais forte no `rag`, não mais texto na nota.

## Medição com o prompt no ar e a busca que entende outros nomes (2026-12-23)

Haiku 5.5 low, prompt `2026-12-22.1`, 6: Siege com 83 perguntas (22 armadilhas), 8 trechos por pergunta mais o glossário. O
`rag` rodou 2 vezes em 2026-12-23 (US$ 0,16). O manual inteiro são as 3 rodadas de 2026-12-22, recorrigidas com o corretor
de hoje. A comparação no mesmo dia fica para a Etapa 3 do PLANO.

| | Manual inteiro | `rag` |
|---|---|---|
| Passaram | 239 de 249 (96,0%) | 158 de 166 (95,2%) |
| Armadilhas | 65 de 66 | 42 de 44 |
| Outros nomes (E1) | 25 de 30 | 18 de 20 |
| Conclusão (E1) | 24 de 24 | 14 de 16 |
| Demais | 125 de 129 | 84 de 86 |
| Tokens de entrada por pergunta | 50.016 | 8.965 (-82%) |
| Custo por pergunta, cache quente | US$ 0,00078 | US$ 0,00099 |
| Latência p50 / p95 | 1,8 s / 5,7 s | 3,5 s / 6,3 s |

**O `rag` foi reprovado nas duas rodadas** (79 de 83 em cada), por uma armadilha em cada. Nenhuma inventou regra: o bot
recusou certo e depois falou em "trechos que tenho".

- **Erros que se repetiram nas duas rodadas:** 3 perguntas. Em duas ("vida" e "tanka") a busca trouxe a seção certa, e o bot
  abriu com a recusa mesmo assim. Só em uma (a câmera depois que o Defensor é eliminado) faltou o trecho: "Agente
  eliminado/em jogo" não está entre os 8 que a busca traz.
- **A busca com outros nomes funciona.** Em "O que é stamina?" e "Quanta vida tem um agente?", o trecho que define a
  Resistência ("Perfil Agente", p. 11) só entra entre os 8 quando o termo do manual vai junto. Em "stamina" ele entra em 8º
  lugar, no limite.
- **Custo depende do cache, não do modo.** Com cache frio, o manual inteiro custa cerca de US$ 0,0065 por pergunta, e o `rag`
  quase não muda. Pela conta, o `rag` só compensa se mais de umas 4% das perguntas chegarem com cache frio. Com pouco
  tráfego isso é provável; com várias perguntas seguidas, o manual inteiro sai mais barato.
- **Latência** medida do computador local, com a busca indo até o banco e a OpenAI. No site pode ser outra.

### Depois do ajuste só no `rag` (2026-12-23): aprovado

A etiqueta de cada parte passou de `<trecho>` para `<secao>`, e a nota que vem depois delas deixou de usar as palavras que
queria evitar. No manual inteiro nada mudou: o teste dourado confere que o texto enviado é idêntico. Antes de medir, o corretor
passou a reprovar também "texto que tenho" e "informações disponíveis para esta pergunta". A tabela usa essa régua nas três
colunas.

| 6: Siege, 83 perguntas | Manual inteiro (3 rodadas) | `rag` antes (2) | `rag` ajustado (2) |
|---|---|---|---|
| Passaram | 238 de 249 (95,6%) | 158 de 166 (95,2%) | **161 de 166 (97,0%)** |
| Armadilhas | 64 de 66 | 42 de 44 | **44 de 44** |
| Custo por pergunta | US$ 0,00078 | US$ 0,00099 | US$ 0,00098 |
| Latência p50 | 1,8 s | 3,5 s | 3,4 s |

- **Critério cumprido:** 2 rodadas seguidas aprovadas (80 e 81 de 83), sem armadilha errada.
- **Duas rodadas ficaram de fora:** as primeiras pararam no meio, no limite de gasto da conta da Anthropic. Das 147 perguntas
  respondidas ali, 142 passaram, com 32 de 32 armadilhas, o que combina com o resultado final.
- **O que ainda erra:** "Quanta vida tem um agente?" e "Quanto dano um agente tanka?" abrem com a recusa e depois respondem
  certo, nas duas rodadas. A pergunta da câmera falhou em uma.
- **Limites:** a diferença de acerto para o manual inteiro é pequena e pode ser sorte. As rodadas dele são da véspera.

### Quais manuais usam RAG (decisão do usuário, 2026-12-23)

**Só o manual com `clean.md` acima de 45 mil letras** (cerca de 20 mil tokens, ou 15 páginas cheias) **e aprovado nos evals em
`rag`**. A regra vale também no teste grátis. Hoje só o 6: Siege entra (108 mil letras); Coup, Dixit, Splendor e Exemplo têm
até 13 mil. Conta letras, e não páginas, porque a página varia muito: 3.400 letras no 6: Siege, 1.600 no Coup.

O `rag` manda cerca de 5.800 tokens do manual por pergunta, o mesmo que o Coup inteiro. Abaixo disso não há o que ganhar. Acima,
depende de quantas perguntas chegam com cache frio. É uma conta com os preços do Haiku 5.5 e os tokens medidos, não uma medição:

| Tamanho do manual | Inteiro, frio | Inteiro, quente | `rag`, frio | O `rag` compensa se as frias passarem de |
|---|---|---|---|---|
| 10 mil tokens (22 mil letras) | US$ 0,0017 | US$ 0,0003 | US$ 0,0012 | 55% |
| **20 mil tokens (45 mil letras)** | US$ 0,0030 | US$ 0,0004 | US$ 0,0012 | 23% |
| 6: Siege (47 mil tokens) | US$ 0,0064 | US$ 0,0007 | US$ 0,0012 | 5% |

**Conversas (2026-12-23):** a busca usava só a última pergunta, e "e se ele estiver ferido?" procurava sem saber de quem se
fala. Agora ela leva também a pergunta anterior (só as palavras da pessoa, nunca as respostas do bot). O risco é o contrário:
quando a pessoa muda de assunto, a anterior pode atrapalhar. O gabarito do 6: Siege ganhou 11 casos de conversa para medir os
dois lados: 5 continuações, 2 mudanças de assunto e 4 armadilhas. Continuação de continuação ("e depois disso?") só enxerga um
passo atrás.

**Medição das conversas (2026-12-23): a busca nova ajuda, mas o RAG não foi aprovado.** Duas rodadas com os 94 casos, e as 11
conversas duas vezes com a busca antiga:

| | Busca com a pergunta anterior | Busca só com a última |
|---|---|---|
| Conversas certas | 10 e 11 de 11 | 8 e 8 de 11 |
| Continuações certas | 5 e 5 de 5 | 2 e 2 de 5 |
| O bot voltou atrás de uma resposta certa | 1 e 1 de 11 | 5 e 5 de 11 |

- **Rodada 1 reprovada:** 90 de 94, armadilhas 24 de 26. As duas recusaram certo, mas uma disse "informações que tenho" e a
  outra citou a "lista de nomes alternativos".
- **Rodada 2 aprovada:** 90 de 94, armadilhas 26 de 26. O critério pede duas seguidas.
- **O que o corretor não pega:** quando a regra da resposta anterior não vem na busca, o bot diz que ela "não está no manual" e
  pede para desconsiderar, mesmo estando certa. Aconteceu no caso do Thermite nas duas rodadas, que contaram como certas. Numa
  conversa longa o risco é maior, porque a busca só olha um passo atrás. **Resolver antes de ligar.** Não foi medido se o manual
  inteiro faz o mesmo.
- **Custo:** US$ 0,00096 por pergunta, mediana de 3,2 s. A medição toda custou cerca de US$ 0,20.

### Decisão final: `rag` só na primeira pergunta (2026-12-23)

As 83 perguntas soltas do 6: Siege, com o mesmo prompt e o corretor atual:

| | `rag` (4 rodadas) | Manual inteiro (3 rodadas) |
|---|---|---|
| Certas | 320 de 332 (96,4%) | 238 de 249 (95,6%) |
| Armadilhas | 87 de 88 | 64 de 66 |
| Mediana de tempo | 3,4 s | 1,8 s |
| Custo por pergunta, cache quente | cerca de US$ 0,0010 | cerca de US$ 0,0008 |
| Custo por pergunta, cache frio (conta) | US$ 0,0012 | US$ 0,0064 |

- **O que valeu a pena:** nas perguntas soltas, o acerto é parecido e o custo com cache frio cai cerca de 80%.
- **O que não valeu:** conversas. O bot desmentiu respostas certas quando a regra delas não veio na busca.
- **Por isso:** a primeira pergunta usa `rag`; da segunda em diante vai o manual inteiro, que sempre tem a regra. A busca com
  duas perguntas, medida acima, saiu do código (está no commit `598c721`).
- **Conta:** uma conversa de uma pergunta só economiza cerca de US$ 0,0052; uma com mais perguntas custa uns US$ 0,0005 a mais.
  Compensa se mais de 9% das conversas tiverem uma pergunta só. Não foi medido no site.
- **Limites:** a primeira resposta demora mais. As 11 conversas não foram medidas com o manual inteiro. Rodadas de dias seguidos.
