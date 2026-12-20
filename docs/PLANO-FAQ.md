# Plano: FAQ oficial dos jogos

Escrito em 2026-12-19, sobre o commit `e9f7209`. **Proposta, só o plano:** nada foi alterado no
código. Depois de aprovado, entra no [PLANO.md](../PLANO.md) e no Notion.

## Objetivo

O bot também responde dúvidas que o manual não cobre, quando existe uma resposta **oficial**, e
deixa claro que ela veio do FAQ e não do manual.

Fica fora: resposta de jogador (mesmo muito votada), regra da casa e busca na internet durante a
conversa. O FAQ é um arquivo preparado e revisado antes, como o manual.

O FAQ não resolve a pergunta feita com outro nome ("stamina" em vez de Resistência): isso é o
[plano de versatilidade](PLANO-VERSATILIDADE.md), que vem antes.

## Como vai funcionar

Cada jogo pode ter um `manuais/<id>/faq.md`, **opcional**. Sem ele, nada muda no jogo: o texto
enviado ao modelo continua igual, byte a byte, e o cache também.

Se o FAQ já vem impresso no manual, ele continua no `clean.md`, com a página.

### O que conta como oficial

| Tipo | O que é |
|---|---|
| `faq` | FAQ publicado pela editora |
| `errata` | Correção do manual publicada pela editora |
| `resposta` | Resposta pública do autor ou da editora (fórum, rede social), com link direto |

Toda fonte precisa de **quem publicou, data e link**. O texto é um resumo nosso, em português e com
os termos do manual. Não copiamos a conversa nem citamos nomes de jogadores.

### Formato do `faq.md`

```markdown
# FAQ oficial

## Fontes
- F1: FAQ oficial, Nome da Editora, 2024. https://exemplo.com/faq.pdf

## Perguntas

### Q1. Posso fazer X depois de Y?
- Tipo: faq
- Fonte: F1
Sim, desde que Z.

### Q2. Quantas fichas cada jogador recebe?
- Tipo: errata
- Fonte: F1
- Corrige: p. 5
São 4 fichas, e não 3.
```

- O bot cita o item: `(Fonte: FAQ oficial, Q1)`.
- Na errata, cita os dois: `(Fonte: Preparação, p. 5; FAQ oficial, Q2)`.
- A página do próprio FAQ não entra no arquivo. Se entrasse, o bot poderia citá-la como página do
  manual. A única página permitida é a do campo `Corrige`.

### Quando as fontes não batem

1. `errata` corrige o manual: o bot responde pela errata e avisa o que o livro diz.
2. `faq` e `resposta` explicam o manual. Se contradisserem o livro sem ser errata, o bot mostra os
   dois e diz que há conflito.
3. Nada no manual nem no FAQ: continua "Não encontrei isso no manual", a mesma frase de hoje.

## Etapas

Cada etapa segue o TDD do projeto: teste vermelho, verde, mutações e um commit.

### Q1 · Validador do FAQ (sem tokens)
- [ ] `lib/core/faq.ts`: lê o `faq.md` e devolve fontes e itens
- [ ] `npm run validar` confere o `faq.md` quando ele existe: fonte com editora ou autor, data e
      link `https`; números `F` e `Q` em ordem e sem repetir; toda fonte citada existe; tipo da
      lista; `Corrige` obrigatório na errata e com página que existe no manual; `[marcadores]`
      definidos no glossário do `clean.md`

### Q2 · FAQ no contexto do modelo
- [ ] O modo de manual inteiro manda o FAQ como um segundo trecho, com origem "FAQ oficial",
      dentro do mesmo bloco `<manual>` e do mesmo cache
- [ ] Uma nota fixa ensina a citar e a resolver conflito. Ela só vai nos jogos com FAQ, no mesmo
      lugar da nota que o modo de busca já usa. **O prompt principal não muda**
- [ ] Teste: num jogo sem FAQ, as mensagens são idênticas às de hoje
- [ ] Jogo com FAQ usa sempre o manual inteiro, mesmo com a flag `rag` ligada: a ingestão só lê o
      `clean.md`. Indexar o FAQ fica para quando o `rag` for ao ar

