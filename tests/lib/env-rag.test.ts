import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

// Phase R: RETRIEVER=vector needs the database and the server's embeddings key. Without them the
// server refuses to start with a clear message, instead of failing on the first question.
describe("parseEnv · RAG", () => {
  it("só o vector exige o banco: full-text (padrão) sem nada passa, vector sem DATABASE_URL → erro claro", () => {
    expect(() => parseEnv({ EMBEDDINGS_API_KEY: "sk-x" })).not.toThrow();
    expect(() => parseEnv({ RETRIEVER: "vector", EMBEDDINGS_API_KEY: "sk-x" })).toThrow(/DATABASE_URL/);
  });

  it("vector sem EMBEDDINGS_API_KEY → erro claro", () => {
    expect(() => parseEnv({ RETRIEVER: "vector", DATABASE_URL: "postgresql://u:p@h/db" })).toThrow(
      /EMBEDDINGS_API_KEY/,
    );
  });

  it("vector completo passa e expõe as duas variáveis", () => {
    const env = parseEnv({ RETRIEVER: "vector", DATABASE_URL: "postgresql://u:p@h/db", EMBEDDINGS_API_KEY: "sk-x" });
    expect(env.RETRIEVER).toBe("vector");
    expect(env.DATABASE_URL).toBe("postgresql://u:p@h/db");
    expect(env.EMBEDDINGS_API_KEY).toBe("sk-x");
  });

  it("DATABASE_URL que não é postgres é recusada", () => {
    expect(() =>
      parseEnv({ RETRIEVER: "vector", DATABASE_URL: "mysql://u:p@h/db", EMBEDDINGS_API_KEY: "sk-x" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("RETRIEVAL_MODE: vazio = decide a flag; rag ou full_context fixam o modo; outro valor → erro", () => {
    const vector = { RETRIEVER: "vector", DATABASE_URL: "postgresql://u:p@h/db", EMBEDDINGS_API_KEY: "sk-x" };
    expect(parseEnv(vector).RETRIEVAL_MODE).toBeUndefined();
    expect(parseEnv({ ...vector, RETRIEVAL_MODE: "" }).RETRIEVAL_MODE).toBeUndefined();
    expect(parseEnv({ ...vector, RETRIEVAL_MODE: "rag" }).RETRIEVAL_MODE).toBe("rag");
    expect(parseEnv({ ...vector, RETRIEVAL_MODE: "full_context" }).RETRIEVAL_MODE).toBe("full_context");
    expect(() => parseEnv({ ...vector, RETRIEVAL_MODE: "vector" })).toThrow(/RETRIEVAL_MODE/);
  });

  it("RETRIEVAL_MODE=rag sem RETRIEVER=vector → erro claro (não há banco para buscar)", () => {
    expect(() => parseEnv({ RETRIEVAL_MODE: "rag" })).toThrow(/RETRIEVER=vector/);
  });
});
