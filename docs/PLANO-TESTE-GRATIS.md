# Plano: teste grátis com limite de gasto

Escrito e **aprovado pelo usuário em 2026-12-19**, sobre o commit `e9f7209`. É a Fase G do
[PLANO.md](../PLANO.md) e substitui a decisão provisória "Sem teste grátis" de 2026-12-03 (F10).

## Objetivo

Uma pessoa numa loja ou comunidade de board games abre o site, escolhe o jogo e pergunta, **sem
chave e sem cadastro**. O dono sabe antes o máximo que pode gastar no mês: **US$ 5**.

Quem usa muito continua podendo pôr a própria chave. Pagamento e créditos ficam fora.

## Como funciona para as pessoas

| | Teste aberto | Convite de loja ou comunidade | Chave própria |
|---|---|---|---|
| Como entra | Só abre o site | QR code ou link | Painel "Chave e modelo" |
| Por pessoa | 5 perguntas por dia | 15 perguntas por dia | Sem limite nosso |
| Limite do grupo | US$ 2 por mês, para todos | US$ 1,50 por mês, por convite | — |
| Validade | — | 30 dias, renovável pelo dono | — |
| Modelo | Haiku 5.5, effort low | Haiku 5.5, effort low | A pessoa escolhe |

- **Por que o convite:** numa loja, todo mundo divide o mesmo Wi-Fi. Um limite por IP, que protege o
  teste aberto, bloquearia a loja inteira. O convite tem o próprio saldo e dispensa esse limite. Se o
  QR vazar, o prejuízo para no saldo dele, e dá para desligar só aquele convite.
- **Por que 5 por dia:** dá para testar de verdade e tirar as dúvidas de uma partida. Renovar por dia
  é melhor que por mês para quem volta na próxima jogatina.
- **Na tela:** "Restam 3 de 5 perguntas grátis hoje". Quando acaba: volta amanhã, ou usa a própria
  chave. Só aqui a chave aparece, e não mais na entrada.

## Quanto custa

