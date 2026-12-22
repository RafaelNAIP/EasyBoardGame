# Limite de uso e custos (desenho)

> **Substituído em 2026-12-01** pelo "traga sua chave" (F10 no PLANO-HISTORICO.md): cada pessoa usa a própria
> chave, então cota grátis, créditos e pagamento saíram do plano. As **medições de custo** e a
> **comparação de modelos** abaixo continuam valendo (servem para o seletor de modelo).

Objetivo: o EasyBoardGame fica no ar **sem lucro e sem prejuízo**. Quem usa pouco não paga;
quem usa muito paga só o custo dos tokens. Decisões tomadas em 2026-11-18.

## Decisões

| Tema | Decisão |
|---|---|
| Quem é contado | Anônimo por navegador (cookie assinado) + teto por IP; login (pós-MVP) é opcional e leva os créditos junto |
| Cota grátis | **10 perguntas por mês**, renovando no dia 1 (fuso `America/Sao_Paulo`) |
| Depois da cota | Créditos pré-pagos ("adicionar tokens"), descontados pelo **custo real** de cada resposta |
| Margem | Zero. Preço do crédito = custo dos tokens + taxa do meio de pagamento, nada mais |
| Modelo | Plano grátis **travado no Haiku 5.5 · effort low** (decidido na F9). Com créditos, a pessoa escolhe o modelo (Haiku, Sonnet ou Opus) e paga o custo dele |
| Pagamento | Fora do MVP. No MVP o botão "Adicionar créditos" existe, mas mostra "em breve" |
| Proteção do bolso | Teto global de gasto mensal do plano grátis + limite de gasto no Console da Anthropic |

## Quanto custa uma pergunta (base para os números)

Uso medido na rodada de evals de 2026-11-18 (`[api/chat] uso`, F5): consulta = 80 a 270 tokens
de saída; "ensina do zero" = ~1.250. Entrada nova por pergunta: ~20 tokens + histórico.
Manual de exemplo: 1.587 tokens; **manual real estimado: 15 a 30 mil tokens**.

Preços por milhão de tokens (2026-11): Opus 5.5 entrada US$ 4, saída US$ 20, leitura de cache
US$ 0,20, escrita de cache (5 min) US$ 5. Sonnet 5.5: US$ 2 / 10, leitura US$ 0,10.
Haiku 5.5: US$ 0,10 / 0,50.

Com um manual de 20 mil tokens no Opus 5.5:

| Situação | Custo aproximado |
|---|---|
| Consulta, cache quente | ~US$ 0,01 |
| Aula "do zero", cache quente | ~US$ 0,03 |
| Primeira pergunta depois de 5 min sem ninguém usar aquele jogo (escrita do cache) | **+ US$ 0,10** |

10 perguntas grátis custam de **US$ 0,10 a 1,30 por pessoa por mês** no Opus. O que pesa é a
escrita do cache com pouco tráfego, não as respostas. Por isso o modelo do plano grátis é decidido
por evals: o Haiku 5.5 faria as mesmas 10 perguntas por ~US$ 0,02.

### Medido com o primeiro manual real (6: Siege, 2026-11-18, Opus 5.5)

O manual tem **46.071 tokens** (`cacheWriteTokens` da 1ª pergunta), mais que o dobro da estimativa.
A saída inclui o raciocínio do modelo, que não aparece na tela.

| Situação | Tokens de saída | Custo aproximado |
|---|---|---|
| Escrita do cache (1ª pergunta após 5 min sem uso) | — | **US$ 0,23** |
| Leitura do cache (toda pergunta) | — | US$ 0,009 |
| "Não encontrei" | 160–230 | ~US$ 0,013 |
| Consulta | 480–700 | ~US$ 0,02 |
| Aula "do zero" | **6.813** (12,5 mil caracteres) | **~US$ 0,15** |

Rodada de evals do jogo (15 perguntas): ~US$ 0,67. Pior caso de uma pessoa no plano grátis (10 aulas
com o cache frio): **~US$ 3,80 por mês** no Opus. Consequências para a F10:
- o modelo e o `effort` do plano grátis importam mais que a cota (F9 mede com os evals);
- o `maxOutputTokens` (8.000 hoje) também é o "pior caso" usado para reservar créditos;
- vale avaliar o cache de 1 hora para jogos populares (escrita mais cara, mas bem menos frequente).

### Comparação de modelos (F9, 2026-11-18)

Mesmos 21 casos, uma rodada cada. Custo das 15 perguntas do 6: Siege, com 1 escrita de cache.

| Modelo · effort | Acerto | Saída total | Aula "do zero" | Custo da rodada |
|---|---|---|---|---|
| Opus 5.5 · medium (padrão) | 21/21 | — | 6.813 tokens | ~US$ 0,67 |
| Opus 5.5 · low | 21/21 | 11.742 | 5.152 tokens | ~US$ 0,59 |
| Sonnet 5.5 · low | 21/21 | 9.049 | ~3.200 tokens | ~US$ 0,27 |
| Haiku 5.5 · low | 21/21 | 11.331 | ~5.000 tokens | **~US$ 0,02** |

- No Opus, baixar o `effort` economizou pouco (~12%). Trocar de modelo pesa muito mais.
- Haiku 5.5: consulta ≈ US$ 0,0006, aula ≈ US$ 0,003, escrita do cache ≈ US$ 0,006.
  Pior caso de uma pessoa no plano grátis (10 aulas com cache frio): **~US$ 0,09 por mês**,
  contra ~US$ 3,80 no Opus.
