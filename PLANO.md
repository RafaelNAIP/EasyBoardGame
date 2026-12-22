# PLANO — Roadmap do RuleBot

Cada item = uma feature = um ciclo **testes (vermelho) → implementação (verde) → refatorar**
(regras completas em [CLAUDE.md](CLAUDE.md)).
Marcar `[x]` só quando os testes passarem e o `npm run typecheck` estiver limpo.
Detalhar os itens aqui à medida que as features forem sendo feitas.

## Onde estamos (2026-12-22)
- **No ar:** o site com a Fase G (teste grátis, desde 2026-12-21) e a Fase E (respostas mais versáteis, desde 2026-12-22)
- **Agora:** o piloto da Fase G (falta o usuário escolher a loja e a comunidade) e o acompanhamento da Fase E no PostHog
- **Parado por falta de verba para evals:** o PR 4 da Fase E, o modo `rag` e os modelos novos na lista
- **Depois:** o resto da Fase A e, se aprovado, o FAQ oficial ([proposta](docs/PLANO-FAQ.md))
- **Concluído:** F0 a F11 e as fases L, P, M, R, Py, X, O, C, D, A e V, com a refatoração. O registro completo de
  cada uma está em [docs/PLANO-HISTORICO.md](docs/PLANO-HISTORICO.md); **não é preciso ler para uma tarefa nova**.
  O que sobrou delas está em "Itens abertos das fases anteriores", aqui embaixo

## Regras que valem para todas as fases
- TDD e suíte verde, como sempre (CLAUDE.md)
- Nunca mandar a chave BYOK, o texto da pergunta, o texto do manual ou dados pessoais para
  analytics, logs ou traces. Só números, ids de jogo, modelo e provedor
- Texto de tela em pt e en
- Mudou o comportamento do chat → evals antes do commit, comparando com a rodada anterior (gastam
  tokens: perguntar antes, como sempre)
- Ao fechar cada fase: um parágrafo de **resultado** em `docs/RESULTADOS.md` (o que mudou, os
  números reais e o que ficou parcial). É a fonte do currículo: nada ali além do que existe

## Fase G · Teste grátis com limite de gasto (aprovada em 2026-12-19)
Objetivo: alguém numa loja ou comunidade pergunta **sem chave e sem cadastro**, e o dono gasta no
máximo **US$ 5 por mês**. Custos, travas, riscos e itens de cada etapa em
[docs/PLANO-TESTE-GRATIS.md](docs/PLANO-TESTE-GRATIS.md).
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
afirmar a regra**. Detalhes, riscos e decisões em [docs/PLANO-VERSATILIDADE.md](docs/PLANO-VERSATILIDADE.md).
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
Só o que falta. O contexto de cada um está na mesma fase do [histórico](docs/PLANO-HISTORICO.md).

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
