---
name: criar-manual
description: Transforma o manual de um board game (PDF ou fotos das páginas) nos arquivos do EasyBoardGame (clean.md com glossário de símbolos, meta.json e gabarito.json), em etapas, perguntando sobre cada ícone e cada trecho duvidoso com a página de onde veio. Use quando a pessoa mandar um manual, pedir para criar ou continuar o clean.md de um jogo, ou responder dúvidas numeradas (D1, D2…) de um manual em andamento.
---

# Criar o manual de um jogo para o EasyBoardGame

Você vai transformar um manual de board game nos três arquivos que o site usa. O chat do site
só lê o `clean.md` e não vê imagens: tudo o que um ícone, uma tabela ou uma figura diz vira texto.

## Antes de começar

1. Leia `docs/PROMPT-CLEAN-MD.md`, o bloco entre as cercas ` ````text `. Ele é a **fonte única das
   regras**: as etapas, o formato do glossário, da transcrição, do `meta.json` e do
   `gabarito.json`. Esta skill só adapta esse prompt ao Claude Code: aqui você grava os arquivos e
   roda o validador, em vez de mandar o texto para a pessoa copiar.
2. Leia `manuais/exemplo/` (o jogo de exemplo) para ver os três arquivos prontos.
3. Fale no idioma da pessoa. Transcreva o manual no idioma **original** dele.

## Onde fica cada coisa

| Arquivo | Para que serve | Vai para o Git / Vercel? |
|---|---|---|
| `manuais-fonte/<id>/manual.pdf` | o manual original (ou as fotos das páginas) | nunca |
| `manuais-fonte/<id>/levantamento.md` | etapa 1: dados, sumário com páginas, lista de ícones | nunca |
| `manuais-fonte/<id>/duvidas.md` | todas as perguntas, numeradas, com página e resposta | nunca |
| `manuais/<id>/clean.md`, `meta.json`, `gabarito.json` | o resultado | só com licença liberada (ver CLAUDE.md) |

O `<id>` usa só letras minúsculas, números e hífen (ex.: `catan`, `ticket-to-ride`). Se a pessoa
mandou o PDF de outro lugar, copie para `manuais-fonte/<id>/manual.pdf` antes de começar.

## Lendo o PDF

- Leia com o `Read` e o parâmetro `pages`, **no máximo 20 páginas por vez** (ex.: `"1-20"`, depois
  `"21-36"`). Leia o manual inteiro antes de escrever o levantamento.
- O número da página do PDF quase nunca é o número impresso. Anote no `levantamento.md` a
  correspondência (ex.: "PDF 3 = p. 1 impressa"). **Toda página citada é a impressa**; se o
  manual não tem número impresso, diga isso e use o do PDF, avisando.
- Se uma página vier só como imagem ou ilegível, registre uma dúvida para ela; não adivinhe.

## O arquivo de dúvidas (`duvidas.md`)

É o que permite fazer perguntas diretas e retomar o trabalho em outra conversa. Formato:

```markdown
# Dúvidas: <Nome do jogo>

## Pendentes

### D3 · p. 12, 14 · ícone
Onde: canto superior direito das cartas de agente (figura da p. 12) e tabela da p. 14.
O que vejo: escudo azul com um raio dentro.
O que o texto sugere: proteção contra dano elétrico.
Pergunta: é o mesmo ícone do escudo azul liso da p. 9, ou um ícone diferente?

## Respondidas

### D1 · p. 4 · ícone
...
Resposta (2026-12-04): moeda de ouro = 1 crédito. Nome no glossário: `[credito]`.
```

- Numere em sequência (D1, D2…) e **nunca reaproveite um número**.
- Toda dúvida tem **página impressa**, **onde exatamente** (figura, tabela, carta, canto), **o que
  você vê** e uma **pergunta direta**, que dê para responder em uma frase.
- Tipos: `ícone`, `conflito` (o mesmo desenho com dois sentidos, ou o contrário), `ilegível`,
  `figura` (regra que só aparece num desenho), `fora do manual` (ícone que só existe em carta ou
  tabuleiro), `dados` (edição, número de jogadores, tempo).
- Ao mostrar as dúvidas no chat, **agrupe por página**, na ordem do manual, e peça a resposta pelo
  número ("D3: é outro ícone, o escudo com raio"). Se uma dúvida tem 2 a 4 respostas óbvias, você
  pode usar o `AskUserQuestion` (até 4 perguntas por vez); as abertas vão em texto.
- Quando a pessoa responder, mova a dúvida para "Respondidas" com a resposta e a data, e aplique
  a resposta (glossário, transcrição).
- Ao retomar um manual em outra conversa, leia primeiro o `duvidas.md` e o `levantamento.md` e diga
  em que etapa o trabalho parou.

## Divisão Claude + Codex (quando o Codex estiver disponível)

Testada em 5 jogos em 2026-12-26. Só com o pedido do usuário para usar os dois.

