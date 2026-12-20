import type { Invite } from "@/lib/core/invite";
import type { InviteStore, NewInvite } from "@/lib/core/ports";

/**
 * In-memory InviteStore fake for the route and script tests. Same contract as the Postgres one
 * (tests/lib/infra/invite-store-contract.test.ts), plus switches to make it fail or hang.
 */
export class MemoryInviteStore implements InviteStore {
  private readonly rows = new Map<string, { invite: Invite; codeHash: string }>();
  /** Makes every call reject (Error) or never answer ("hang"). */
  fails?: Error | "hang";
  /** Every call, by name, so a test can prove that something was (or was not) asked. */
  calls: string[] = [];

  private async guard(name: string): Promise<void> {
    this.calls.push(name);
    if (this.fails === "hang") return new Promise(() => {});
    if (this.fails) throw this.fails;
  }

  async create(input: NewInvite): Promise<Invite> {
    await this.guard("create");
    if (this.rows.has(input.id) || [...this.rows.values()].some((r) => r.codeHash === input.codeHash)) {
      throw new Error("duplicate invite");
    }
    const invite: Invite = {
      id: input.id,
      groupName: input.groupName,
      showName: input.showName,
      expiresAt: new Date(input.expiresAt),
      enabled: true,
      createdAt: new Date(input.createdAt),
    };
    this.rows.set(input.id, { invite, codeHash: input.codeHash });
    return { ...invite };
  }

  async list(): Promise<Invite[]> {
    await this.guard("list");
    return [...this.rows.values()]
      .map((r) => ({ ...r.invite }))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  }

  async findByCodeHash(codeHash: string): Promise<Invite | null> {
    await this.guard("findByCodeHash");
    const row = [...this.rows.values()].find((r) => r.codeHash === codeHash);
    return row ? { ...row.invite } : null;
  }

  async findById(id: string): Promise<Invite | null> {
    await this.guard("findById");
    const row = this.rows.get(id);
    return row ? { ...row.invite } : null;
  }

  async renew(id: string, expiresAt: Date): Promise<boolean> {
    await this.guard("renew");
    const row = this.rows.get(id);
    if (!row) return false;
    row.invite.expiresAt = new Date(expiresAt);
    return true;
  }

  async replaceCodeHash(id: string, codeHash: string): Promise<boolean> {
    await this.guard("replaceCodeHash");
    const row = this.rows.get(id);
    if (!row) return false;
    if ([...this.rows.values()].some((r) => r !== row && r.codeHash === codeHash)) throw new Error("duplicate invite");
    row.codeHash = codeHash;
    return true;
  }

  async setEnabled(id: string, enabled: boolean): Promise<boolean> {
    await this.guard("setEnabled");
    const row = this.rows.get(id);
    if (!row) return false;
    row.invite.enabled = enabled;
    return true;
  }
}
