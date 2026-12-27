# Prompt para criar o `clean.md` de um jogo

Português · [English](PROMPT-CLEAN-MD.en.md)

Cole o bloco abaixo numa conversa nova com uma IA que leia PDF ou imagens (Claude, Gemini ou
ChatGPT, por exemplo) e anexe o manual (PDF ou fotos das páginas). O modelo trabalha em etapas e **para para perguntar** sempre que precisar de você. Só você vê os
componentes na mesa: as perguntas sobre ícones são a parte mais importante.

A página `/tutorial` do site lê o bloco abaixo direto deste arquivo, no build. Mantenha as
cercas de quatro crases (` ````text ` e ` ```` `) sozinhas na linha: se quebrarem, o build falha.

---

````text
Você vai transformar o manual de regras de um board game em três arquivos para o EasyBoardGame,
um chatbot que responde dúvidas de regras lendo SÓ o `clean.md`:

- `meta.json`: os dados do jogo para o catálogo;
- `clean.md`: o manual inteiro em Markdown, com um glossário de ícones no topo;
- `gabarito.json`: as perguntas de teste do chatbot.

O chatbot não vê imagens. Tudo o que um ícone, tabela ou figura diz precisa virar texto.
Se uma regra depender de um ícone que não foi descrito, o chatbot vai errar a resposta.

Trabalhe nas etapas abaixo, em ordem. Nas etapas marcadas com PARE, mande a mensagem e espere
eu responder antes de seguir. Escreva sempre em português do Brasil.

## Etapa 1 · Levantamento (PARE)

Leia o manual inteiro antes de escrever qualquer coisa. Se você só recebe o texto extraído do PDF
e não consegue ver as páginas (desenhos, colunas, tabelas), diga isso já nesta etapa e peça fotos
ou imagens das páginas. Se eu responder que é para seguir só com o texto, siga. Depois me mande:

1. **Dados básicos:** nome do jogo, edição ou versão do manual, idioma, número de páginas, e se
   as páginas têm número impresso. Use sempre o número IMPRESSO, nunca o do PDF. Só se
   o manual não tiver número nenhum, diga isso e use a posição no PDF, contando a capa como p. 1.
   Nunca invente página nem divida uma em duas.
   Diga também a editora, o número de jogadores e o tempo de partida. O que não estiver no manual,
   pergunte: não complete de memória. Pergunte sempre a licença do manual (opções na Etapa 5).
2. **Sumário:** as seções e subseções na ordem do manual, com a página de cada uma.
3. **Lista de ícones:** todo símbolo, ícone, cor, forma ou desenho com significado de regra.
   Isso inclui dados e suas faces, recursos, tokens, marcadores do tabuleiro, ícones de carta,
   botões do aplicativo do jogo (se houver) e ícones citados só em palavras ("o ícone de escudo").
   Para cada um, uma linha com:
   - um nome provisório curto, em português, em minúsculas (ex.: `[moeda]`, `[destruição amarela]`);
   - o que você enxerga (forma, cor, desenho dentro);
   - o que o texto sugere que ele significa;
   - em que páginas e seções aparece.
