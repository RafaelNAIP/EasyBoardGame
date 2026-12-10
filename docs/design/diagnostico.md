# Fase V · V0 · Diagnóstico do visual (2026-12-09)

Capturas de todas as telas em [`v0/`](v0/), no celular (390 px) e no computador (1440 px), com o
modelo falso respondendo no chat. A bolinha "N" no canto é o indicador do modo de desenvolvimento do
Next e não aparece no site publicado.

| Tela | Celular | Computador |
|---|---|---|
| Catálogo | [01](v0/01-catalogo-celular.png) | [01](v0/01-catalogo-computador.png) |
| Chat vazio (sem chave) | [02](v0/02-chat-vazio-celular.png) | [02](v0/02-chat-vazio-computador.png) |
| Chat com resposta | [03](v0/03-chat-resposta-celular.png) | [03](v0/03-chat-resposta-computador.png) |
| Adicionar um jogo | [04](v0/04-tutorial-celular.png) | [04](v0/04-tutorial-computador.png) |
| Privacidade | [05](v0/05-privacidade-celular.png) | [05](v0/05-privacidade-computador.png) |
| Página que não existe | [06](v0/06-nao-encontrado-celular.png) | [06](v0/06-nao-encontrado-computador.png) |

## O que o usuário sente hoje
> "O que mais me incomoda é a simplicidade, das fontes, cores, não tem nenhuma animação. Pro MVP isso
> estava ótimo, mas quero tirar essa cara de que não foi dada a devida atenção para o design."

E o objetivo: **identidade própria** do EasyBoardGame, usando as referências como inspiração, não
como modelo para copiar.

## O que parece básico (por ordem de impacto)

1. **Nenhuma imagem.** Os cards do catálogo são só texto. É a maior diferença para todas as
   referências, onde a arte do jogo domina a tela.
2. **Uma cor de superfície para tudo.** O mesmo verde-escuro serve de card do catálogo, balão do chat,
   painel da chave e passo do tutorial. Sem variação, nada se destaca e não há hierarquia.
3. **Tipografia sem personalidade.** Inter em tudo, poucos tamanhos e pesos. A marca "EasyBoardGame"
   é só texto em duas cores. Nenhum título tem fonte de destaque.
4. **Zero movimento.** Sem efeito ao passar o mouse nos cards, sem transição entre telas, sem
   animação de entrada das mensagens.
5. **Catálogo vazio no computador.** Dois cards ocupam um terço da largura, e o resto da tela fica
   escura e parada. Não há abertura (hero) dizendo o que o site faz de um jeito visual.
6. **Chat sem identidade.** O bot não tem rosto (ícone, cor ou nome visual). Balão da pessoa e balão
   do bot têm quase o mesmo verde. O selo da fonte (`§2 · p. 2`), que é o diferencial do produto,
   aparece pequeno e discreto.
7. **Painel da chave pesado.** No chat vazio, o painel "Chave e modelo" ocupa a tela inteira no
   celular e esconde as sugestões de pergunta.
8. **Tutorial em parede.** Seis cards verdes iguais, um embaixo do outro; o bloco do prompt é texto
   cru em fonte monoespaçada.
9. **Cabeçalho fino e genérico.** No celular, "Adicionar um jogo" quebra em duas linhas.
10. **Página de erro genérica.** A página de endereço inexistente diz "Esse jogo não está no catálogo"
    mesmo quando o endereço não é de um jogo (ajuste de texto, fora da Fase V).

O que **já está bom** e fica: contraste AA testado, mobile first, Markdown nas respostas, selo de
citação, sugestões clicáveis e tokens semânticos (trocar o visual não exige reescrever componentes).

## O que as referências ensinam

| Referência | O que levar (a ideia, não o visual) |
|---|---|
| **Ludopedia** | Arte grande com o título por cima; um amarelo forte como cor de ação; marcadores coloridos antes de cada seção do menu; títulos de seção com sublinhado curto na cor de destaque |
| **BoardGameGeek** | Organização editorial: blocos com título, subtítulo e "ver tudo"; listas numeradas (ranking); muita informação sem bagunça |
| **Meeplestarter** | Cards com imagem, selos (pills) e números com ícone; uma cor de marca (roxo) aplicada com consistência |
| **Fextralife (Elden Ring)** | Atmosfera: fundo com a arte do jogo, títulos em serifa com versalete e filetes dourados, grade de botões por categoria. O visual muda com o jogo (ideia do V5, tema por jogo) |

**Em comum:** imagem domina, uma fonte de título com personalidade, uma cor de destaque forte,
seções bem marcadas e detalhes (selos, ícones, filetes) que dão acabamento.

## Um cuidado: imagens dos jogos
Capas e artes pertencem às editoras, como os manuais. Usar a capa no card exige a mesma licença ou
autorização já exigida para o manual (Fase A). Caminhos possíveis, para decidir no V1:
- arte própria e genérica (padrões, ícones de componentes, ilustrações do site);
- capa só para jogos com licença ou autorização, com um visual próprio para os demais;
- "capa gerada" por jogo: as cores do tema (V5) e o ícone do jogo, sem arte de terceiros.

## Para o V1 (direções a mostrar lado a lado)
Três caminhos de identidade, todos no tema escuro, para o usuário escolher ou misturar:
- **Compêndio de regras:** o site como um livro de regras bem editado. Serifa nos títulos, números de
  seção (`§`) como elemento visual (casa com as citações), filetes e detalhes dourados.
- **Mesa de jogo:** aconchegante e tátil. Tons quentes (madeira, feltro), ícones de componentes (dados,
  meeples, cartas) como ilustração, cantos arredondados e sombras suaves.
- **Arcade colorido:** vibrante e divertido. Cor forte por jogo, fonte de título arredondada e
  pesada, movimento mais marcado.

Cada direção vai ser aplicada à mesma tela (catálogo e chat no celular) como stories no Storybook.
