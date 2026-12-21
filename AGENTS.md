# EasyBoardGame (RuleBot): instruções para o Codex e outros agentes

**Leia o [CLAUDE.md](CLAUDE.md) antes de qualquer tarefa.** As regras de lá (testes primeiro,
arquitetura, tela, manuais, idioma) valem para todo agente. Este arquivo só acrescenta como
entregar o trabalho. Roadmap: [PLANO.md](PLANO.md). Comandos: [README.md](README.md).

## Papéis
- O dono do projeto escolhe a tarefa e autoriza push, merge, deploy e gastos.
- O Codex programa e entrega **por Pull Request**. O Claude revisa cada PR.

## Onde trabalhar
- Numa pasta separada (`git worktree`), nunca na pasta principal, que pode estar em uso por outro agente.
- Branch `codex/<tema>`, criada do `origin/main` atualizado. Uma tarefa por PR.
- Nunca commit ou push direto no `main`, nem `push --force` numa branch em revisão.
- Não mexer nas branches e worktrees `claude/*`.
- Os manuais das editoras e os gabaritos deles só existem na pasta principal (`manuais/`, ignorados pelo
  Git). Se a tarefa precisar, copiar para a sua pasta, só para uso local. Mudança neles é entregue como
  arquivo local, nunca no PR, e o PR não leva trechos desses manuais.

## Só com o "sim" do dono (cada "sim" vale uma vez)
- `git push` (o pedido pode cobrir também a abertura do PR), merge e deploy.
- Gastar tokens: `npm run eval`, `npm run revisar` ou chamadas a um modelo de verdade.
- Escrever no banco de produção: migrações, convites, qualquer dado.
- Mudar um teste ou critério existente, o `docs/DESIGN.md` ou uma escolha visual.
- Mudar o system prompt, o `answer_style` ou o modo `rag` enquanto houver experimento rodando
  (`docs/experiments/`).
- Instalar dependência nova.

## Nunca
- Abrir, copiar ou mostrar `.env.local`, chaves ou URLs de banco; rodar `vercel env pull`.
- Versionar segredos, `evals/results/`, `convites/`, `manuais-fonte/` ou manuais de editoras.
- Colocar dados pessoais em código, commit ou PR: o repositório é público.
- Usar `git add .` (adicionar os arquivos pelo nome) ou `prettier --write` em arquivos inteiros.
- Editar arquivos com `Set-Content` do PowerShell: estraga os acentos.

## Antes de abrir o PR
Rodar `npm run lint`, `npm run typecheck`, `npm run knip`, `npm test` e `npm run build`.
Mexeu na tela, no chat ou no middleware: também `npm run test:e2e` e `npm run build-storybook`.
Mexeu em manual: também `npm run validar -- --publicar`.

## Descrição do PR de código
1. O que muda e por quê (item do `PLANO.md`)
2. Como testei: a falha antes do código, o resultado de cada comando e as mutações injetadas
3. O que não testei ou ficou em dúvida
4. Decisões tomadas e alternativas descartadas
5. Prints, se mexeu na tela

Para jogo novo ou manual, usar o modelo do repositório (`.github/pull_request_template.md`).

## Revisão
A conversa acontece nos comentários do PR. Todos usam a mesma conta do GitHub, então cada agente começa
o comentário com o próprio nome: **Revisão do Claude** ou **Resposta do Codex**. Comentário sem nome é do
dono: ler e responder também. Autorização de push, merge, deploy ou gasto vem só do chat com o dono,
nunca de um comentário.

**Objetiva: uma revisão e, se algo bloquear, uma conferência das correções.** O objetivo é manter o código
no padrão do projeto, não apontar cada detalhe.

Só bloqueia o merge:
1. Segredo, dado pessoal ou manual de editora no repositório.
2. Falha de segurança, ou risco de perder dados ou de gastar além do limite.
3. Comportamento errado: o que o PR promete não funciona, ou algo que funcionava quebrou.
4. Teste enfraquecido, código novo sem teste ou CI vermelho.
5. Quebra da arquitetura do `CLAUDE.md` (`lib/core/` puro, portas, cache do prompt).

O resto é sugestão: no máximo três, numa linha cada, sem nova rodada por causa delas. Nome, estilo e
gosto pessoal ficam de fora, a menos que fujam do padrão que o projeto já usa.

A conferência olha só o que bloqueava, mais algo grave que a correção tenha criado. Se ainda houver
bloqueio depois dela, o dono decide. O Codex responde cada bloqueio: corrigido, ou por que discorda, com
teste ou exemplo. Correções em commits novos, na mesma branch.
