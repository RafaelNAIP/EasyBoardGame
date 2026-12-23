# PLANO: o que falta no EasyBoardGame

Só o que está aberto e o contexto para continuar. O que já foi feito está resumido no Notion (página "O que já foi
feito") e completo em [docs/PLANO-HISTORICO.md](docs/PLANO-HISTORICO.md); **não é preciso ler para uma tarefa nova**.
Regras de trabalho: [CLAUDE.md](CLAUDE.md). Comandos e arquitetura: [README.md](README.md).

## O projeto em um minuto
- **O que é:** um site em que a pessoa pergunta sobre as regras de um board game e o bot responde **só pelo manual**,
  citando a página. No ar em https://easyboardgamevercelapp.vercel.app, em português e inglês
- **Jogos:** Exemplo, Coup, Dixit, Splendor (manuais pequenos) e 6: Siege (cerca de 48 mil tokens)
- **Como responde:** o manual inteiro vai no prompt, com cache (`full_context`). Modelo padrão: Haiku 5.5, effort low
- **Quem paga:** teste grátis com teto de US$ 5 por mês, ou a chave da própria pessoa
- **Como se decide:** por evals. 204 perguntas com gabarito, incluindo armadilhas que o manual não responde. Um jogo é
  aprovado com 100% das armadilhas, nenhuma página inventada e pelo menos 90% do resto
- **RAG:** construído e testado (busca híbrida no Neon), mas desligado. No ar, todos usam o manual inteiro
- **Stack:** Next.js 15, TypeScript, AI SDK 5, Neon (Postgres + pgvector), Better Auth, next-intl, PostHog; ingestão
  em Python

## Onde estamos (2026-12-23)
- No ar: prompt `2026-12-22.1` com as listas de outros nomes (597 de 612 com o corretor de hoje; 601 com o antigo)
- O usuário colocou US$ 7 de crédito para fechar o que depende de evals
- **Próximo passo: o bot parar de voltar atrás em conversas no RAG** (Etapa 2). O RAG passou nas perguntas soltas, mas não
  nas duas rodadas com conversas, e segue desligado. Depois: medir de novo, conferir a Vercel e publicar. O ajuste de texto da Etapa 1 terminou sem mudança no site; dela sobram itens pequenos

## Fase final: quatro entregas para encerrar
Aprovada como objetivo pelo usuário em 2026-12-23: RAG validado e em produção; comparação de qualidade, custo e
latência; feedback de jogadores reais; estudo de caso no GitHub e no LinkedIn.

### Etapa 1 · Fechar as respostas (Fase E)
Problema no ar: em 5 de 612 respostas o bot cita a lista interna de outros nomes, como se fosse parte do manual. O
[PR 4](https://github.com/RafaelNAIP/EasyBoardGame/pull/4) tentou corrigir isso e marcar as conclusões, mas piorou o
total (592 de 612): deixou de abrir com a frase de recusa em 4 armadilhas. Detalhes em
[docs/PLANO-VERSATILIDADE.md](docs/PLANO-VERSATILIDADE.md).
- [x] Separar o PR 4 em dois: primeiro o corretor, que reprova quem cita a lista, depois o prompt (2026-12-23: corretor
      do Codex no `main`, mais "lista de equivalentes", que escapava)
- [x] Recorrigir as rodadas salvas de 2026-12-22, sem gastar tokens. **Número de partida: 597 de 612, armadilhas 194 de
      198.** O PR 4 fica em 591 e 187
- [x] Ajustar o texto que vai para o modelo. **Encerrado em 2026-12-23 sem mudar o site** (US$ 0,55 em duas tentativas, o
      máximo combinado). A regra era superar 597 de 612 sem errar mais armadilhas (194 de 198): a 1ª ficou em 597 e 191, a
      2ª em 598 e 193. Fica a versão `2026-12-22.1`, com o defeito registrado. As duas estão guardadas nos branches locais
      `claude/e-texto-da-lista` e `claude/e-texto-da-lista-2`
- [ ] PR 4: fechar sem merge, com o motivo (usuário aprova). O corretor já foi aproveitado
- [ ] Decidir se a recusa mostra até duas regras próximas (usuário). Recomendação: não; foi mexer na recusa que
      derrubou o PR 4
- [ ] Anotar no PostHog as taxas de "não encontrei" e de 👎 antes e depois de 2026-12-22, **antes** de ligar o RAG
- [ ] 6: Siege, usuário: conferir no livro em inglês os nomes que faltam na lista (wound, hit, spotted, stunned,
      reaction shot, run, hidden, reinforcement, challenge). Não bloqueia a etapa

### Etapa 2 · RAG em produção
Última medição (2026-12-11, prompt antigo, 58 casos do Siege e do Exemplo): `rag` 55 e 57, `full_context` 56. Histórico em
[docs/decisions/rag-vs-full-context.md](docs/decisions/rag-vs-full-context.md).

**O que a leitura do código mostrou em 2026-12-23:**
- O teste grátis usa sempre o manual inteiro (`app/api/chat/route.ts`). Ligar só a flag atingiria apenas quem traz chave
- Só Exemplo e 6: Siege estão no banco. Os outros são pequenos: o RAG custaria mais e não ajudaria
- A busca usa a pergunta como foi escrita e não conhece a lista de outros nomes: "stamina" pode não achar Resistência
- O limite é de 60 perguntas por hora por IP. O Siege tem 77 casos, então uma rodada para no meio; e uma loja, com todos
  no mesmo Wi-Fi, também bateria nele
- No `rag`, o texto da pergunta vai para a OpenAI (embeddings), e a página de privacidade precisa dizer isso
- A chave de embeddings foi criada para 60 dias, por volta de 2026-12-07: vence no começo de fevereiro de 2027

**Tarefas**
- [x] Busca com os outros nomes (2026-12-23): a pergunta leva junto o termo do manual quando usa um nome da lista
      (`searchQuestion`). Só a busca vê isso; o modelo recebe a pergunta como foi escrita
- [x] Medir o Siege em `rag` (2026-12-23, 2 rodadas, US$ 0,16): **reprovado, 79 de 83 em cada**. Acerto parecido com o do
      manual inteiro (95,2% contra 96,0%), sem regra inventada. O que reprova: em uma armadilha por rodada o bot recusa certo
      e fala em "trechos que tenho". Com cache quente, o `rag` saiu mais caro (US$ 0,00099 contra 0,00078) e mais lento
      (3,5 s contra 1,8 s, do computador local); ganha com cache frio
- [x] Uma tentativa só no `rag` (2026-12-23): etiqueta `<secao>`, nota sem a palavra "trechos" e corretor mais rígido.
      **Aprovado: 80 e 81 de 83, com 22 de 22 armadilhas nas duas rodadas.** O manual inteiro não mudou
- [x] Escolher o modo pelo tamanho (2026-12-23): `rag` só no manual acima de **45 mil letras** (cerca de 20 mil tokens, umas
      15 páginas cheias) e aprovado nos evals em `rag`. Hoje, só o 6: Siege. Os menores e a aula do zero continuam com o
      manual inteiro. A flag `retrieval_mode` fica como botão de desligar
- [x] Falha na busca, no banco ou no limite por hora: responde com o manual inteiro, não com erro (2026-12-23). A busca
      tem 5 segundos; passou disso, conta como falha. Quem usa a própria chave paga o manual inteiro nessa resposta
- [x] Teste grátis também com `rag` (decisão do usuário, 2026-12-23), com a mesma regra. Com cache frio, uma pergunta do
      Siege cai de cerca de US$ 0,0065 para perto de US$ 0,001
- [x] Privacidade em pt e en (2026-12-23): nos manuais grandes, a pergunta também pode ir para a OpenAI
- [x] **Perguntas de continuação** ("e se ele estiver ferido?") (2026-12-23): a busca leva também a pergunta anterior, e a
      página de privacidade diz isso. O eval passou a aceitar casos de conversa (`before`)
- [x] Medir de novo o Siege em `rag` com 94 casos (2026-12-23): **uma rodada reprovada e uma aprovada**. A busca nova ajudou
      (conversas: de 8 para 10 e 11 de 11), mas o RAG segue desligado
- [ ] **O bot volta atrás de respostas certas** em conversas: se a regra anterior não vem na busca, ele diz que ela não está
      no manual. O corretor ainda não pega isso. Resolver no texto que só o RAG recebe e fazer o corretor reprovar
- [ ] Depois, medir de novo: 2 rodadas seguidas aprovadas antes de ligar
- [x] **Aprovação: 2 rodadas seguidas aprovadas no gabarito completo do Siege**, com zero armadilhas erradas (cumprida em
      2026-12-23 com as 83 perguntas soltas; com os 94 casos, ainda não)
- [ ] Usuário: conferir na Vercel `RETRIEVER=vector`, `DATABASE_URL` e `EMBEDDINGS_API_KEY`, renovar a chave e criar a flag
- [ ] Publicar e conferir no site: resposta com página certa e o modo `rag` no trace do PostHog

**Se não passar:** o manual inteiro continua, e o resultado documentado é a entrega. Não baixar o critério para ligar.

### Etapa 3 · Comparação documentada
- [ ] Mesmas perguntas, mesmo dia, 3 rodadas por configuração: manual inteiro e `rag`, no Haiku low
- [ ] Haiku medium nas 53 perguntas do E1 (era o E4). Só vira padrão se o ganho compensar o custo
- [ ] Custo com cache quente e com cache frio, que é o comum com pouco tráfego
- [ ] Uma tabela só (acerto, armadilhas, página certa, tokens, custo, p50 e p95) com os limites da medição, em
      `docs/decisions/rag-vs-full-context.md`, e o resumo em `docs/RESULTADOS.md`
- [ ] Corrigir nos documentos o número de trechos do `rag`: eles dizem 4, e o código usa 8 desde o primeiro commit
      (`DEFAULT_TOP_K`)
- [ ] Opcional: uma rodada do Sonnet 5.5, por cerca de US$ 1,60

### Etapa 4 · Jogadores reais (piloto da Fase G)
Começa com a versão final no ar, para não mudar o bot no meio. Regras do grátis em
[docs/PLANO-TESTE-GRATIS.md](docs/PLANO-TESTE-GRATIS.md).
- [ ] Usuário: escolher 1 loja e 1 comunidade (pode falar com elas desde já; é o passo mais demorado)
- [ ] Criar os 2 convites com link e QR code (grava no banco: pedir antes) e a mensagem de apresentação
- [ ] Roteiro curto de conversa com quem usou: o que perguntou, se confiou na resposta, o que faltou. O site não guarda
      perguntas, então o feedback bom vem da conversa, não do painel
- [ ] Meta: conversar com pelo menos 5 pessoas e anotar as frases com autorização e sem nome
- [ ] Durante os 30 dias: perguntas por grupo, custo real, bloqueios, 👍/👎; ver `free_month_percent` sair do zero
- [ ] No fim: decidir limites, cache de 1 hora e se o grátis continua. Resultado em `docs/RESULTADOS.md`

### Etapa 5 · Estudo de caso e encerramento
Não espera os 30 dias: sai com o que já foi medido e ganha o feedback depois.
- [ ] README (pt e en) contando o caso: problema, decisões, números, o que deu errado e o que ficou de fora. Tirar a lista
      velha de "Próximos passos"
- [ ] Post do LinkedIn em pt e en, com 1 ou 2 imagens (publicar é do usuário)
- [ ] Atualizar o estudo de caso do portfólio, que hoje diz que o RAG não está ligado no site
- [ ] Atualizar Especificações e Arquitetura no Notion, que são de 2026-12-09
- [ ] Registrar as telas de conta e favoritos no `docs/DESIGN.md`
- [ ] Backup privado de `manuais/`, que não está no GitHub (usuário escolhe onde)
- [ ] Marcar o projeto como encerrado: o que continua no ar, quanto custa por mês e como desligar

### Orçamento de evals (estimativa pelas rodadas de 2026-12-22)
O gabarito completo, uma vez, custa cerca de US$ 0,10 no Haiku; só o Siege, US$ 0,07.

| Etapa | Até |
|---|---:|
| 1 · Prompt, duas tentativas com 3 rodadas | US$ 0,60 |
| 2 · RAG, até 6 rodadas do Siege | US$ 0,50 |
| 3 · Comparação e Haiku medium | US$ 0,90 |
| **Total sem o Sonnet** | **US$ 2,00** |

Se o crédito for da mesma conta do teste grátis, sobram uns US$ 5, o teto de um mês. A recarga automática está
desligada: quando o saldo acabar, o grátis para. **Cada gasto continua precisando do "sim" do usuário.**

## Decisões esperando o usuário
1. **Gemini e GPT:** seis modelos estão no painel sem ter passado pelos evals, o que contraria a regra da Fase P. Medir
   exige chaves e crédito do Google e da OpenAI. Recomendação: tirar da lista até serem medidos; o código fica
2. **Regras próximas na recusa?** Recomendação: não (Etapa 1)

## Fora da fase final
Fases abertas que não são necessárias para encerrar. Nada foi descartado; cada uma volta se o usuário quiser.

**Fase P · Outros modelos**
- [ ] Evals de cada modelo novo antes de liberar: só pelo manual, página citada, frase exata de recusa, idioma e ícones
- [ ] Mesmo system prompt para todos; se um modelo precisar de ajuste, decidir com os evals

**Fase D · App Android** ([repositório](https://github.com/RafaelNAIP/EasyBoardGame-Android))
- [ ] Testar num aparelho de verdade: instalar o APK, conferir Keystore, stream e teclado (usuário)
- [ ] Primeiro APK no GitHub Releases; falta decidir a assinatura e onde guardar a chave dela
- [ ] Escolha de modelo no app
- [ ] Login e favoritos (Fases C e D): as rotas exigem `Origin` do site, então o app precisa de outro caminho, como token
- [ ] Teste grátis no app (era o G6): precisa de um id próprio no contrato da API

**Fase A · Envio de jogos pelo site (A6)**
- [ ] Decidir onde ficam os arquivos e quem responde pelos direitos (usuário)
- [ ] Upload do `clean.md`, `meta.json` e gabarito por quem está logado, com validador no servidor
- [ ] Fila "em revisão" só para o mantenedor; aprovar publica o jogo

**FAQ oficial dos jogos:** proposta em [docs/PLANO-FAQ.md](docs/PLANO-FAQ.md), não aprovada

**Outros**
- [ ] Experimento 002 (resposta curta): só com tráfego para medir
- [ ] Link de doação no rodapé (`DONATE_URL` vazio)
- [ ] Refatoração, fase 11 (opcional): B2 (prompt montado das partes, com hash fixo) e B5 (miudezas)

## Regras que valem para tudo
- TDD: teste vermelho, verde, refatorar. Marcar `[x]` só com os testes e o `npm run typecheck` passando
- Chave da pessoa, texto da pergunta, texto do manual e dados pessoais nunca vão para analytics, logs ou traces
- Texto de tela em pt e en
- Mudou o comportamento do chat: evals antes do commit, comparando com a rodada anterior
- Fechou uma etapa: um parágrafo em `docs/RESULTADOS.md`, só com o que existe e foi medido
- **Precisa do "sim" do usuário, a cada vez:** `git push`, merge, deploy, gastar tokens, escrever no banco de produção
  e mudar um teste ou critério. Commit local pode

## Git e publicação
- Repositório: https://github.com/RafaelNAIP/EasyBoardGame. Push não publica o site: o deploy é
  `npm run conferir-deploy` e depois `npx vercel --prod`, da pasta principal
- O `.gitignore` deixa de fora todo `manuais/*`, exceto os liberados (hoje só `manuais/exemplo/`). Jogo com licença livre:
  adicionar `!manuais/<id>/` no mesmo commit
- Nunca versionar `.env.local`, chaves ou `evals/results/` (as respostas citam o manual)

## Direitos autorais (ver também o README)
- Código aberto (MIT), portfólio e uso próprio, sem fins lucrativos; no máximo um link de doação
- Texto, ícones e imagens dos manuais são das editoras: **não vão para o repositório público**
- O usuário decidiu publicar no site os jogos que adicionar, ciente do risco. Chegou aviso de editora: **tirar o deploy do
  ar e remover o jogo**
- Nada de logo ou arte do jogo na tela; o nome só identifica o jogo; crédito à editora
- Preferir manual liberado (domínio público, Creative Commons ou autorização por escrito). "PDF grátis no site" não é
  licença