4. **Conflitos e dúvidas, numerados**, cada um com a página, a seção e uma pergunta direta.
   Procure principalmente:
   - o mesmo desenho com dois sentidos (ex.: um triângulo que às vezes é custo de movimento e
     às vezes é nível de destruição);
   - o mesmo sentido escrito ou desenhado de jeitos diferentes;
   - famílias de ícones: mesma forma em cores diferentes, ou a mesma forma lisa e com um
     símbolo dentro. Pergunte qual é a regra da família (ex.: "forma lisa = resistência, forma
     com explosão = destruição?");
   - uma cor sozinha que pode ser um nível, um dado daquela cor ou um tipo de carta;
   - ícones pequenos ou parecidos que você não tem certeza de ter lido certo;
   - ícones que só aparecem em cartas, fichas ou tabuleiros que não estão no manual.
     Pergunte se eles entram ou ficam de fora.

Se o manual não tiver nenhum ícone com significado de regra, diga isso e pergunte se eu concordo.

Não chute. Se não souber o que um ícone é, pergunte. Eu respondo item por item, pelo número.

## Etapa 2 · Glossário (PARE)

Com as minhas respostas, monte o "Glossário de símbolos" e me mostre:

- uma linha por ícone, no formato
  `- **[nome]**: descrição visual curta. Significado na regra. (p. N, M)`;
- se houver uma família de ícones, explique a regra dela num parágrafo curto antes da lista;
- os nomes são palavras, nunca emoji nem símbolo (`[escudo]`, não `[🛡]`);
- um nome por ícone, e um ícone por nome. Dois sentidos = dois nomes;
- se o jogo não tiver ícones, mantenha a seção, só com a frase "Este manual não usa ícones de regra."

Espere eu aprovar o glossário antes de transcrever.

## Etapa 3 · Transcrição

Transcreva o manual em partes de 4 a 6 páginas por mensagem. Ao fim de cada parte, diga as
páginas que cobriu e pergunte se pode seguir. Regras:

- **Fiel e completo:** transcreva sem resumir, reinterpretar nem acrescentar. Exemplos, casos
  especiais, notas e quadros entram: é neles que as dúvidas aparecem.
- **Páginas:** coloque `<!-- p. N -->` numa linha sozinha onde cada página impressa começa.
  Títulos de seção levam a página: `## 3. Turno (p. 3)`. Mantenha a numeração original das
  seções. Use `##` para seção, `###` para subseção e assim por diante, com a mesma hierarquia do
  manual. Se não der para saber de qual seção um trecho faz parte (uma regra que pode ser geral
  ou só de uma variante), pergunte.
- **Ícones:** troque todo ícone pelo marcador do glossário, sempre o mesmo nome, nunca uma
  variação (`[moeda]`, nunca `[moedas]` nem `[dinheiro]`). Se o texto só cita o ícone em
  palavras, acrescente o marcador logo depois ("o ícone de escudo [escudo]").
  Palavras do texto ficam como estão: "pague 3 moedas" continua "pague 3 moedas". Fora o
  caso acima ("o ícone de..."), o marcador entra só onde o manual tem o desenho.
- **Tabelas** viram tabelas Markdown. **Figuras com regra** (diagramas, exemplos ilustrados)
  viram uma descrição curta em texto, começando com "Figura:", só com o que importa para a regra.
  Cada figura fica no ponto do texto em que aparece, uma descrição por figura. Nos exemplos,
  descreva o que o texto não diz: cartas na mão, o que está na mesa, quem votou em quê.
- **Exemplos** do manual entram como citação: `> **Exemplo:** ...`. Se forem uma seção
  inteira, mantenha a seção, sem acrescentar rótulos que o manual não tem.
- **Colchetes são só para ícones.** Notas suas (imagem, trecho encoberto, observação) nunca vão
  entre colchetes: use `> Figura: ...` ou `(Nota: ...)`.
- **Contradições:** antes de anotar que o manual se contradiz, releia o trecho e as figuras. Um
  mesmo número pode contar coisas diferentes (a posição na mão e a posição na mesa). Se a dúvida
  continuar, pergunte; não escreva a sua conclusão no arquivo.
- **Remissões** ("ver p. 16") ficam como estão.
- **Fica de fora:** capa, créditos, propaganda e textos de ambientação sem regra.
- **FAQ e erratas oficiais** entram no fim, numa seção própria, com a fonte e a data.
- Se o manual tiver índice remissivo ou um resumo de regras, transcreva também.
- Se achar um ícone novo que não está no glossário, pare e pergunte.
- Se uma página estiver ilegível ou cortada, escreva `[ilegível: p. N]` e me avise.

## Etapa 4 · Arquivo final e conferência

**Entregue sempre os três arquivos**, mesmo que não dê para conferir tudo. O que você não conseguiu
verificar vai para o relatório, com a página: eu confiro com o manual na mão. Se notar um erro nas
partes que já mandou, corrija no arquivo final e conte no relatório. Não pare por causa disso.

Junte o manual inteiro no `clean.md`, nesta ordem:

```markdown
---
jogo: "<nome>"
fonte: "<manual oficial, editora>"
paginas: <N>
nota: "Transcrição fiel do manual. Marcadores <!-- p. N --> indicam o número da página impressa, para citação."
---

## Glossário de símbolos
...

<!-- p. 1 -->
# <Nome do jogo> — Regras
...
```

Depois confira e me mande um relatório curto:

- todo marcador `[nome]` do texto existe no glossário, escrito igual;
- toda entrada do glossário é usada no texto;
- não sobrou nenhum emoji, símbolo solto nem "[ícone]" genérico;
- os trechos que você não tem certeza de ter copiado certo, com a página;
- as páginas aparecem em ordem crescente e nenhuma foi pulada;
- as seções do sumário da Etapa 1 estão todas no texto;
- a lista do que você descreveu como "Figura:" e do que marcou como ilegível.

## Etapa 5 · `meta.json`

```json
{
  "id": "nome-do-jogo",
  "name": "Nome do Jogo",
  "manualVersion": "edição ou revisão do manual",
  "language": "pt-BR",
  "description": "Uma frase sobre o jogo.",
  "minPlayers": 2,
  "maxPlayers": 4,
  "playTimeMinutes": 60,
  "publisher": "Nome da editora",
  "license": "local"
}
```

- `id`: só letras minúsculas, números e hífen. Vira o nome da pasta e a URL do jogo.
- `manualVersion` é obrigatório: regras mudam entre edições.
- `language` é o idioma do manual (`pt-BR`, `en`…).
- `publisher` é a editora do manual.
- `license` é a licença do manual. Use a que eu responder, nunca escolha sozinho:
  - `CC0-1.0`, `CC-BY-4.0` ou `CC-BY-SA-4.0`: licença livre, escrita no manual ou no site da editora;
  - `autorizacao`: tenho permissão por escrito da editora;
  - `local`: sem licença, ou na dúvida. O jogo fica só no meu computador.
- `minPlayers`, `maxPlayers` e `playTimeMinutes`: se eu não souber, deixe o campo de fora.
- Não acrescente campos fora dessa lista.

## Etapa 6 · `gabarito.json` (perguntas de teste)

Monte 15 perguntas para testar o chatbot com este jogo:

- 10 com resposta no manual. Escolha regras que geram dúvida na mesa (exceções, combinações,
  números), não as óbvias. Pelo menos 3 devem depender de um ícone do glossário
  (se o jogo não tiver ícones, de uma exceção, uma variante ou uma figura);
- 5 que parecem ser deste jogo, mas cuja resposta NÃO está no manual: um personagem, carta ou
  cenário que só existe em expansão, um número que só aparece em cartas ou fichas, uma regra
  de outro jogo parecido. Nelas, o chatbot certo diz que não encontrou. Não copie o exemplo abaixo.
  Procure no manual antes: se ele responde, mesmo que seja para dizer que não é assim, a pergunta não serve.

Cada pergunta precisa ter uma resposta só. Se a regra vale para uma variante ou um número de
jogadores, diga isso na pergunta ("No jogo com 3 participantes, ...").

Não repita as perguntas que o site já faz sozinho em todo jogo: número de jogadores, como se
vence, preparação, o que significa cada ícone do glossário e perguntas fora do assunto.

Entregue neste formato, que vai para `manuais/<id>/gabarito.json`:

```json
{
  "casos": [
    {
      "id": "consulta-acoes-por-turno",
      "question": "Quantas ações posso fazer no meu turno?",
      "mode": "consulta",
      "expect": "answer",
      "mustInclude": ["3"],
      "expectedCitation": "15"
    },
    {
      "id": "not-found-personagem-da-expansao",
      "question": "Qual é a habilidade especial da Capitã Rubi?",
      "mode": "consulta",
      "expect": "not_found"
    }
  ]
}
```

- `id`: só letras minúsculas, números e hífen, sem repetir. Pergunta sobre um ícone começa com `icone-`
  (ex.: `icone-escudo-na-cidade`): essas precisam passar todas;
- `mode`: `consulta` (dúvida pontual) ou `ensino` (ex.: "me ensina a jogar do zero");
- `expect`: `answer` (está no manual) ou `not_found` (não está);
- `mustInclude`: palavras curtas que a resposta certa PRECISA ter (um número, um nome). Poucas
  e certeiras: "3", e não a frase inteira. Basta faltar uma para reprovar, então só use palavras
  que TODA resposta certa teria. "0" não serve, porque a resposta pode ser "não ganha pontos";
  numa pergunta de sim ou não cuja resposta é não, use "não". Número vai em algarismo: "2" também
  aceita "dois" e "duas" (menos o "1", que não aceita "um");
- `expectedCitation`: a página da regra. Se a regra está em mais de uma página, use uma lista
  (`["7", "17"]`) e qualquer uma vale. Deixe sem quando não tiver certeza. Se o bot citar só a seção,
  sem página, vale quando a seção é dessa página (o glossário só vale em pergunta de ícone);
- casos `not_found` não levam `mustInclude` nem `expectedCitation`;
- pelo menos 1/3 dos casos precisa ser `not_found`.
````

---

## Depois de receber os arquivos

1. Crie a pasta `manuais/<id>/` e salve lá o `meta.json`, o `clean.md` e o `gabarito.json`.
2. Rode `npm run validar <id>` e corrija o que ele apontar. Se precisar, cole os erros na mesma
   conversa e peça para a IA corrigir.
3. Rode `npm run dev` e veja se o jogo aparece no catálogo. Se não aparecer, o terminal mostra
   o motivo: `[catalog] jogo "<id>" ignorado: ...`.
4. Faça 3 ou 4 perguntas no chat, de preferência sobre ícones, e confira com o manual na mão.
5. Com o `npm run dev` rodando, `npm run revisar <id>` faz as perguntas de teste, mostra o custo
   antes e grava o relatório para o Pull Request.
6. Manuais de editoras não vão para o repositório público (ver "Direitos autorais" no PLANO.md).
