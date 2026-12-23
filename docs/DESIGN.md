# Design do RuleBot — decisões

Decidido em 2026-11-12. Mudanças aqui precisam de aprovação do dono do projeto.

## Decisões
| Tema | Decisão |
|---|---|
| Modo de cor | **Só escuro** (sem tema claro) |
| Estilo | **Tailwind + shadcn/ui** (componentes Radix copiados para `components/ui/`, editáveis) |
| Catálogo de componentes | **Storybook** com integração Vitest (stories = testes de interação) |
| Tipografia | **Nunito** em tudo, via `next/font` (Fase V · V2, 2026-12-09; antes era Inter) |
| Layout | **Mobile first** (o uso típico é o celular na mesa de jogo) |
| Acessibilidade | Contraste **WCAG AA**: texto ≥ 4,5:1, texto grande e bordas/foco ≥ 3:1 |
| Marca (UI) | **EasyBoardGame**. O código, o repositório e os docs técnicos continuam "RuleBot" |
| Responsivo | Celular (base), tablet (`md`, ≥ 768px) e desktop (`lg`, ≥ 1024px) |
| Chat no celular | **Tela cheia**: cabeçalho fino no topo, mensagens rolando, campo de pergunta fixo embaixo |
| Respostas | **Markdown renderizado** (negrito, itálico, listas, tabelas); HTML cru é ignorado |
| Citações | **Selo inline** em `--accent`: `(Fonte: 3. Turno, 3.1 Comprar, p. 3)` vira `§3.1 · p. 3`; texto completo no `title`/leitor de tela |
| Chat vazio | **Sugestões clicáveis** ("Me ensina a jogar do zero", "Como funciona um turno?", "Como se vence?"); um toque envia |
| Testes de componente | Vitest + Testing Library (jsdom) rodando as **próprias stories** (`composeStories`); sem navegador real |

## Direção visual (Fase V · V1, escolhida em 2026-12-09): **B · Mesa de jogo**
Escolhida pelo usuário entre três propostas (capturas em `docs/design/v1/`; diagnóstico em
`docs/design/diagnostico.md`). Os valores finais foram aprovados no V2 (2026-12-10) e são a paleta base abaixo.
- **Clima:** aconchegante e tátil, como uma mesa de jogo. Continua só escuro.
- **Superfícies:** fundo de **tampo de madeira** escuro (nogueira) com veios sutis; cards em madeira
  mais clara, como peças sobre a mesa; a resposta do bot num cartão creme, como uma carta do jogo.
  (O fundo de feltro verde da proposta foi trocado em 2026-12-09: competia com a madeira. Comparação
  em `docs/design/v2/fundos.png`.)
- **Cores de destaque:** as cores dos meeples (laranja como ação principal, vermelho, azul, verde).
- **Formas:** cantos bem arredondados e "sombra de peça" (uma borda inferior sólida que dá espessura).
- **Tipografia:** Nunito (redonda), pesos fortes nos títulos.
- **Movimento:** card levanta e inclina de leve ao passar o mouse, dados balançam, mensagens entram
  deslizando; tudo desligado com `prefers-reduced-motion`.
- **Imagens:** "capa gerada" por jogo: degradê com 1 a 3 cores tiradas do manual (`coverColors` no
  `meta.json`, só `#rrggbb`), sem arte de terceiros. Sem ícone por enquanto (decidido em 2026-12-09;
  ícone fica para outra versão). Sem `coverColors`, a capa usa as cores do tema.

## Paleta base (Mesa de jogo, aprovada no V2 em 2026-12-10)
| Nome | Hex |
|---|---|
| tampo | `#1c140f` |
| tampo claro | `#2a1f17` |
| madeira | `#4a3426` |
| madeira clara | `#9c7650` |
| creme | `#f7eedd` |
| areia | `#d7c6a8` |
| laranja (meeple) | `#f2a541` |
| azul (meeple) | `#5aa2d6` |
| amarelo (meeple) | `#ffc857` |
| tinta | `#2b1f17` |
| marinho | `#0c1d2a` |

## Telas (Fase V · V3 a V5, escolhidas em 2026-12-10)
Cada tela foi escolhida pelo usuário entre propostas no Storybook (`Propostas/…`). As capturas estão
em `docs/design/v3/`, `v4/` e `v5/`.

| Tela | Escolha | Como ficou |
|---|---|---|
| Catálogo | Caixas na prateleira | Capa grande com o nome impresso, duas por linha no celular. No celular aparecem só jogadores e tempo; descrição e idioma do manual aparecem a partir do tablet |
| Chat | Fichas de regra | Cada pergunta e cada resposta numa ficha, com a capa do jogo no topo. A citação fica no meio do texto |
| Painel da chave | Ficha compacta | Um card só, com a mesma lombada das respostas e a explicação sempre à vista. Os modelos aparecem como tabela de preços, com rádios de verdade sobre a barra de provedores |
| Erros | Aviso na mesa | O erro do chat aparece acima do campo, e os erros de chave abrem o painel. A página "não encontrado" mostra os jogos do catálogo |
| Cabeçalho | Gaveta no celular | No celular: marca, conta e "Mais opções" ("Adicionar um jogo" e idioma ficam na gaveta). No computador, a barra inteira |
| Favoritos | Estrela no canto da capa | O rótulo é sempre "Favoritar <jogo>", e `aria-pressed` diz se está marcado. "Seus favoritos" fica no topo do catálogo e já chega com a página. Sem conta, a estrela abre a escolha de como entrar |
| Sua conta | Fichas, uma por assunto | Mostra o que o site guarda (nome, e-mail, se há foto e quantos favoritos), "Sair" e "Excluir minha conta". A exclusão pede confirmação, com o foco na opção segura. No cabeçalho aparece só a inicial do nome, nunca a foto nem o e-mail |
| Ícone do site | Dado (versão 1) | Dado laranja (ícone "Dices" do lucide) |
| Carregamento | Versão 2, com o dado | O dado pula com "Abrindo o manual…" ou "Arrumando a mesa…". Fica parado com movimento reduzido |
| Compartilhamento | Versão 2, com o dado | Uma ficha de regra com a página citada, no idioma da página (1200×630) |