- O Haiku foi mais curto nas consultas e às vezes acrescenta ressalvas que ninguém pediu
  (ex.: "Não encontrei isso no manual de forma explícita" no meio de uma resposta certa).
- O gabarito só confere palavras-chave, página e recusa. Ainda não tem casos de ícones.

### Comparação de modelos depois do glossário (F9, 2026-12-04)

Prompt 2026-12-04.2 (com a seção de símbolos). Revisão do 6: Siege com 73 perguntas: 15 do
gabarito + as padrão (jogadores, vitória, preparação, **cada ícone do glossário** e armadilhas), em
português e em inglês. Custo real somado do log `[api/chat] uso` (manual de 48.567 tokens, 2
escritas de cache porque a revisão roda 2 perguntas ao mesmo tempo).

| Modelo · effort | Acerto | Armadilhas | Saída total | Maior resposta | Custo real |
|---|---|---|---|---|---|
| Haiku 5.5 · low | 72/73 | 13/13 | 49.216 tokens | 4.619 (aula) | **~US$ 0,05** |
| Sonnet 5.5 · low | 72/73 | 13/13 | 36.694 tokens | 2.937 (aula) | ~US$ 0,96 |

- **Empate no acerto**, com o mesmo erro nos dois: `consulta-cubos-de-carga` citou a p. 11 em vez
  da p. 12. A regra ("Escolha da equipe") está na p. 12, mas a seção "Sequência da fase de
  preparação" começa na p. 11: os dois modelos citaram o começo da seção. O gabarito está certo.
- Nenhuma página inventada, nenhuma armadilha errada, todas as perguntas de ícone certas (pt e en).
- O Sonnet custa ~18× mais e escreve ~25% menos. O Haiku continua sendo o padrão do site.
- O corretor confere termos, página e idioma; ele **não** confere se a resposta descreve o ícone
  como pede a regra nova do prompt. Isso só dá para ver lendo as respostas.
- Opus não entrou nesta rodada (decisão do usuário, para economizar).

## Como funciona (arquitetura)

Segue as regras do projeto: regra pura em `lib/core/`, I/O por portas, implementação em `lib/infra/`.

- **`lib/core/usage/pricing.ts`**: `costOf(model, usage)` → custo em **micro-dólares (inteiro)**
  a partir do `usageMetrics` da F5 e de uma tabela de preços versionada. Inteiro para não perder
  centavos em soma de float.
- **`lib/core/usage/quota.ts`**: `decide(state, plan, now)` → `allow` ou
  `deny("free_exhausted" | "no_credits" | "global_budget")`; `monthKey(now)` no fuso de SP.
- **Porta `UsageStore`** (`lib/core/ports.ts`): incremento atômico do contador mensal por
  sujeito e por IP, saldo de créditos e gasto global do mês. Fake em memória nos testes;
  implementação real com Redis (ex.: Upstash pela Vercel) em `lib/infra/`.
- **Identidade** (`lib/server/subject.ts`): cookie `ebg_id` httpOnly, assinado com HMAC
  (`SUBJECT_SECRET`); sem cookie válido, cria um novo. IP guardado só como **hash com sal**
  (LGPD: não guardamos IP puro). Teto por IP mais alto que 10 (ex.: 30), para casas e
  escolas que dividem a mesma internet.
- **No `handleChat`**, depois de validar o corpo e achar o jogo, **antes de chamar o modelo**:
  1. `decide()`: negado → **429** com `{ code, error }` amigável e o modelo nunca é chamado.
  2. Reserva a pergunta (incremento atômico). Se o modelo falhar antes do primeiro token, devolve
     a reserva: erro do provedor não gasta a cota de ninguém.
  3. No `onFinish`: `costOf()` soma no gasto global do mês; quem usa créditos tem o custo real
     descontado do saldo.
- **Créditos nunca ficam negativos**: para usar créditos, o saldo precisa cobrir o **pior caso**
  de uma pergunta (entrada com escrita de cache + `maxOutputTokens` inteiro).
- **Teto global** (`FREE_MONTHLY_BUDGET_USD`): passou dele, o plano grátis pausa até o mês
  seguinte com uma mensagem honesta. Créditos pagos continuam funcionando, porque já foram pagos.
- **Limites por requisição** (mais baratos de aplicar que qualquer cota): `maxOutputTokens` (já
  existe), tamanho máximo da pergunta e do histórico enviado ao modelo. O histórico não fica no
  cache e cresce a cada turno.

## UI

- No chat, discreto perto do campo: "Restam 7 de 10 perguntas grátis este mês".
- Cota acabou: o campo é trocado por um aviso com o dia da renovação e o botão
  "Adicionar créditos" ("em breve" no MVP).
- Teto global atingido: "O EasyBoardGame atingiu o limite gratuito deste mês. Volta dia 1."
- As mensagens novas entram no mesmo esquema das `FRIENDLY_ERRORS`: nada técnico chega à tela.

## Créditos pagos (depois do login)

- Créditos ficam presos à **conta**: no anônimo, limpar o cookie perderia o saldo.
- Recarga com valor mínimo (ex.: R$ 10), para a taxa fixa do meio de pagamento não comer a
  recarga. O preço repassa só a taxa; o saldo é mostrado como "≈ N perguntas".
- Saldo em micro-dólares no `UsageStore`. A conversão de real para dólar é registrada no
  momento da recarga.
- Webhook do pagamento credita o saldo uma vez só (idempotente pelo id do pagamento).

## Fora do código (fazer antes do deploy)

- Definir o **limite de gasto mensal** da organização no Console da Anthropic. Se tudo der
  errado no código, é ele que segura a conta.
- Ligar alertas de gasto no Console.
