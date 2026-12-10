# RuleBot — regras de trabalho

Roadmap: siga o [PLANO.md](PLANO.md) **em ordem, uma feature por vez**. Ao concluir um item,
marque `[x]` e detalhe ali o que foi feito, se útil.
Arquitetura e como rodar: [README.md](README.md).

## Fluxo obrigatório: testes primeiro (TDD)
1. **Escrever os testes antes de qualquer código da feature.**
2. **Rodar e ver falhar (vermelho)** contra o stub atual. Mostrar a saída da falha.
   Um teste que passa antes da implementação está errado: refazer o teste.
3. Só então implementar o mínimo para passar (verde), depois refatorar.
4. Rodar `npm test` e `npm run typecheck`; marcar o item no `PLANO.md`.

## Testes precisam conseguir quebrar
- Testar **comportamento observável** (entrada → saída/erro), não detalhes internos.
- Asserções exatas (`toEqual`, `toThrow(GameNotFoundError)`), nunca só `toBeDefined`/`toBeTruthy`.
- Cobrir caminho feliz, bordas e erros (vazio, inválido, inexistente, path traversal).
- Nunca mockar a unidade sob teste; fakes só para as portas (`MemoryManualStore`, mock do modelo).
- Para cada teste, pensar: "se a feature tivesse um bug típico, este teste falharia?" Se não, fortalecer.
- **Proibido** alterar ou enfraquecer um teste para fazê-lo passar. Se o teste estiver errado,
  explicar o motivo e pedir aprovação antes de mudar.

## Manuais (`manuais/<game-id>/`)
- Formato completo do `clean.md` e do `meta.json`: seção "Adicionar um board game" do README.
- **Todo `clean.md` começa com um "Glossário de símbolos"**: cada ícone do jogo (dados, recursos,
  cartas, tokens) com nome entre colchetes, descrição visual curta, significado e página.
  No texto, o ícone vira sempre o mesmo marcador `[nome]`. Nada de depender de imagem em runtime.
- Transcrição fiel e completa, preservando números de seção e `(p. N)`; nunca inventar página.

## UI (decisões em [docs/DESIGN.md](docs/DESIGN.md))
- Tema só escuro, Tailwind + shadcn/ui, Nunito, mobile first (direção "Mesa de jogo", Fase V).
- Componentes usam **só tokens semânticos** (`bg-primary`, `text-accent`…), nunca cor literal
  nem nome da paleta. É isso que permite o tema por jogo depois.
- Todo par texto/fundo novo precisa passar no WCAG AA (tabela no DESIGN.md).
- Componente novo: teste + story no Storybook escritos antes do componente (mesma regra de TDD).

## Git
- **Nunca dar `git push` sem perguntar antes e receber um "sim"**, a cada push (detalhes no PLANO.md).
- Manuais de editoras são só locais: não tirar `manuais/*` do `.gitignore` sem licença liberada.

## Notion (cópia do plano)
- O `PLANO.md` tem uma cópia no Notion do usuário: página **Projetos › easyboardgame › Web › PLANO**
  (a Fase D também em **Mobile › PLANO (Fase D)**). Mudou o `PLANO.md` no `main`: atualizar a
  cópia no mesmo turno, só os trechos que mudaram (`update_content`), e o commit citado no topo.
- Mudou uma decisão, a stack ou as pastas: atualizar também Decisões, Especificações ou
  Arquitetura da mesma frente. Sem acesso ao Notion na sessão: avisar o usuário que ficou pendente.

## Idioma no código
- **Comentários e docstrings em inglês** (`//`, `/** */`, `#` em YAML e CSS), em todo arquivo novo
  ou alterado. Vale para quem contribuir também (está no CONTRIBUTING.md).
- **Texto da tela nunca fica solto no componente**: vai em `messages/pt-BR.json` e `messages/en.json`
  (mesmas chaves nos dois; `tests/ui/messages.test.ts` e `tests/ui/no-hardcoded-text.test.ts` conferem)
  e entra com `useTranslations`/`getTranslations` da next-intl. Links internos usam o `Link` de
  `@/i18n/navigation` (põe o `/pt-BR` ou `/en`). Story em inglês: `parameters: { locale: "en" }`.
- Mensagens de erro da rota: `lib/llm/friendly-errors.ts`, uma versão por idioma (mesmas chaves).
- O bot responde no idioma da pergunta com **um system prompt só** (não criar prompt por idioma:
  quebra o cache); a frase de "não encontrado" fica em `NOT_FOUND_ANSWERS`.
- Ainda só em português: saída dos comandos `npm run …`. Nomes de teste (`it("…")`) também.
- Documentação (README, PLANO, CONTRIBUTING) em português; o `README.en.md` acompanha o `README.md`:
  mudou um, atualizar o outro.

## Outras regras
- `lib/core/` continua puro: sem React, Next ou SDK de LLM. I/O entra por portas (`lib/core/ports.ts`).
- SDK de provedor só em `lib/llm/provider.ts` e, para embeddings usados também por scripts,
  `lib/llm/embedding-provider.ts` (sem `server-only`, para o `tsx` conseguir importar). Escolha de
  implementações só em `lib/server/container.ts`.
- Nada volátil (data, ids, score) no system prompt nem no bloco do manual: quebra o prompt cache.
- Testes espelham a estrutura de `lib/` dentro de `tests/`.
