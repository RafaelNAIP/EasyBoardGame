# Contrato de chunks

Este par de arquivos é o contrato entre a **ingestão em Python** (`ingestion/`) e a **busca em
TypeScript** (`lib/infra/pg-chunk-index.ts`):

- `clean.md`: um manual pequeno que cobre os casos de borda do formato (front matter, glossário com
  subseção, página no título, marcador `<!-- p. N -->`, trecho que atravessa páginas, seção só com
  subseções, seção longa dividida em partes);
- `expected.json`: os chunks que a ingestão precisa gerar a partir dele, na ordem.

O `pytest` confere que o chunker gera exatamente o `expected.json`. O Vitest carrega o mesmo
`expected.json` num Postgres em memória e confere a busca e a citação de página. Mudou a regra de
chunking? Mude os dois arquivos e rode os dois lados.

Regras:

1. O front matter (`---` … `---`) e o título `#` ficam de fora.
2. Cada título `##` ou mais fundo abre um chunk; título sem texto próprio não vira chunk, mas entra
   no caminho dos filhos (`2. Turno › 2.1 Comprar`).
3. A seção "Glossário de símbolos" é um chunk só, fixo (`pinned`), com as subseções dentro, nunca
   dividido.
4. Página: o `(p. N)` do título ou o último `<!-- p. N -->` visto. Se o texto atravessa páginas, a
   seção mostra o intervalo (`(p. 3-4)`); a coluna `page` guarda a primeira. Sem página: sem `(p.)`.
5. Seção maior que `maxChars` é dividida entre parágrafos (linha em branco), nunca no meio de um.