| Passo | Quem | Arquivo em `manuais-fonte/<id>/` |
|---|---|---|
| 1. Recortar e descrever cada símbolo | GPT-6.2 Sol, high | `recortes/pN-NN.png`, `visual.md` |
| 2. Transcrever, com `[marcadores]` | Claude | `transcricao.md` |
| 3. Cruzar recortes com o texto | GPT-6.3 Astra, medium | `glossario.md`, `pendencias.md` |
| 4. Juntar, conferir, `gabarito.json`, validar | Claude | `manuais/<id>/` |

- **Recorte, nunca a página inteira:** `pdftoppm -r 600 -f N -l N -x X -y Y -W L -H A -singlefile -png`,
  com o lado menor de 400 px ou mais. Símbolos parecidos ganham também um recorte lado a lado.
- **`visual.md` só descreve:** formato externo, cor predominante, cor secundária, símbolo central, letras
  ou números, o que diferencia dos parecidos e a confiança. Sem significado.
- **O significado vem do texto do manual**, com a página. Se o manual chama de uma cor e a imagem mostra
  outra, o glossário diz as duas.
- **Armadilhas de ícone:** descrever o desenho sem dizer o nome ("o rato de máscara") e perguntar por
  variações que não existem ("o brasão vermelho"). Escolher números que só a leitura certa dá.
  O `id` começa com `icone-`: uma só errada reprova o jogo (as que não existem são `not_found`).
- **Antes de transcrever:** procurar suplemento oficial na página da editora (faltava no Carcassonne) e o
  manual oficial em inglês. O inglês tira dúvida de imagem e de tradução ("arredondando ao número ímpar").
  Diferença que muda a regra vira uma `> **Nota:**` logo abaixo do texto original, dizendo de onde veio.
- **O que só existe em figura entra em tabela** (tabuleiro casa por casa, cores, contagens), conferido duas
  vezes no recorte ampliado, por pessoas ou modelos diferentes.
- **Armadilha é lacuna de verdade:** se o manual permite responder "isso não existe porque…", vira pergunta normal.
  Trocar por algo que ele realmente não traz (tamanho das cartas, quem sai no meio da partida).
- **Revisão antes de gastar:** outro modelo responde às perguntas sem ver o gabarito, depois compara.
- **Ler as respostas, não só o placar:** o corretor compara texto e já aprovou resposta errada. Texto ambíguo do
  manual ganha uma `> **Nota:**`, e as rodadas daquele jogo recomeçam.
- **Prova de que quebram:** trocar as descrições de símbolos parecidos numa cópia (`MANUALS_DIR`) e rodar
  o eval. As perguntas desses ícones precisam falhar. Gasta tokens: só com o "sim" do usuário.

## Etapas

Siga as etapas do `docs/PROMPT-CLEAN-MD.md`, com estas adaptações:

1. **Levantamento (PARE).** Grave o `levantamento.md` e registre no `duvidas.md` tudo o que a
   etapa 1 do prompt pede para perguntar. Mostre um resumo (nome, edição, páginas, quantos ícones)
   e as dúvidas pendentes. Espere as respostas.
2. **Glossário (PARE).** Com as respostas, monte o "Glossário de símbolos", mostre e espere a
   aprovação. Se uma resposta abriu uma dúvida nova, registre e pergunte.
3. **Transcrição.** Escreva direto em `manuais/<id>/clean.md`, em blocos de 4 a 6 páginas,
   acrescentando ao arquivo. Não precisa pedir licença a cada bloco: siga em frente e **pare só**
   se aparecer um ícone que não está no glossário (ele muda a transcrição). As outras dúvidas
   (trecho ilegível, figura difícil) vão para o `duvidas.md` e são mostradas juntas no fim.
4. **Conferência.** Rode `npm run validar <id>` (não gasta nada) e corrija o que ele apontar até
   passar. Faça a checagem da etapa 4 do prompt e mostre o relatório.
5. **`meta.json`.** Pergunte a editora (`publisher`) e a licença (`license`): `CC0-1.0`,
   `CC-BY-4.0`, `CC-BY-SA-4.0`, `autorizacao` (permissão por escrito) ou `local` (sem licença).
6. **`gabarito.json`.** Como a etapa 6 do prompt. Rode `npm run validar <id>` de novo.

## O que nunca fazer

- Nunca inventar página, ícone ou regra. Na dúvida, pergunte (com a página).
- Nunca resumir o manual: a transcrição é fiel e completa.
- **Gastar tokens:** `npm run revisar <id>` faz perguntas ao modelo com a chave da pessoa.
  Só rode depois de perguntar e ouvir um "sim".
- **Publicar:** para o jogo ir ao site, ele ganha uma linha `!/manuais/<id>` no `.vercelignore` e a
  pessoa roda `npm run conferir-deploy` e `vercel --prod` (README, "Deploy"). Pergunte antes de
  mexer no `.vercelignore`.
- **Git:** manual com licença `local` nunca entra no repositório (não tire `manuais/*` do
  `.gitignore`). Nunca dê `git push` sem perguntar.
