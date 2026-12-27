# PLANO: o que falta no EasyBoardGame

Só o que está aberto e o contexto para continuar. O que já foi feito está resumido no Notion (página "O que já foi
feito") e completo em [docs/PLANO-HISTORICO.md](docs/PLANO-HISTORICO.md); **não é preciso ler para uma tarefa nova**.
Regras de trabalho: [CLAUDE.md](CLAUDE.md). Comandos e arquitetura: [README.md](README.md).

## O projeto em um minuto
- **O que é:** um site em que a pessoa pergunta sobre as regras de um board game e o bot responde **só pelo manual**,
  citando a página. No ar em https://easyboardgamevercelapp.vercel.app, em português e inglês
- **Jogos:** Coup, Dixit, Splendor, Century, Carcassonne, Sushi Go!, Fantasma Blitz, Ratzzia, Azul,
  Ticket to Ride, Plenus, Salada de Pontos, NMBR 9 e A Ilha Proibida (manuais pequenos) e 6: Siege (cerca de 48 mil tokens). O Jogo de Exemplo só aparece
  nas listas fora do site publicado (desenvolvimento, evals e testes)
- **Como responde:** o manual inteiro vai no prompt, com cache (`full_context`); a exceção é o RAG, abaixo. Modelo padrão: Haiku 5.5, effort low
- **Quem paga:** teste grátis com teto de US$ 5 por mês, ou a chave da própria pessoa
- **Como se decide:** por evals. 204 perguntas com gabarito, incluindo armadilhas que o manual não responde. Um jogo é
  aprovado com 100% das armadilhas e das perguntas de ícone, nenhuma página inventada e pelo menos 90% do resto.
  Desde 2026-12-27, fonte sem página vale se a seção citada for a certa; página errada continua reprovando
- **RAG:** no ar desde 2026-12-23 (busca híbrida no Neon), só na primeira pergunta do 6: Siege. Flag `retrieval_mode`
- **Stack:** Next.js 15, TypeScript, AI SDK 5, Neon (Postgres + pgvector), Better Auth, next-intl, PostHog; ingestão
  em Python

## Onde estamos (2026-12-23)
- No ar: prompt `2026-12-22.1` com as listas de outros nomes (597 de 612 com o corretor de hoje; 601 com o antigo)
- O usuário colocou US$ 7 de crédito para fechar o que depende de evals
- RAG no ar, conferido com uma pergunta e uma continuação (Etapa 2 concluída)
- **Agora: esperando a resposta** de uma loja e de uma comunidade, contatadas em 2026-12-23 (Etapa 4). O ajuste de respostas parou aqui
  (decisão do usuário): o próximo sai do feedback das pessoas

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
- [ ] Anotar no PostHog as taxas de "não encontrei" e de 👎 antes e depois de 2026-12-22. O RAG foi ligado em
      2026-12-23, então a comparação vai até essa data
- [ ] 6: Siege, usuário: conferir no livro em inglês os nomes que faltam na lista (wound, hit, spotted, stunned,
      reaction shot, run, hidden, reinforcement, challenge). Não bloqueia a etapa

### Etapa 2 · RAG em produção: concluída em 2026-12-23
O 6: Siege usa `rag` na primeira pergunta de cada conversa. Detalhes no histórico e em
[docs/decisions/rag-vs-full-context.md](docs/decisions/rag-vs-full-context.md). Para manter:
- **Desligar:** desativar a flag `retrieval_mode` no PostHog. Não precisa publicar
- [ ] Usuário: renovar a chave de embeddings (`EMBEDDINGS_API_KEY`) antes de fevereiro de 2027. Se ela vencer, o site
      responde com o manual inteiro
- Observado no teste de 2026-12-23, para olhar com o feedback: numa resposta com o manual inteiro, o bot se corrigiu no meio
  do texto ("Hmm, isso não é exato")

### Etapa 3 · Comparação documentada
**Sem novas rodadas agora** (decisão do usuário, 2026-12-23): sai com o que já foi medido. Resta uma última rodada de evals
liberada, guardada para depois do feedback das pessoas.
- [x] Tabela com acerto, armadilhas, tempo e custo, com os limites da medição, em `docs/decisions/rag-vs-full-context.md`
- [x] Resumo em `docs/RESULTADOS.md`
- [x] Corrigido nos documentos o número de trechos do `rag`: são 8 (`DEFAULT_TOP_K`), não 4
- Ficam para depois do feedback: 3 rodadas de cada modo no mesmo dia, Haiku medium nas 53 perguntas do E1 (era o E4) e
  Sonnet 5.5

### Etapa 4 · Jogadores reais (piloto da Fase G)
Começa com a versão final no ar, para não mudar o bot no meio. Regras do grátis em
[docs/PLANO-TESTE-GRATIS.md](docs/PLANO-TESTE-GRATIS.md).
- [x] Tirar o Jogo de Exemplo da página inicial e da página 404 do site publicado, para não parecer inacabado. A página
      dele continua abrindo pelo endereço (2026-12-23)
- [x] Usuário: escolher 1 loja e 1 comunidade e mandar a mensagem de apresentação (2026-12-23, com o link comum do site)
- [ ] Quando responderem: criar os 2 convites com link e QR code (grava no banco: pedir antes)
- [ ] Roteiro curto de conversa com quem usou: o que perguntou, se confiou na resposta, o que faltou. O site não guarda
      perguntas, então o feedback bom vem da conversa, não do painel
- [ ] Meta: conversar com pelo menos 5 pessoas e anotar as frases com autorização e sem nome
- [ ] Durante os 30 dias: perguntas por grupo, custo real, bloqueios, 👍/👎; ver `free_month_percent` sair do zero
- [ ] No fim: decidir limites, cache de 1 hora e se o grátis continua. Resultado em `docs/RESULTADOS.md`

### Etapa 5 · Estudo de caso e encerramento
Não espera os 30 dias: sai com o que já foi medido e ganha o feedback depois.
- [x] README (pt e en) contando o caso: problema, decisões, números, o que deu errado e o que ficou de fora (2026-12-23)
- [x] Imagem de compartilhamento: o exemplo respondia "Não" a uma pergunta que o manual de exemplo responde "Sim". Trocada a
      pergunta, com teste. No ar desde 2026-12-23
- [ ] Post do LinkedIn em pt e en: textos prontos no Notion, na página "Portfólio"; publicar é do usuário
- [x] Atualizar o estudo de caso do portfólio e os dois currículos: RAG no ar e números novos (2026-12-26)
- [x] Atualizar Especificações e Arquitetura no Notion (2026-12-23)
- [x] Registrar as telas de conta e favoritos no `docs/DESIGN.md` (2026-12-23)
- [ ] Backup privado de `manuais/`, que não está no GitHub (usuário escolhe onde)
- [ ] Marcar o projeto como encerrado: o que continua no ar, quanto custa por mês e como desligar

### Gasto com evals
Em 2026-12-23 foram cerca de US$ 1,22. Resta uma rodada liberada; o Siege inteiro custa cerca de US$ 0,09.

Se o crédito for da mesma conta do teste grátis, sobram uns US$ 5,70, pouco mais que o teto de um mês. A recarga automática está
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
