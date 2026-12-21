# Plano: respostas mais versáteis

Escrito em 2026-12-20, sobre o commit `9191374`. **Aprovado em
2026-12-21**, com as três decisões no fim. Nada mudou no código ainda.

## O problema

Numa partida de 6: Siege, com o livro em inglês, a pergunta "O que é stamina?" voltou como "não
encontrei". O manual em português tem a resposta, com outro nome:

> **Resistência:** o número de ferimentos que precisa ser infligido a um agente para eliminá-lo. (p. 11)

Causa provável, lida no prompt (falta reproduzir, é o E1):

- "stamina" não aparece em nenhum lugar do `clean.md`;
- o prompt proíbe conhecimento prévio **até para entender a palavra** ("Se o manual não diz, você
  não sabe"). A proibição foi feita para ele não inventar regra, mas pegou o vocabulário junto;
- quando não acha, o prompt o proíbe de explicar o assunto vizinho. A conversa morre ali.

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
- [ ] Perguntas novas no gabarito do 6: Siege, cerca de 30, revisadas pelo usuário:
  - 10 de vocabulário: "O que é stamina?", "Quanta vida tem um agente?", "What is stamina?"
  - 8 de conclusão: a resposta sai de duas regras
  - 4 vagas ou mal escritas, como se fala na mesa
  - 8 armadilhas: palavra que parece do jogo e não existe ("mana"), e termo que existe com um dado
    que falta ("Qual é a stamina da Ash?" não está no manual)
- [ ] 5 perguntas do mesmo tipo em cada um dos outros jogos
- [ ] Rodar com o prompt atual, 3 vezes cada, e guardar o resultado como ponto de partida
      (**gasta tokens: perguntar antes**)

**Onde ficam os arquivos do E1.** O repositório é público, e só o jogo de exemplo está nele. As perguntas
dos outros jogos ficam no `gabarito.json` local de cada um, que o Git ignora, e **nunca entram num PR**.
Quem trabalha em outra pasta copia de `rulebot/manuais/` só o que precisa, para uso local, e entrega as
perguntas novas como arquivo local. O PR leva só as perguntas do exemplo e o código, sem trechos dos
manuais de editoras na descrição.

### E2 · Prompt novo
- [ ] Separar no prompt "entender a pergunta" (pode usar o que sabe de jogos e de idiomas) de "afirmar
      uma regra" (só o manual)
- [ ] Conclusão sempre marcada: "O manual não diz isso com essas palavras, mas pelas regras…"
- [ ] Quando não achar: a frase de hoje, depois no máximo duas regras próximas, com a página
- [ ] Se a ligação entre as palavras for incerta, dizer como entendeu em vez de afirmar
- [ ] Vale nos dois estilos de resposta (`control` e `short_first`) e em qualquer idioma, com um
      prompt só
- [ ] Rodar E1 de novo e o gabarito completo de todos os jogos

### E3 · Lista "outros nomes" por jogo (só se o E2 não bastar)
- [ ] Lista curta e opcional por jogo: termo do manual → como as pessoas chamam e o nome na edição em
      inglês. Ex.: Resistência → stamina, vida, HP
- [ ] Fica fora do `clean.md`, que é transcrição fiel, e entra no contexto junto com o FAQ
- [ ] Os nomes em inglês vêm do livro em inglês do usuário, conferidos por ele

### E4 · Modelo com mais raciocínio (só se ainda faltar)
- [ ] Comparar o Haiku 5.5 em effort low e medium nas perguntas de conclusão: acerto, custo e demora
- [ ] Mudar o padrão só se o ganho compensar. O teste grátis continua em low até refazer a conta dele

### E5 · Publicar e acompanhar
- [ ] Publicar e olhar no PostHog a taxa de "não encontrei" e de 👎, antes e depois
- [ ] Na tela, depois de um "não encontrei", convidar a pessoa a tentar com outras palavras
- [ ] Registrar o resultado em `docs/RESULTADOS.md`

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
