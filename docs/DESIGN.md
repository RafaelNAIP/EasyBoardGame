# Design do RuleBot — decisões

Decidido em 2026-11-12. Mudanças aqui precisam de aprovação do dono do projeto.

## Decisões
| Tema | Decisão |
|---|---|
| Modo de cor | **Só escuro** (sem tema claro) |
| Estilo | **Tailwind + shadcn/ui** (componentes Radix copiados para `components/ui/`, editáveis) |
| Catálogo de componentes | **Storybook** com integração Vitest (stories = testes de interação) |
| Tipografia | **Inter** em tudo, via `next/font` (até o V2: a direção escolhida no V1 usa **Nunito**) |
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
- **Imagens:** "capa gerada" por jogo (cor do jogo + ícone + dados), sem arte de terceiros, até a
  decisão sobre capas com licença.

## Paleta base
| Nome | Hex |
|---|---|
| vanilla-custard | `#d0db97` |
| emerald | `#69b578` |
| fern | `#3a7d44` |
| dark-spruce | `#254d32` |
| shadow-grey | `#181d27` |

## Tokens semânticos (regra central)
Componentes **nunca** usam o nome da cor (`fern`, `#3a7d44`). Usam só os tokens
semânticos do shadcn/ui, definidos como variáveis CSS. A paleta preenche os tokens:

| Token | Cor | Uso |
|---|---|---|
| `--background` | shadow-grey | fundo da página |
| `--foreground` | `#f1f4e8` (branco-gelo) | texto principal (15,2 sobre o fundo; 8,6 sobre o card) |
| `--card` / `--popover` | dark-spruce | cards, balão do assistente |
| `--primary` | emerald | botão principal, links e destaques sobre o fundo |
| `--primary-foreground` | shadow-grey | texto sobre `--primary` |
| `--secondary` | fern | balão do usuário, botão secundário |
| `--secondary-foreground` | branco | texto sobre fern |
| `--accent` | vanilla-custard | citações `(Fonte: …)`, realces, hover do botão principal |
| `--accent-foreground` | shadow-grey | texto sobre vanilla |
| `--ring` | emerald | anel de foco |
| `--border` / `--input` | fern | bordas e campos (só como borda, não como texto) |
| `--muted-foreground` | `#b3bfa3` | texto secundário (8,8 sobre o fundo; 5,0 sobre o card) |
| `--destructive` | `#f87171` | mensagens de erro (6,1 sobre o fundo) |

Os valores vivem em `app/globals.css` e são conferidos por `tests/ui/theme.test.ts`
(paleta + todos os pares de contraste). Trocar uma cor sem passar no AA quebra o teste.

### Contraste medido (WCAG)
| Par | Razão | Uso permitido |
|---|---|---|
| vanilla sobre shadow-grey | 11,47 | qualquer texto |
| vanilla sobre dark-spruce | 6,52 | qualquer texto (citações dentro do balão) |
| emerald sobre shadow-grey | 6,82 | qualquer texto |
| shadow-grey sobre emerald | 6,82 | texto do botão principal |
| branco sobre fern | 5,00 | texto do balão do usuário / botão secundário |
| branco sobre dark-spruce | 9,61 | texto do balão do assistente |
| emerald sobre dark-spruce | **3,88** | ❌ texto normal; ok só para ícone/borda/texto grande |
| fern sobre shadow-grey | **3,37** | ❌ texto; ok só para borda e foco |
| vanilla sobre fern | **3,40** | ❌ texto normal |
| fern sobre dark-spruce | **1,92** | ❌ nem borda: campo dentro de card usa borda emerald (3,88) |

Links dentro de cards/balões usam `--accent` (vanilla), não emerald. Campos de texto têm fundo
`--muted`; dentro de um card (ex.: painel "Chave e modelo") a borda é `--primary`, não `--input`.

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