Haiku 5.5, por milhão de tokens: entrada US$ 0,10, saída US$ 0,50, leitura do cache US$ 0,01, escrita
US$ 0,125 (5 min) ou US$ 0,20 (1 hora). Conferido na
[página de preços](https://platform.claude.com/docs/en/about-claude/pricing) em 2026-12-19.

O que pesa é o **cache frio**: se ninguém pergunta daquele jogo por 5 minutos, o manual inteiro é
cobrado de novo como escrita. Numa mesa de jogo isso é o normal, porque as dúvidas são espaçadas.

| Uma pergunta (600 tokens de saída) | 6: Siege (48,8 mil tokens) | Jogo pequeno (~6,5 mil) |
|---|---|---|
| Cache quente | US$ 0,0008 | US$ 0,0004 |
| **Cache frio** | **US$ 0,0065** | **US$ 0,0012** |
| Pior caso, com os limites deste plano | cerca de US$ 0,012 | cerca de US$ 0,006 |

São contas com a tabela de preços. Para comparar, a média medida nos evals do 6: Siege foi cerca de
US$ 0,001 por pergunta, mas nos evals o cache quase sempre está quente. O jogo pequeno é uma
estimativa pelo tamanho do Dixit, do Coup e do Splendor.

### Cenários por mês (10 perguntas por mesa, **todas com cache frio**)

| Uso | Perguntas | Só 6: Siege | Só jogos pequenos |
|---|---|---|---|
| 10 mesas | 100 | US$ 0,65 | US$ 0,12 |
| 1 loja, 40 mesas | 400 | US$ 2,58 | US$ 0,46 |
| 5 lojas, 200 mesas | 2.000 | US$ 12,90 | US$ 2,32 |

Com US$ 5 no mês cabem cerca de **775 perguntas** no caso caro (só 6: Siege, tudo frio) e cerca de
**4.300** nos jogos pequenos. Um convite de US$ 1,50 cobre umas 230 no caso caro e 1.290 nos pequenos.

**Economia possível: cache de 1 hora.** Numa mesa com 10 perguntas do 6: Siege espaçadas, cairia de
US$ 0,065 para cerca de US$ 0,018. Para uma pergunta isolada fica mais caro (US$ 0,010 em vez de
US$ 0,0065). Só vale depois de medir o uso real (etapa G5).

## As travas, da mais próxima da pessoa à mais forte

1. **Firewall da Vercel**, que já existe: 20 chamadas por minuto por IP.
2. **Por pessoa:** 5 por dia (15 com convite), por cookie assinado.
3. **Por IP, só no teste aberto:** 20 por dia. Segura quem apaga o cookie.
4. **Por grupo:** saldo do teste aberto e de cada convite.
5. **Por dia:** US$ 0,50 somando tudo, para um dia ruim não consumir o mês.
6. **Total do site:** US$ 5 por mês. Passou, o grátis pausa até o dia 1. A chave própria continua.
7. **Na Anthropic:** chave separada, num workspace só do teste grátis, com limite mensal de US$ 5. É a
   trava que vale mesmo se o nosso código errar. A documentação não diz se esse corte é exato ou pode
   passar um pouco.

**Se o banco cair, o grátis desliga.** Nunca libera sem contar.

### Tamanho de cada pergunta no grátis
- Resposta de até **6.000 tokens** (hoje 8.000). O plano dizia 4.000, mas já houve aula do 6: Siege com
  4.947 e ela sairia cortada (revisto em 2026-12-20). Só a reserva cresce, US$ 0,001; o gasto final
  contado continua sendo o real.
- Histórico de até **12.000 caracteres** no total, descartando o mais antigo. Hoje as respostas do
  assistente vêm do navegador **sem limite de tamanho**: com a chave do dono, alguém poderia forjar um
  histórico enorme.
- **Só texto:** anexos no histórico (imagem, PDF) são descartados, porque também virariam tokens.
- O pior caso é calculado em cada pedido: manual e prompt a 2 caracteres por token (o 6: Siege mediu
  2,2) e o histórico a 1 token por byte, porque quem o manda não é de confiança.
- Isso também evita passar de 100 mil tokens no pedido, ponto em que o Haiku 5.5 cobra 5 vezes mais.

## Etapas

TDD do projeto em todas: teste vermelho, verde, mutações e um commit.

### G1 · Regra e contagem
Implementado em `lib/core/free-tier.ts`, `lib/core/micro-usd.ts`, porta `UsageStore` (`lib/core/ports.ts`),
`lib/infra/pg-usage-store.ts` e `db/migrations/0005_free_tier.sql` (funções `plpgsql` com
`pg_advisory_xact_lock`; o corpo usa `;` no começo da linha por causa do `splitStatements`). Convite
sem IP conhecido não importa; teste aberto sem IP bloqueia (`ip_unknown`). A migração foi
aplicada no Neon em 2026-12-20.
- [x] `lib/core/free-tier.ts`, puro: recebe contadores e limites e decide `libera` ou o motivo do
      bloqueio (pessoa, IP, convite, dia, mês). Dia e mês no fuso de São Paulo
- [x] Custo em micro-dólares inteiros, com a tabela que já existe em `lib/core/models.ts`
- [x] Porta `UsageStore` e tabelas novas no Neon: contadores, gasto e convites. **Não reusar a
      `rate_limits`**: cada acerto de uma janela curta apaga as linhas mais antigas, e apagaria os
      contadores do dia
- [x] A porta é genérica: recebe uma lista de contadores (chave, limite, quanto somar) e reserva
      tudo ou nada. Quais contadores e limites valem é decisão do `lib/core/free-tier.ts`
- [x] Reserva atômica do **pior caso** antes de chamar o modelo, trocada pelo custo real no fim. Se a
      pessoa fechar a página no meio e o custo não chegar, a reserva fica: o erro é para o lado seguro
- [x] Testes com pedidos ao mesmo tempo: o limite não pode ser furado. **Provado no Neon em 2026-12-20**,
      com dados de teste apagados no fim: 60 reservas juntas onde cabiam 10 liberaram exatamente 10, em 3
      rodadas; pessoa e dinheiro somaram tudo ou nada; reserva, custo real e devolução misturados
      fecharam a conta; a mesma reserva fechada 20 vezes valeu uma. O controle sem a trava liberou 40 de
      10, então os pedidos se cruzavam mesmo. Uma reserva levou cerca de 0,15 s. (No PGlite, que tem uma
      conexão só, os testes automáticos não provam isso.)

### G2 · Rota do chat
Implementado (2026-12-20), **mas o grátis ainda não foi publicado**: só liga com `FREE_API_KEY`,
`FREE_TIER_SECRET` e `DATABASE_URL` (migração 0005 aplicada no Neon), e falta a tela
(G3). Sem essas variáveis o site se comporta como antes. Módulos: `lib/core/free-input.ts` (histórico
só texto, 12 mil caracteres, pior caso da entrada), `lib/server/free-chat.ts` (reserva, 429/422/503,
fim da reserva), `free-person.ts` (cookie assinado), `free-origin.ts` (Origin), e a ligação no
`chat-handler.ts`, no `container.ts` e na rota. O `onFinish` do AI SDK é esperado antes de o stream
fechar (conferido no `ai@5.0.287`), então o `settle` termina antes de a função da Vercel encerrar.
Códigos novos: `free_person_limit`, `free_ip_limit`, `free_ip_unknown`, `free_group_limit`,
`free_site_day_limit`, `free_site_month_limit` (429, com `resetsAt` e `Retry-After`),
`free_input_too_large` (422) e `free_unavailable` (503).
- [x] Sem chave própria, usa a chave do grátis (`FREE_API_KEY`, variável nova, junto com
      `FREE_TIER_SECRET`, que assina o cookie e esconde pessoa e IP no banco). A trava que proíbe
      `ALLOW_SERVER_KEY` no deploy **continua**
- [x] Só o Haiku 5.5, só o manual inteiro, com os limites de tamanho acima. **Mudou em 2026-12-23** (decisão do usuário):
      nos manuais grandes aprovados em RAG, o grátis segue a mesma regra de quem traz a chave
- [x] Só para pedidos vindos do próprio site (`Origin`): outro site não gasta o saldo, e o app Android
      continua recebendo "falta a chave" até o G6
- [x] `FREE_TIER=off` desliga tudo sem mexer em código (precisa de um deploy novo)
- [x] Mensagens claras para cada bloqueio, em português e inglês, incluindo o limite do workspace
- [x] Erro do provedor antes da resposta devolve a pergunta da pessoa
- [x] IP e cookie só como HMAC no banco, apagados depois de 35 dias (o HMAC usa uma chave derivada só
      para os contadores; a limpeza de 35 dias é do `PgUsageStore`, G1)

### G3 · Tela
Contador escolhido pelo usuário em 2026-12-20: **"Fichas na mesa"**. Cinco fichas redondas da cor
principal acima do campo, uma se esvazia a cada pergunta, com o texto "3 perguntas grátis hoje". No
limite, um cartão ocupa o lugar do campo: "Suas fichas de hoje acabaram / Amanhã você ganha mais 5. /
Continuar com minha chave". Com convite (15 perguntas), uma ficha só e o número ao lado.
Implementado (2026-12-20), publicado em 2026-12-21 (o grátis só liga com as variáveis do G2). Módulos:
`GET /api/free` (`app/api/free/route.ts`, lógica em `lib/server/free-balance.ts`, regra em `freeBalance`
no `lib/core/free-tier.ts`), `lib/ui/free-balance.ts` e `lib/ui/chat-error.ts` (estado da tela e erros),
`components/chat/free-tokens.tsx` e `free-limit-card.tsx`, ligação no `chat-view.tsx` e `chat-screen.tsx`.
A leitura usa os mesmos contadores do `planFreeTier`, com 1 micro-dólar no lugar do pior caso: a tela pode
dizer "livre" para uma pergunta que a reserva depois recusa (o cartão aparece então, pelo 429), nunca o
contrário por muito. Ajustes da conferência (2026-12-20): o cartão dado pelo 429 não some com essa
releitura; parar a resposta no meio atualiza as fichas; voltar à aba depois da renovação relê o saldo; e o
painel da chave rola até ficar visível numa conversa longa. O teto por pessoa do convite (15) já vale no contador; os convites são do G4.
- [x] Leitura do saldo ao abrir o chat (`GET`, não gasta pergunta e não cria cookie)
- [x] Sem chave, o chat abre pronto para perguntar, com as fichas
- [x] Cartão de limite com o dia da renovação e o caminho da chave própria
- [x] Privacidade atualizada: no grátis, a pergunta vai para a Anthropic pela conta do site; explicar o
      cookie e os contadores (dois parágrafos na seção "Suas perguntas", sem seção nova)
- [x] Conferir a tela no celular, que é onde a loja vai usar (Storybook em 375x812 e desktop, pt e en;
      a ligação do `ChatScreen` com rotas simuladas está em `tests/components/chat/chat-screen-free.test.tsx`)

### G4 · Convites
Implementado (2026-12-20), publicado em 2026-12-21. Migração 0006 aplicada no Neon em 2026-12-20
(`npm run convite listar` já lê o banco; nenhum convite criado ainda). Módulos: `lib/core/invite.ts` (regras), porta `InviteStore` e
`UsageQuestionCounter` (`lib/core/ports.ts`), `lib/infra/pg-invite-store.ts`, `db/migrations/0006_invite_show_name.sql`
(`show_name`), `lib/server/invite-{code,cookie,session,link,admin,cli}.ts`, `lib/server/qr.ts` (QR local, `uqr`),
`app/convite/[code]/route.ts` (fora do middleware do next-intl: o endereço com o código nunca vira uma página,
só um redirecionamento 303, e por isso não chega ao `Referer` nem ao `$current_url` do PostHog),
`scripts/convite.ts`, `components/chat/free-invite-band.tsx` e `components/catalog/invite-notice.tsx`.
- Código de 192 bits em base64url; o banco guarda só o SHA-256. O cookie `rb_invite` leva o **id** do convite,
  assinado com uma terceira chave derivada do `FREE_TIER_SECRET` (`freeKeys().invite`), HttpOnly, SameSite=Lax,
  Secure em produção, 35 dias no máximo e nunca além da validade.
- `POST /api/chat` e `GET /api/free` conferem o convite no banco **a cada pedido**. Vencido, desligado ou
  apagado: `free_invite_unavailable` uma vez e o cookie é apagado (a pessoa segue no teste aberto); banco fora
  do ar: 503 no chat e `{ enabled: false }` no saldo; cookie adulterado: ignorado. Chave própria vence sempre.
- Link ruim (inexistente, vencido, desligado, formato errado, grátis desligado, banco fora): o mesmo
  redirecionamento para `/<idioma>?convite=invalido`, com o mesmo aviso, sem dizer o motivo.
- O contador da pessoa é o mesmo no teste aberto e no convite: quem gastou 15 com convite e perde o convite
  no mesmo dia fica no limite do teste aberto (5) até o dia seguinte.
- As opções do comando vão depois de `--` (`npm run convite -- criar "Loja X" --mostrar-nome`): sem ele o npm fica com
  elas, e o comando para e avisa. O id do convite nunca começa com `-`.
- [x] Link `/convite/<código>`: código aleatório, guardado com hash, trocado por cookie assinado
- [x] `npm run convite` cria, lista, renova e desliga convites, e gera o QR code para imprimir
- [x] Faixa discreta na tela: "Acesso oferecido por Loja X", só com autorização da loja

### G5 · Piloto e ajuste
- [x] Rodar os evals com os limites do grátis (2026-12-21): **139/139** nos 5 jogos com resposta de até
      6.000 tokens, US$ 0,07. Mais 7 aulas do zero: as normais usaram de 2.292 a 4.955 tokens; uma do
      6: Siege pedida "com todos os detalhes" chegou aos 6.000 e saiu cortada, sem aviso
- [x] Aviso na resposta cortada (2026-12-21): o servidor manda `cut` no fim do stream e a tela diz que ela
      parou ali. Vale também para a chave própria (8.000 tokens)
- [x] Publicar (2026-12-21). Uma pergunta grátis neste computador (US$ 0,0004, exemplo) e outra no site
      (US$ 0,0011, Splendor): resposta com fonte, contador de 5 para 4 e, no banco, o custo real no lugar
      do pior caso reservado
- [ ] Piloto com **1 loja e 1 comunidade** por 30 dias
- [x] Textos que mencionam a chave revistos (privacidade e README): ela é opcional
- [ ] Medir no PostHog, só com números: perguntas por grupo, custo real, cache frio ou quente,
      bloqueios, 👍/👎. **Código pronto (2026-12-21):** `free_group`, `free_questions_left` e
      `free_month_percent` no `$ai_generation`; `freeBlock` no `chat_error` (antes o bloqueio saía como
      erro "generic"). Falta ler os números no piloto
- [x] Avisos de gasto em 50% e 80% do mês. **Código pronto (2026-12-21);** alertas criados em 2026-12-22 no
      PostHog, de hora em hora; os eventos do site chegam lá (passos em docs/observabilidade.md)
- [ ] Com os números, decidir: limites, cache de 1 hora e mais convites

### G6 · App Android (depois)
- [ ] O app fala com a mesma rota, mas sem cookie: precisa de um id próprio, definido no contrato da
      API. Até lá, o app continua pedindo a chave

## Riscos

- **Abuso.** Dá para trocar de rede e apagar o cookie. Não há bloqueio perfeito sem cadastro; por isso
  a garantia está nos tetos. O pior efeito é o grátis pausar, não a conta crescer.
- **Alguém esgotar o teto de todos.** O saldo de cada convite é separado, e os US$ 5 comportam os
  US$ 2 do teste aberto mais dois convites. Com o terceiro convite, o total precisa subir junto.
- **O teto do dia também segura a loja.** Num evento grande, US$ 0,50 pode acabar cedo: são umas 77
  perguntas no caso caro. O dono pode subir esse valor para a data.
- **Direitos dos manuais.** Mais gente em lojas aumenta a exposição dos manuais sem licença livre. O
  plano de retirada do README continua valendo.
- **Vercel e Neon.** Os dois estão em planos grátis. O da Vercel é para uso pessoal, não comercial.
  Cobrar de lojas ou virar produto exige rever isso.
- **Experimento 001.** O grátis traz tráfego e vale igual para as duas variantes, então não favorece
  nenhuma. Anotar a data de entrada no documento do experimento.

## O que só o dono pode fazer

1. Criar no Console da Anthropic o workspace "EasyBoardGame grátis", com limite mensal de US$ 5 e uma
   chave só dele. (Limite conferido em 2026-12-22.)
2. Conferir na página de cobrança se a recarga automática está desligada. (Desligada, 2026-12-22.)
3. Pôr na Vercel a chave como `FREE_API_KEY` e um segredo aleatório de 32 caracteres ou mais como
   `FREE_TIER_SECRET`. Nunca no chat.
4. Conversar com a loja e a comunidade do piloto.

## Decisões do usuário (2026-12-19)

1. **Teto total:** US$ 5 por mês. É o máximo, não uma mensalidade: sem uso, o custo é zero.
2. **Limites:** 5 por dia no teste aberto e 15 com convite.
3. **Ordem:** este plano vem **antes** do [FAQ](PLANO-FAQ.md), que ainda é só proposta. Sem o teste
   grátis, quase ninguém consegue usar o site, e o FAQ melhoraria respostas que pouca gente vê.

## Pronto quando

- alguém sem chave pergunta pelo celular e recebe a resposta;
- os testes provam que o gasto contado não passa do teto, mesmo com pedidos ao mesmo tempo;
- uma loja usa pelo QR sem esbarrar no limite de IP;
- o custo real do primeiro mês está em `docs/RESULTADOS.md`.
