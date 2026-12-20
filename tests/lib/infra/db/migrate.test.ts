import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { applyMigrations, splitStatements } from "@/lib/infra/db/migrate";
import { MIGRATIONS_DIR, axis, insertGame, memoryPostgres, migratedPostgres, toVector } from "../../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase R: plain-SQL migrations in db/migrations/, applied in name order, each once. The schema
// is the contract between the TypeScript side (search) and the Python ingestion (Phase Py).

describe("splitStatements", () => {
  it("separa por ';' no fim da linha e ignora comentários e linhas vazias", () => {
    const sqlText = "-- comentário\ncreate table a (x int);\n\n-- outro\ncreate index i on a (x);\n";
    expect(splitStatements(sqlText)).toEqual(["create table a (x int)", "create index i on a (x)"]);
  });

  it("';' dentro de uma linha (texto) não corta o comando", () => {
    expect(splitStatements("insert into t values ('a;b');\n")).toEqual(["insert into t values ('a;b')"]);
  });
});

describe("applyMigrations", () => {
  it("aplica as migrações do projeto e registra cada uma", async () => {
    const { sql } = await memoryPostgres();
    const applied = await applyMigrations(sql, MIGRATIONS_DIR);
    expect(applied).toEqual(["0001_rag.sql", "0002_rate_limits.sql", "0003_favorites.sql", "0004_auth.sql", "0005_free_tier.sql", "0006_invite_show_name.sql"]);
    const rows = await sql.query<{ name: string }>("select name from schema_migrations order by name");
    expect(rows.map((r) => r.name)).toEqual(["0001_rag.sql", "0002_rate_limits.sql", "0003_favorites.sql", "0004_auth.sql", "0005_free_tier.sql", "0006_invite_show_name.sql"]);
  });

  it("rodar de novo não aplica nada (idempotente)", async () => {
    const { sql } = await memoryPostgres();
    await applyMigrations(sql, MIGRATIONS_DIR);
    expect(await applyMigrations(sql, MIGRATIONS_DIR)).toEqual([]);
  });

  it("aplica em ordem de nome, só os arquivos .sql", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mig-"));
    writeFileSync(path.join(dir, "0002_b.sql"), "insert into t values (2);\n");
    writeFileSync(path.join(dir, "0001_a.sql"), "create table t (x int);\n");
    writeFileSync(path.join(dir, "LEIA.md"), "não é migração");
    const { sql } = await memoryPostgres();
    expect(await applyMigrations(sql, dir)).toEqual(["0001_a.sql", "0002_b.sql"]);
    expect(await sql.query("select x from t")).toEqual([{ x: 2 }]);
  });
});

describe("esquema 0001_rag", () => {
  it("chunks exigem embedding de 1536 dimensões", async () => {
    const { sql } = await memoryPostgres();
    await applyMigrations(sql, MIGRATIONS_DIR);
    await insertGame(sql, "azul", []);
    await expect(
      sql.query(
        `insert into chunks (id, game_id, ord, section, text, embedding) values ('azul#1','azul',1,'s','t',$1::vector)`,
        [toVector([1, 0, 0])],
      ),
    ).rejects.toThrow();
  });

  it("apagar o jogo apaga os trechos dele (cascade)", async () => {
    const { sql } = await memoryPostgres();
    await applyMigrations(sql, MIGRATIONS_DIR);
    await insertGame(sql, "azul", [{ ord: 1, section: "1. Objetivo", text: "Vence quem", embedding: axis(0) }]);
    await sql.query("delete from games where id = 'azul'");
    expect(await sql.query("select id from chunks")).toEqual([]);
  });

  it("o mesmo jogo não tem dois trechos com a mesma ordem", async () => {
    const { sql } = await memoryPostgres();
    await applyMigrations(sql, MIGRATIONS_DIR);
    await insertGame(sql, "azul", [{ ord: 1, section: "a", text: "a", embedding: axis(0) }]);
    await expect(
      sql.query(
        `insert into chunks (id, game_id, ord, section, text, embedding) values ('azul#x','azul',1,'b','b',$1::vector)`,
        [toVector(axis(1))],
      ),
    ).rejects.toThrow();
  });
});

describe("esquema 0003_favorites", () => {
  it("o banco recusa o mesmo par (pessoa, jogo) duas vezes e exige a data", async () => {
    const { sql } = await migratedPostgres();
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u', 'U', 'u@x.test', true)`);
    await sql.query("insert into favorites (user_id, game_id, created_at) values ('u', 'azul', now())");
    await expect(
      sql.query("insert into favorites (user_id, game_id, created_at) values ('u', 'azul', now())"),
    ).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql.query("insert into favorites (user_id, game_id) values ('u', 'catan')")).rejects.toThrow(
      /null value|not-null/i,
    );
    expect(await sql.query("select game_id from favorites")).toEqual([{ game_id: "azul" }]);
  });
});