## Tokens semânticos (regra central)
Componentes **nunca** usam o nome da cor (`madeira`, `#3a2a1f`). Usam só os tokens
semânticos do shadcn/ui, definidos como variáveis CSS. A paleta preenche os tokens:

| Token | Cor | Uso |
|---|---|---|
| `--background` | tampo | fundo da página (com veios de madeira no `body`) |
| `--foreground` | creme | texto principal |
| `--card` / `--popover` | madeira | cards, balão do assistente, painel da chave |
| `--muted` | tampo claro | campos de texto e superfícies discretas |
| `--muted-foreground` | areia | texto secundário |
| `--primary` | laranja | botão principal, links e destaques (fundo e card) |
| `--primary-foreground` | tinta | texto sobre `--primary` |
| `--secondary` | azul | balão do usuário, botão secundário |
| `--secondary-foreground` | marinho | texto sobre o azul |
| `--accent` | amarelo | citações `§ · p.`, ícones dos cards, realces |
| `--accent-foreground` | tinta | texto sobre o amarelo |
| `--ring` | laranja | anel de foco |
| `--border` / `--input` | madeira clara | bordas e campos (só como borda, não como texto) |
| `--destructive` | `#ff8a80` | mensagens de erro |

Outros fundamentos: `--radius: 1rem`; `--shadow-piece` e `--shadow-piece-raised` (a "sombra de
peça", classes `shadow-piece` e `shadow-piece-raised`); animação `animate-piece-in`; tudo que se
move para com `prefers-reduced-motion`.

Os valores vivem em `app/globals.css` e são conferidos por `tests/ui/theme.test.ts`
(paleta + todos os pares de contraste). Trocar uma cor sem passar no AA quebra o teste.
Para experimentar valores: Storybook › "Propostas/V2 · Painel de ajuste" (mostra o CSS e o contraste).

### Contraste medido (WCAG)
| Par | Razão | Uso permitido |
|---|---|---|
| creme sobre tampo | 15,76 | qualquer texto |
| creme sobre madeira | 10,07 | qualquer texto |
| creme sobre tampo claro | 13,95 | texto dos campos |
| areia sobre tampo / madeira / tampo claro | 10,84 / 6,92 / 9,59 | texto secundário, placeholder |
| laranja sobre tampo / madeira | 8,85 / 5,65 | links e destaques |
| tinta sobre laranja | 7,81 | texto do botão principal |
| marinho sobre azul | 6,18 | texto do balão do usuário |
| amarelo sobre tampo / madeira | 11,81 / 7,54 | citações, ícones |
| tinta sobre amarelo | 10,41 | texto sobre realce |
| `#ff8a80` sobre tampo / madeira | 7,96 / 5,08 | mensagens de erro |
| madeira clara sobre tampo | **4,43** | ❌ texto; ok para borda e campo |
| madeira clara sobre madeira | **2,83** | ❌ texto e campo; só borda decorativa (campo dentro de card usa borda laranja) |

## Tema por jogo (Fase V · V5, 2026-12-10)
- O campo opcional `theme` do `meta.json` aceita qualquer parte dos 19 tokens de cor, só em
  `#rrggbb`. Um token desconhecido invalida o `meta.json`.
- Só a página do chat de cada jogo usa o tema, como variáveis CSS no container. O catálogo continua
  em madeira e nenhum componente muda.
- O catálogo confere os 22 pares de contraste do tema base. Se algum falhar, o jogo fica sem tema e
  o log mostra os pares.
- **Jogo de Exemplo: "Madeira com verde"**: a madeira de sempre, com verde-claro `#7fcf9a` no lugar
  do laranja.
- **6: Siege: "Azul-noite tático"**: mesa `#0d1620` e fichas `#1c2b3d` azul-escuras, com o laranja
  do manual `#e8862c`. Este tema fica só local, porque o manual não vai para o git.

## Componentes padrão (MVP)
Button, Card (do catálogo), ChatBubble (usuário/assistente), Citation, ChatInput,
GameGrid (grid responsivo do catálogo), EmptyState/ErrorState.
Cada componente tem story no Storybook e teste escrito **antes** do componente (ver CLAUDE.md).

## App Android (Fase D, decidido em 2026-12-08)

- **Kotlin + Jetpack Compose**, mínimo **Android 8 (API 26)**. Código no repositório próprio
  [EasyBoardGame-Android](https://github.com/RafaelNAIP/EasyBoardGame-Android) (separado em
  2026-12-09); distribuição por APK no GitHub Releases.
- Mesmo servidor do site: o manual nunca vai para o aparelho. O app usa `GET /api/jogos` e o
  `/api/chat` de sempre, com a chave no cabeçalho `x-llm-key`.
- A chave fica só no aparelho, cifrada pelo Android Keystore.
- Mesmo tema escuro e os mesmos tokens semânticos deste documento, com contraste AA.
- Login e favoritos do app entram depois da Fase C.
- **Sem app iOS (decidido em 2026-12-09).** Compilar iOS nativo exige Mac, e instalar fora do próprio
  Mac exige a conta paga da Apple (US$ 99 por ano). Não há Mac e o custo não cabe num projeto
  pessoal. No iPhone, o site já funciona como web app. O APK é para uso próprio, sem loja.
