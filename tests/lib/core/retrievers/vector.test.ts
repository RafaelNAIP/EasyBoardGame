import { describe, it } from "vitest";

describe("VectorRetriever (v2)", () => {
  it.todo("devolve no máximo topK chunks, ordenados por score desc");
  it.todo("filtra por gameId (nunca mistura manuais)");
  it.todo("cada chunk carrega a seção de origem em `source`");
  it.todo("devolve [] quando nada passa do score mínimo");
});
