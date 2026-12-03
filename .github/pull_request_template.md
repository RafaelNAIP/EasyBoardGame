<!--
Obrigado por contribuir com o EasyBoardGame! Passo a passo completo: CONTRIBUTING.md
ou a página /tutorial do site. Apague as seções que não se aplicam.
-->

## O que muda

<!-- Um jogo novo? Correção num manual? Código? Uma ou duas frases. -->

## Jogo novo ou manual alterado

- Jogo: <!-- nome e id, ex.: Azul (`azul`) -->
- Editora: <!-- igual ao "publisher" do meta.json -->
- Licença do manual: <!-- CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0 ou autorizacao -->
- Onde está a licença ou a autorização: <!-- link da licença, ou como a editora autorizou -->

### Relatório da revisão

<!-- Cole aqui o conteúdo de evals/results/revisao-<id>-<data>.md, gerado por `npm run revisar <id>`. -->

## Checklist

- [ ] O manual tem licença livre ou autorização por escrito da editora (manual sem licença não entra)
- [ ] `meta.json` com `publisher` e `license`
- [ ] `npm run validar -- <id> --publicar` sem erros
- [ ] `npm run revisar <id>` deu **APROVADO** e o relatório está acima
- [ ] Conferi 3 ou 4 respostas sobre ícones com o manual na mão
- [ ] Nenhuma chave, `.env.local` ou arquivo de `evals/results/` no commit
