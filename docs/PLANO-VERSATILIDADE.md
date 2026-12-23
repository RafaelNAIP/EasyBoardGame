# Plano: respostas mais versáteis

Escrito em 2026-12-20, sobre o commit `9191374`. **Aprovado em
2026-12-21**, com as três decisões no fim. E1 medido em 2026-12-21; prompt do E2 no `main` e E3 medido em 2026-12-22; E5 publicado em 2026-12-22, com o prompt do `main`; falta acompanhar no PostHog. O PR 4 ficou para depois.

## O problema

Numa partida de 6: Siege, com o livro em inglês, a pergunta "O que é stamina?" voltou como "não
encontrei". O manual em português tem a resposta, com outro nome:

> **Resistência:** o número de ferimentos que precisa ser infligido a um agente para eliminá-lo. (p. 11)

Causa, lida no prompt e reproduzida pelo usuário no site local em 2026-12-21:

- "stamina" não aparece em nenhum lugar do `clean.md`;
- o prompt proíbe conhecimento prévio **até para entender a palavra** ("Se o manual não diz, você
  não sabe"). A proibição foi feita para ele não inventar regra, mas pegou o vocabulário junto;
- quando não acha, o prompt o proíbe de explicar o assunto vizinho. A conversa morre ali.

**O que o teste mostrou** (6: Siege, prompt `control`, uma tentativa de cada):

| Pergunta | O que ele fez |
|---|---|
| "stamina", "HP", "cover leve" | Começou com "Não encontrei" e, **logo depois, citou o termo certo** (Resistência, proteção leve) |
| "vida", "spotado" | Acertou |
| "mana" (armadilha) | "Não encontrei", certo |

Ou seja, o modelo já faz a ligação entre o inglês e o manual em português. O que o atrapalha é a ordem
do prompt de recusar quando a palavra não está escrita. Não é preciso um segundo manual em inglês. O E2
precisa separar dois casos: **equivalente claro** (responder direto, dizendo o nome no manual) e **só um
assunto parecido** (continuar em "Não encontrei", como em "mana").

O FAQ oficial sozinho não resolve: ele só ajudaria se alguém tivesse perguntado isso à editora.

## A ideia

**Livre para entender a pergunta, preso ao manual para afirmar a regra.**

| Situação | Hoje | Depois |
|---|---|---|
| Outro nome, outra língua, gíria ("stamina", "vida", "HP") | "Não encontrei" | Liga ao termo do manual, avisa o nome e responde com a página |
| O manual não diz com todas as letras, mas duas regras juntas respondem | Costuma recusar | Responde como **conclusão**, citando as duas regras |
| Pergunta vaga, com dois sentidos possíveis | Depende | Responde o mais provável e diz como entendeu, ou faz uma pergunta curta |
| O manual não tem mesmo | "Não encontrei" e para | "Não encontrei" e, em seguida, a regra mais próxima, com a página |
| Existe resposta oficial fora do manual | "Não encontrei" | Vem do [FAQ oficial](PLANO-FAQ.md) |

Exemplo do que ele deve responder:

> Stamina é a **Resistência** no manual em português: o número de ferimentos que um agente aguenta
> até ser eliminado. (Fonte: Perfil Agente, p. 11)

### O que não muda
- Toda regra afirmada tem fonte. Número, custo e efeito nunca vêm da memória do modelo.
- Regra que não existe continua começando por "Não encontrei isso no manual".
- Sem busca na internet durante a conversa: ela traz regra de outra edição e de fórum, sem dar para
  conferir, e custa mais.
- Os critérios de aprovação dos evals e as armadilhas atuais ficam como estão.

## Etapas

Cada etapa segue o TDD do projeto. Uma mudança por vez, para saber qual delas ajudou.

### E1 · Medir como está hoje
- [x] Perguntas novas no gabarito do 6: Siege, 33, conferidas com o manual na revisão do PR 1:
  - 10 de vocabulário: "O que é stamina?", "Quanta vida tem um agente?", "What is stamina?"
  - 8 de conclusão: a resposta sai de duas regras
  - 4 vagas ou mal escritas, como se fala na mesa
  - 11 armadilhas: palavra que parece do jogo e não existe ("mana"), e termo que existe com um dado
    que falta ("Qual é a stamina da Ash?" não está no manual)
- [x] 5 perguntas do mesmo tipo em cada um dos outros 4 jogos (uma de cada tipo com resposta e duas
      armadilhas)
- [x] Rodar com o prompt atual, 3 vezes cada, e guardar o resultado como ponto de partida
      (2026-12-21, autorizado pelo usuário)

**Ponto de partida** (prompt `2026-12-08.1`, `control`, Haiku 5.5 effort low, manual inteiro; 159
respostas, US$ 0,097, latência p50 de 2,5 s):

| Tipo | Passaram |
|---|---|
| Outros nomes | 29 de 42 (69%) |
| Conclusão | 36 de 36 |
| Vagas | 24 de 24 |
| Armadilhas | 54 de 57 |
| **Total** | **143 de 159 (90%)** |

- **O problema está nos outros nomes.** Falharam sempre: "stamina" em português e em inglês, e "HP" de
  gadget. Falharam às vezes: "overwatch" (2 de 3), "stun" (1 de 3, só a citação fora do formato) e "VP"
  no Splendor (1 de 3).
- **As conclusões já funcionam.** O texto das 36 foi lido e está certo. O E2 não deve mexer nelas além do
  necessário.
- **Nenhuma armadilha foi respondida com regra inventada.** As 3 falhas são de forma: 2 respostas em
  português para uma pergunta em inglês e 1 que falou em "trecho disponível".
- A mesma pergunta muda de resultado entre tentativas ("HP" e "cover" falharam no teste manual e
  passaram aqui). Por isso, comparar sempre 3 rodadas.

**Onde ficam os arquivos do E1.** O repositório é público, e só o jogo de exemplo está nele. As perguntas
dos outros jogos ficam no `gabarito.json` local de cada um, que o Git ignora, e **nunca entram num PR**.
Quem trabalha em outra pasta copia de `rulebot/manuais/` só o que precisa, para uso local, e entrega as
perguntas novas como arquivo local. O PR leva só as perguntas do exemplo e o código, sem trechos dos
manuais de editoras na descrição.

O E1 tem 53 casos novos identificados por `e1-` no gabarito de cada jogo. No 6: Siege, são
10 de vocabulário, 8 de conclusão, 4 vagas e 11 armadilhas. Foram necessárias 11 armadilhas
para preservar o mínimo de 1/3 no gabarito completo. As perguntas antigas e o corretor continuam
com os critérios de sempre. Se a revisão do usuário mudar a quantidade de casos, atualizar também
as contagens em `CASE_COUNTS` de `evals/e1.ts`, os testes, o total de chamadas e este plano antes de
rodar a medição.

**Preparação da medição (sem chamar o modelo nesta etapa).** Depois da revisão das perguntas e da
autorização de gasto, iniciar o servidor **local**, com a chave autorizada pelo dono, e fixar a
configuração no processo do servidor: `LLM_PROVIDER=anthropic`, `LLM_MODEL=claude-haiku-5-5`,
`LLM_EFFORT=low`, `RETRIEVER=full-text`, `RETRIEVAL_MODE=full_context`,
`ANSWER_STYLE=control`, `ALLOW_SERVER_KEY=true` e `FREE_TIER=off`. O experimento em produção
continua como está. Usar os mesmos valores ao repetir a comparação depois da mudança de prompt.

No terminal dos evals, apontar `EVAL_BASE_URL` para esse servidor (localhost, porta do servidor)
e rodar, somente com autorização:

```bash
npm run eval -- --e1
```

O comando seleciona só as 53 perguntas novas, confere a presença dos cinco gabaritos e executa
três rodadas consecutivas (159 chamadas no total). Cada rodada salva um JSON distinto em
`evals/results/`, com o sufixo `-e1-rodada-N.json`, inclusive quando há reprovação.
Os resultados ficam locais. Conferir, em cada relatório, versão do prompt, modelo, modo, variante,
acerto por jogo e por categoria (indicada no id), armadilhas, páginas inválidas, tokens, latência e
custo. Para conclusões, a conferência humana verifica todas as regras e páginas usadas, pois o
corretor atual aceita uma das fontes esperadas e não consegue avaliar por si só a dedução nem se
a resposta apresentou uma regra inexistente depois da frase de recusa. Se houver erro de
infraestrutura, registrar a falha e pedir autorização antes de repetir chamadas.

A medição de base pode reprovar; isso é o ponto de partida, não motivo para alterar o gabarito.
Os casos novos também entram no `npm run eval` normal e no `npm run revisar`. Antes do E2, eles
podem reprovar um jogo mesmo que os casos antigos continuem passando. A regressão do gabarito
completo será medida no E2 conforme o plano.

### E2 · Prompt novo
- **Foco, pelo resultado do E1:** outros nomes e idioma da frase de recusa. Alvo: outros nomes em pelo
  menos 90% nas 3 rodadas, sem piorar conclusões, vagas e armadilhas
- [x] Separar no prompt "entender a pergunta" (pode usar o que sabe de jogos e de idiomas) de "afirmar
      uma regra" (só o manual)
- [ ] Conclusão sempre marcada: "O manual não diz isso com essas palavras, mas pelas regras…"
      (confirmado pelo usuário em 2026-12-22; PR próprio **depois do E3** e antes do E5, com medição. O aviso
      é uma frase curta, só quando a resposta junta regras. Regra escrita no manual não leva aviso)
- [ ] Quando não achar: a frase de hoje, depois no máximo duas regras próximas, com a página
- [ ] Se a ligação entre as palavras for incerta, dizer como entendeu em vez de afirmar
- [x] Vale nos dois estilos de resposta (`control` e `short_first`) e em qualquer idioma, com um
      prompt só
- [x] Rodar E1 de novo e o gabarito completo de todos os jogos (completo com o prompt final: medição do E3)

**Primeira medição** (2026-12-21, prompt `2026-12-21.1` do PR 2, mesma configuração do E1; US$ 0,185):

| Tipo | E1 | PR 2 |
|---|---|---|
| Outros nomes | 29 de 42 (69%) | 33 de 42 (79%) |
| Conclusão | 36 de 36 | 36 de 36 |
| Vagas | 24 de 24 | 23 de 24 |
| Armadilhas | 54 de 57 | 57 de 57 |
| **Total** | **143 de 159** | **149 de 159** |

No gabarito completo (192 casos, uma vez), coup, dixit, exemplo e splendor passaram em tudo. O 6: Siege
reprovou: 7 falhas, entre elas a armadilha "torneio", respondida com uma regra real de assunto parecido.

- **A meta de 90% não foi atingida.** As 9 falhas são sempre as mesmas 3 perguntas: "stamina" em
  português e em inglês, e "HP" de gadget.
- **"stamina" não se resolve só com o prompt:** sem ajuda, o modelo a liga a movimento (Correr), não a
  Resistência. É o caso da lista por jogo (E3).
- **Falta no prompt:** não abrir com a recusa quando a resposta vem logo abaixo, e não recusar quando a
  regra geral cobre a situação perguntada.

**Segunda medição** (2026-12-22, prompt `2026-12-21.2`, commit `072f642`; US$ 0,19): **151 de 159**.
Outros nomes 34 de 42, conclusões 36 de 36, vagas 24 de 24, armadilhas 57 de 57.

- **Só "stamina" falha de verdade** (6 de 6, nas duas línguas), e fica para o E3. As outras 2 falhas são do
  corretor: no Coup, a resposta certa dizia "contestar" e ele exigia "contestação". O usuário aprovou
  aceitar as duas formas em 2026-12-22; recorrigido sem tokens, fica **153 de 159**, com outros nomes em
  36 de 42 (36 de 36 sem "stamina").
- "HP" de gadget e o boneco na linha de visão passaram nas 3 rodadas. A armadilha "torneio" voltou a recusar.
- **Gabarito completo (191 casos), uma vez:** 6: Siege, coup e dixit aprovados. Splendor reprovou em uma
  armadilha (respondeu "não há leilão…" sem abrir com a frase de recusa) e o exemplo em outra (disse
  "trechos disponíveis"). Nenhuma inventou regra. Uma pergunta deu erro HTTP 500, sem causa identificada.
- **Falta antes do merge:** corrigir premissa só vale para algo que o manual define; algo que não existe
  nele continua abrindo com a recusa. Depois, repetir só o Splendor e o exemplo.

**Medição final do PR 2** (2026-12-22, prompt `2026-12-22.1`, commit `8403afe`; US$ 0,14): **153 de 159**, e
os cinco jogos aprovados nas 3 rodadas do E1. Outros nomes 36 de 42, conclusões 36 de 36, vagas 24 de 24,
armadilhas 57 de 57. As 6 falhas são todas de "stamina", que fica para o E3.

- Splendor e exemplo completos, 3 vezes: 183 de 183. A armadilha do leilão voltou a abrir com a recusa.
- O gabarito completo de 6: Siege, coup e dixit foi medido só com a versão anterior (`2026-12-21.2`), e
  passou. Repetir com a versão final junto com a medição do E3, antes de publicar.

### E3 · Lista "outros nomes" por jogo

Aprovada pelo usuário em 2026-12-22, porque a primeira medição do E2 mostrou que o prompt sozinho não
resolve "stamina". O código começa **depois** que o PR 2 estiver no `main`, em um PR próprio.

- [ ] O usuário confere o rascunho da lista (arquivo local) e, no 6: Siege, os nomes do livro em inglês
      (conferidos em 2026-12-22: stamina, overwatch, riposte, hatch. Os que faltam ficam fora da lista)
- [x] Arquivo opcional `manuais/<id>/outros-nomes.json`, fora do `clean.md`, que é transcrição fiel:

```json
[{ "termo": "Tesouro Central", "nomes": ["banco", "treasury"] }]
```

- [x] Validador (`npm run validar`): `termo` tem de existir no `clean.md`; nome repetido em dois termos,
      lista vazia ou campo desconhecido é erro
- [x] A lista entra no fim do bloco do manual, como texto fixo, nos modos `full_context` e `rag`. Diz só
      que os nomes se referem ao mesmo termo e que a lista **não é fonte de regra nem de citação**
- [x] Jogo sem o arquivo: o bloco enviado continua igual, byte a byte (cache e jogos atuais)
- [x] Lista de exemplo versionada em `manuais/exemplo/`. As dos outros jogos ficam locais, como o manual
  O validador confere os termos no texto do manual, sem distinguir maiúsculas e com espaços
  normalizados. Nomes associados a termos diferentes também são comparados sem acentos.
  Um arquivo presente e inválido bloqueia o chat antes da recuperação e a preparação dos evals.
  A estimativa de tokens do validador inclui o bloco opcional.
- [x] Perguntas de controle novas, escritas antes de medir (12, em quatro jogos): nomes que **não** estão na lista, para ver se o
      bot continua entendendo sozinho, e armadilhas com um nome da lista e um dado que falta
- [x] Repetir a medição do E1 e o gabarito completo (gasta tokens: perguntar antes)
- [ ] O bot não pode falar da lista para a pessoa ("lista de equivalências", "outros-nomes"), e o corretor dos
      evals tem de reprovar quando falar. Sugestão: no mesmo PR do aviso de conclusão, para medir uma vez só
- [x] Armadilha de controle do Splendor ("Quantos VP eu perco se devolver um joker?"): o usuário decidiu em
      2026-12-22 deixar como está. Enquanto o bot responder "nenhum", o Splendor aparece reprovado por ela

**Cuidado ao ler o resultado:** com a lista, "stamina" passa a ter a resposta no contexto. Ela prova que a
lista funciona, não que o bot entende qualquer nome. Quem mostra isso são as perguntas de controle.

**Medição do E3** (2026-12-22, prompt `2026-12-22.1`, commit `9f03efd`, Haiku 5.5 em effort low; gabarito
completo de 204 casos, 3 vezes; US$ 0,28): **601 de 612**, nenhuma página inventada.

| Tipo (casos do E1) | E1 | PR 2 | E3 |
|---|---|---|---|
| Outros nomes | 29 de 42 | 36 de 42 | 40 de 42 |
| Conclusão | 36 de 36 | 36 de 36 | 35 de 36 |
| Vagas | 24 de 24 | 24 de 24 | 24 de 24 |
| Armadilhas | 54 de 57 | 57 de 57 | 56 de 57 |
| **Total** | **143 de 159** | **153 de 159** | **155 de 159** |

- **"stamina" virou Resistência em 6 de 6**, nas duas línguas. Uma delas reprovou só por citar a seção sem a página.
- Coup, dixit e exemplo aprovados nas 3 rodadas; 6: Siege em 2 de 3 (na outra, uma recusa certa disse
  "trecho disponível"). Splendor reprovou nas 3, sempre na mesma armadilha de controle.
- **Essa armadilha foi mal escrita:** "Quantos VP eu perco se devolver um joker?" teve a resposta "nenhum",
  com a regra de devolução citada. Está certo pelo manual; a pergunta não servia para testar recusa.
- **Os nomes fora da lista foram entendidos** nas 15 respostas de controle; 2 reprovaram pela forma (página
  que faltou e "trechos do manual que tenho").
- **Problema novo:** em 5 das 612 respostas o bot citou a lista para a pessoa ("segundo a lista de
  equivalências deste manual"). O manual não tem essa lista, e o corretor não pega. Corrigir antes do E5.

**Medição do PR 4** (2026-12-22, prompt `2026-12-22.2`, commit `f0a0ecd`; US$ 0,28): **592 de 612**, pior que os
601 do `main`. O aviso de conclusão apareceu onde devia, mas o bot deixou de abrir com a frase de recusa em 4
armadilhas e ainda citou a lista em 4 respostas. Nenhuma página inventada.

**Decisão do usuário (2026-12-22):** sem verba para novos evals, o E5 segue com o prompt `2026-12-22.1`, já medido.
O PR 4 (aviso de conclusão, bot sem citar a lista e corretor) fica aberto, sem merge, até dar para medir a correção.
Defeito conhecido que vai ao ar: citar a lista, em 5 de 612 respostas.

**Recorreção** (2026-12-23, as mesmas respostas salvas, sem gastar tokens). O corretor do PR 4 foi para o `main` sozinho e
ganhou "lista de equivalentes", que escapava. As duas versões agora são medidas com a mesma régua:

| Gabarito completo, 3 rodadas | No ar (`2026-12-22.1`) | PR 4 (`2026-12-22.2`) |
|---|---|---|
| Total | 597 de 612 | 591 de 612 |
| Armadilhas | 194 de 198 | 187 de 198 |
| Respostas que citam a lista | 5 | 5 |

- **A regra nova no system prompt não reduziu o defeito:** foram 5 respostas antes e 5 depois.
- **O que o PR 4 piorou foi a recusa.** Suspeito: o aviso "O manual não diz isso com essas palavras" disputa lugar com a
  frase de recusa. Falta medir separado.

**Tentativa de 2026-12-23** (só o texto que acompanha a lista, versão `2026-12-23.1`, manual inteiro, Haiku 5.5 low, 3
rodadas, US$ 0,27). Critério escrito antes: superar 597 sem errar mais armadilhas.

| Gabarito completo, 3 rodadas | No ar | Tentativa |
|---|---|---|
| Total | 597 de 612 | 597 de 612 |
| Outros nomes (E1) | 37 de 42 | 39 de 42 |
| Conclusão | 35 de 36 | 36 de 36 |
| Armadilhas | 194 de 198 | 191 de 198 |
| Demais | 331 de 336 | 331 de 336 |

- **Não entrou.** O defeito mirado quase sumiu: o corretor não achou nenhuma citação da lista, e a leitura manual achou um
  caso duvidoso ("pelo vocabulário do manual").
- **Das 7 armadilhas erradas, 3 falaram em "trechos disponíveis"** com a recusa certa, 2 são a do Splendor mal escrita, 1
  escreveu a frase com maiúscula trocada e 1 não abriu com ela. Nenhuma inventou regra. A diferença de 3 pode ser sorte.
- **Efeito novo:** "challenge" no Coup foi respondida em inglês em 2 de 3 rodadas.
- **Suspeita sobre os "trechos":** o manual inteiro também vai dentro de uma etiqueta `<trecho>`, então o bot lê essa palavra
  em toda pergunta. Vale para o `rag`, onde esse é o erro mais comum.

**Segunda e última tentativa** (2026-12-23, versão `2026-12-23.2`, mesmas condições, US$ 0,27): o texto da lista mais curto,
pedindo o idioma da pergunta, e a etiqueta `<trecho>` trocada por `<texto>`.

| Gabarito completo, 3 rodadas | No ar | 1ª tentativa | 2ª tentativa |
|---|---|---|---|
| Total | 597 de 612 | 597 de 612 | 598 de 612 |
| Outros nomes (E1) | 37 de 42 | 39 de 42 | 39 de 42 |
| Conclusão | 35 de 36 | 36 de 36 | 36 de 36 |
| Armadilhas | 194 de 198 | 191 de 198 | 193 de 198 |
| Demais | 331 de 336 | 331 de 336 | 330 de 336 |

- **Não entrou:** passou do total por 1, mas errou 1 armadilha a mais. Fica a versão no ar, com o defeito registrado.
- **O bot não citou a lista nenhuma vez.** O defeito tem conserto, mas o conserto não melhora o conjunto.
- **Trocar a etiqueta não resolveu os "trechos".** O bot ainda disse "trecho do manual que tenho" 2 vezes, e "texto" ou
  "conteúdo que tenho aqui" em outras 3 respostas, que o corretor não detecta. Essa frase já existia na versão no ar (1
  vez). Então o número da 2ª tentativa está um pouco favorecido.
- **O idioma no "challenge" do Coup não melhorou:** em inglês em 2 de 3 rodadas, mesmo com o pedido no texto.
- **Efeito novo nas duas tentativas:** o bot abre com a frase de recusa e depois responde certo ("Não encontrei isso no
  manual. Não, espera…"). Foram 4 casos na 1ª e 3 na 2ª, contra nenhum no ar.
- **Leitura geral:** as três versões ficam entre 597 e 598. Diferenças desse tamanho não separam uma da outra; mexer no texto
  de apoio só troca um erro raro por outro.

### E4 · Modelo com mais raciocínio (só se ainda faltar)
- [ ] Comparar o Haiku 5.5 em effort low e medium nas perguntas de conclusão: acerto, custo e demora
- [ ] Mudar o padrão só se o ganho compensar. O teste grátis continua em low até refazer a conta dele

### E5 · Publicar e acompanhar
- [x] (2026-12-22) O usuário desliga a flag `answer_style` no PostHog logo antes do deploy (todos passam para `control`), e a data
      entra no resultado do experimento 001
- [x] Publicar (2026-12-22, por volta de 14h48; conferido no site com "Como funciona a stamina?": respondeu com
      Resistência, p. 11, sem citar a lista)
- [ ] Olhar no PostHog a taxa de "não encontrei" e de 👎, antes e depois de 2026-12-22
- [x] Na tela, depois de um "não encontrei", convidar a pessoa a tentar com outras palavras (texto discreto abaixo
      da última ficha, quando a resposta terminou normalmente, sem enviar outra pergunta)
- [x] Registrar a medição dos evals e o defeito conhecido em `docs/RESULTADOS.md` (dados do PostHog pendentes)

## Riscos

- **Inventar mais.** Soltar o modelo aumenta esse risco. Por isso as armadilhas novas entram antes do
  prompt novo, e uma armadilha respondida já reprova.
- **Ligar a palavra errada.** No 6: Siege, "Resistência" é a do agente (p. 11) e também o nível de
  resistência de gadgets e murais (p. 23). O E1 tem pergunta para os dois.
- **Experimento 001.** Mudar o prompt no meio invalida a comparação. Por isso ele é encerrado antes de
  publicar o E2 (decisão 1).
- **Custo.** O prompt cresce pouco e continua em cache. As respostas de "não encontrei" ficam um pouco
  mais longas.

## Ordem sugerida

Depois da Fase G (decisão do usuário em 2026-12-20). O FAQ vem em seguida, para o que o manual
realmente não cobre. O piloto do teste grátis (G5) começa com o prompt atual: anotar as perguntas com
outros nomes que aparecerem nele, porque servem para o E1.

## Decisões do usuário

Tomadas em 2026-12-21:

1. **O experimento 001 termina antes do prazo,** como inconclusivo e sem olhar a métrica principal. Ele
   precisava de cerca de 300 respostas avaliadas por variante, e o próprio documento já previa que o
   tráfego não chegaria lá. Fica no ar até a publicação do prompt novo (E5); aí todos passam para
   `control`. O E1 e o E2 não precisam esperar.
2. **O bot pode responder por conclusão,** sempre marcada como tal e citando todas as regras usadas, com
   a página. Se as regras não bastarem, continua "Não encontrei isso no manual".
3. **A Fase E anda junto com o piloto da Fase G.** O piloto mede uso e custo. Anotar a data em que o
   prompt novo for ao ar, para separar o antes e o depois. O teto de US$ 5 por mês continua valendo.

## Pronto quando

- "O que é stamina?" responde Resistência, com a página, em português e em inglês;
- pelo menos 90% das perguntas novas com resposta passam, nas 3 rodadas;
- nenhuma armadilha, nova ou antiga, é respondida, e nenhuma página é inventada;
- o gabarito atual de cada jogo continua aprovado.
