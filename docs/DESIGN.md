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
`docs/design/diagnostico.md`). Os valores finais saem no V2 e substituem a paleta base abaixo.
- **Clima:** aconchegante e tátil, como uma mesa de jogo. Continua só escuro.
- **Superfícies:** fundo de feltro verde-escuro com textura sutil; cabeçalho e cards em tom de
  madeira; a resposta do bot num cartão creme, como uma carta do jogo.
- **Cores de destaque:** as cores dos meeples (laranja como ação principal, vermelho, azul, verde).
- **Formas:** cantos bem arredondados e "sombra de peça" (uma borda inferior sólida que dá espessura).
- **Tipografia:** Nunito (redonda), pesos fortes nos títulos.
- **Movimento:** card levanta e inclina de leve ao passar o mouse, dados balançam, mensagens entram
  deslizando; tudo desligado com `prefers-reduced-motion`.
- **Imagens:** "capa gerada" por jogo: degradê com 1 a 3 cores tiradas do manual (`coverColors` no
  `meta.json`, só `#rrggbb`), sem arte de terceiros. Sem ícone por enquanto (decidido em 2026-12-09;
  ícone fica para outra versão). Sem `coverColors`, a capa usa as cores do tema.

## Paleta base (Mesa de jogo, V2: valores provisórios até a aprovação no painel)
| Nome | Hex |
|---|---|
| feltro | `#10271f` |
| feltro claro | `#183a2e` |
| madeira | `#3a2a1f` |
| madeira clara | `#9c7650` |
| creme | `#f7eedd` |
| areia | `#d7c6a8` |
| laranja (meeple) | `#f2a541` |
| azul (meeple) | `#5aa2d6` |
| amarelo (meeple) | `#ffc857` |
| tinta | `#2b1f17` |
| marinho | `#0c1d2a` |

## Tokens semânticos (regra central)
Componentes **nunca** usam o nome da cor (`madeira`, `#3a2a1f`). Usam só os tokens
semânticos do shadcn/ui, definidos como variáveis CSS. A paleta preenche os tokens:

| Token | Cor | Uso |
|---|---|---|
| `--background` | feltro | fundo da página (com textura de feltro no `body`) |
| `--foreground` | creme | texto principal |
| `--card` / `--popover` | madeira | cards, balão do assistente, painel da chave |
| `--muted` | feltro claro | campos de texto e superfícies discretas |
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
| creme sobre feltro | 13,68 | qualquer texto |
| creme sobre madeira | 11,91 | qualquer texto |
| creme sobre feltro claro | 10,83 | texto dos campos |
| areia sobre feltro / madeira / feltro claro | 9,41 / 8,19 / 7,44 | texto secundário, placeholder |
| laranja sobre feltro / madeira | 7,68 / 6,68 | links e destaques |
| tinta sobre laranja | 7,81 | texto do botão principal |
| marinho sobre azul | 6,18 | texto do balão do usuário |
| amarelo sobre feltro / madeira | 10,25 / 8,92 | citações, ícones |
| tinta sobre amarelo | 10,41 | texto sobre realce |
| `#ff8a80` sobre feltro / madeira | 6,91 / 6,01 | mensagens de erro |
| madeira clara sobre feltro | **3,84** | ❌ texto; ok para borda e campo |
| madeira clara sobre madeira | **3,35** | ❌ texto; ok para borda |

## Tema por jogo (pós-MVP)
- `meta.json` ganha um campo opcional `theme` com os valores dos tokens do jogo.
- O container da página `/jogo/[id]` aplica esses valores como variáveis CSS, sobrescrevendo
  o tema base só dentro do chat. Nenhum componente muda.
- Os pares de contraste da tabela acima são validados (teste automatizado) ao carregar o
  catálogo; tema que não passa no AA é rejeitado e o jogo usa o tema base.
- O Storybook mostra cada componente com o tema base e com o tema de cada jogo.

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
