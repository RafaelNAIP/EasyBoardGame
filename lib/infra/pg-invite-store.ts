import type { Invite } from "../core/invite";
import type { InviteStore, NewInvite } from "../core/ports";
import type { SqlClient } from "./db/sql";

interface Row {
  id: string;
  group_name: string;
  show_name: boolean;
  expires_at: Date | string;
  enabled: boolean;
  created_at: Date | string;
}

const COLUMNS = "id, group_name, show_name, expires_at, enabled, created_at";

function toInvite(r: Row): Invite {
  return {
    id: r.id,
    groupName: r.group_name,
    showName: r.show_name,
    expiresAt: new Date(r.expires_at),
    enabled: r.enabled,
    createdAt: new Date(r.created_at),
  };
}

/** Invites in Postgres (tables 0005 and 0006). The code is only ever stored as a hash. */
export class PgInviteStore implements InviteStore {
  constructor(private readonly sql: SqlClient) {}

  async create(input: NewInvite): Promise<Invite> {
    const rows = await this.sql.query<Row>(
      `insert into invites (id, code_hash, group_name, show_name, expires_at, created_at)
       values ($1, $2, $3, $4, $5, $6) returning ${COLUMNS}`,
      [input.id, input.codeHash, input.groupName, input.showName, input.expiresAt.toISOString(), input.createdAt.toISOString()],
    );
    return toInvite(rows[0]!);
  }

  async list(): Promise<Invite[]> {
    const rows = await this.sql.query<Row>(`select ${COLUMNS} from invites order by created_at, id`);
    return rows.map(toInvite);
  }

  async findByCodeHash(codeHash: string): Promise<Invite | null> {
    const rows = await this.sql.query<Row>(`select ${COLUMNS} from invites where code_hash = $1`, [codeHash]);
    return rows[0] ? toInvite(rows[0]) : null;
  }

  async findById(id: string): Promise<Invite | null> {
    const rows = await this.sql.query<Row>(`select ${COLUMNS} from invites where id = $1`, [id]);
    return rows[0] ? toInvite(rows[0]) : null;
  }

  async renew(id: string, expiresAt: Date): Promise<boolean> {
    const rows = await this.sql.query("update invites set expires_at = $2 where id = $1 returning id", [id, expiresAt.toISOString()]);
    return rows.length > 0;
  }

  async replaceCodeHash(id: string, codeHash: string): Promise<boolean> {
    const rows = await this.sql.query("update invites set code_hash = $2 where id = $1 returning id", [id, codeHash]);
    return rows.length > 0;
  }

  async setEnabled(id: string, enabled: boolean): Promise<boolean> {
    const rows = await this.sql.query("update invites set enabled = $2 where id = $1 returning id", [id, enabled]);
    return rows.length > 0;
  }
}