### Q3 · Evals
- [ ] O gabarito aceita `expectedCitation: "Q1"`. A checagem de citação atual já deve servir;
      confirmar com teste
- [ ] Checagem nova: item de FAQ citado que não existe reprova, igual à página inventada
- [ ] Todo jogo com FAQ tem pelo menos: 3 perguntas que só o FAQ responde, 1 por errata, 2 que só o
      manual responde (não pode citar o FAQ) e 2 armadilhas sem resposta em nenhum dos dois
- [ ] Os critérios de aprovação de hoje não mudam

### Q4 · Tela
- [ ] A citação do FAQ ganha ícone e texto próprios, diferentes da página do manual
- [ ] A citação abre o link da fonte oficial
- [ ] Textos em português e inglês, acessível por teclado e leitor de tela. Se precisar mudar o
      `DESIGN.md`, pedir aprovação antes

### Q5 · Piloto com o 6: Siege
- [ ] Baixar o FAQ oficial e confirmar a origem (ver "Fontes encontradas")
- [ ] Escrever o `faq.md`: resumir, traduzir com os termos do manual e o usuário revisar
- [ ] Rodar o eval **antes e depois** do FAQ, para medir o ganho e ver se nada piorou
- [ ] Incluir o `faq.md` no teste de arquivos do deploy e publicar
- [ ] Registrar o resultado em `docs/RESULTADOS.md`

### Q6 · Tutorial (depois do piloto)
- [ ] Prompt próprio para gerar o `faq.md`, separado do prompt do manual, e um passo opcional no
      tutorial, em português e inglês

## Fontes encontradas (2026-12-19)

| Jogo | Situação |
|---|---|
| 6: Siege | **Há indício forte de FAQ oficial de 2024**, em inglês, com errata: [anúncio no BoardGameGeek](https://boardgamegeek.com/thread/3287112/official-gameplay-faq-for-6-siege-the-board-game) e [arquivos do jogo](https://boardgamegeek.com/boardgame/338067/6-siege-the-board-game/files). Uma [cópia no Scribd](https://www.scribd.com/document/726623022/FAQ-6-Siege-The-Board-Game-FINAL-2024) tem 3 páginas. Só vi os resultados da busca: o BoardGameGeek bloqueou a leitura, então falta conferir quem publicou e o conteúdo |
| Splendor e Coup | Nenhum FAQ da editora achado. O Dized tem um FAQ de cada um ([Splendor](https://rules.dized.com/splendor/faq), [Coup](https://rules.dized.com/coup/faq)), mas não vi nele quem escreveu nem aprovação da editora. **Não entra** sem essa confirmação |
| Dixit | Nenhum FAQ da editora achado em uma busca |

## Riscos

- **Experimento 001.** Vai até 2027-01-20. Um FAQ no 6: Siege muda as respostas das duas variantes no
  meio da medição. Recomendação: fazer Q1 a Q4 antes e publicar o piloto (Q5) depois dessa data.
- **Direitos.** O FAQ também é texto da editora. O resumo com link reduz o risco, mas não o elimina.
  O `faq.md` segue a regra do manual: fora do GitHub (`manuais/*` já é ignorado), e publicar na
  Vercel é decisão do dono. O plano de retirada do README vale para ele.
- **FAQ velho ou de outra edição.** A data aparece na fonte, e a edição é conferida com o manual
  antes de entrar.
- **Tradução.** Um termo diferente do manual confunde o bot e a pessoa. Por isso a revisão humana.
- **Custo.** O FAQ aumenta o texto enviado em toda pergunta do jogo. Com 3 páginas, deve ser pouco
  perto do manual do 6: Siege; o validador vai mostrar os tokens.

## Decisões do usuário

1. **Respostas do autor em fórum entram?** Recomendação: o formato já aceita, mas o piloto usa só o
   FAQ da editora.
2. **Quando publicar o piloto?** Recomendação: depois de 2027-01-20.
3. **Checagem nova do eval** (item de FAQ inventado reprova). Recomendação: aprovar. Só afeta jogos
   com FAQ.

## Pronto quando

- o 6: Siege responde pelo FAQ, com a citação certa e o link;
- o eval aprova com os critérios de hoje e o resultado sem FAQ não piorou;
- os jogos sem FAQ continuam idênticos.
