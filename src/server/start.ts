import "server-only";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { DEFAULT_ADJUSTMENTS, defaultSettings, defaultTemplates } from "@/lib/defaults";
import { PERMISSIONS, STAFF, TRIP_MANAGER } from "@/lib/auth/permissions";
import { db, pool, type Tx } from "./db";
import { serverEnv } from "./env";
import { roles, singletons, staffUsers, templates } from "./schema";
import { hashPassword } from "./secrets";

const WAIT_SECONDS = 60;

/** After a restart of the whole server the database can come up later than this app. */
async function connect(direct: Pool): Promise<PoolClient> {
  for (let second = 0; ; second++) {
    try {
      return await direct.connect();
    } catch (error) {
      const { code } = error as { code?: string };
      // Not there yet, or there but still starting. A wrong password or name is not worth waiting for.
      if (second >= WAIT_SECONDS || !["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "57P03"].includes(code ?? "")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

/** Runs once when the server starts: the tables, the default roles, settings and messages, and the first person who can sign in. */
export async function start(): Promise<void> {
  const { DATABASE_URL_UNPOOLED } = serverEnv();
  const direct = DATABASE_URL_UNPOOLED ? new Pool({ connectionString: DATABASE_URL_UNPOOLED, max: 1, connectionTimeoutMillis: 10_000 }) : pool();
  const client = await connect(direct);
  try {
    // Two servers that start together take turns.
    await client.query("select pg_advisory_lock(hashtext('tripit:start'))");
    await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await db().transaction(async (tx) => {
      await addDefaultRoles(tx);
      await addDefaults(tx);
      const [{ people }] = await tx.select({ people: sql<number>`count(*)::int` }).from(staffUsers);
      if (!people) await addFirstPeople(tx);
    });
  } finally {
    await client.query("select pg_advisory_unlock(hashtext('tripit:start'))").catch(() => undefined);
    client.release();
    if (direct !== pool()) await direct.end();
  }
}

/** Only the missing ones, so a role that was edited stays as it is. */
async function addDefaultRoles(tx: Tx) {
  await tx
    .insert(roles)
    .values([
      { id: "role-admin", name: "Admin", isDefault: true, scope: "all", permissions: [...PERMISSIONS], locked: ["roles.manage"] },
      { id: "role-staff", name: "Staff", isDefault: true, scope: "all", permissions: STAFF },
      { id: "role-manager", name: "Trip manager", isDefault: true, scope: "assigned", permissions: TRIP_MANAGER },
      { id: "role-coordinator", name: "School coordinator", isDefault: true, scope: "school", permissions: [], usesCrm: false },
      { id: "role-family", name: "Family", isDefault: true, scope: "own", permissions: [], usesCrm: false },
    ])
    .onConflictDoNothing();
}

/** Settings and messages to start with. What staff changed stays. */
async function addDefaults(tx: Tx) {
  const { version: _version, ...settings } = defaultSettings();
  await tx
    .insert(singletons)
    .values([
      { key: "settings", data: settings },
      { key: "estimate-adjustments", data: DEFAULT_ADJUSTMENTS },
      { key: "content", data: { gallery: [], films: [], stats: [], partners: [], faq: { parents: [], schools: [], students: [] }, contact: { online: false, line: "", whatsapp: null, phone: null, email: null, instagram: null, tiktok: null } } },
    ])
    .onConflictDoNothing();
  await tx.insert(templates).values(defaultTemplates().map(({ id, subject, body }) => ({ id, subject, body }))).onConflictDoNothing();
}

/** An empty database only. After that, people come from the Team page. */
async function addFirstPeople(tx: Tx) {
  const { FIRST_ADMIN_EMAIL, FIRST_ADMIN_PASSWORD, DEMO_PASSWORD } = serverEnv();
  if (DEMO_PASSWORD) {
    const { addDemoData } = await import("./demo");
    await addDemoData(tx, DEMO_PASSWORD);
  } else if (FIRST_ADMIN_EMAIL && FIRST_ADMIN_PASSWORD) {
    await tx.insert(staffUsers).values({ id: "usr-first-admin", name: "Admin", email: FIRST_ADMIN_EMAIL.trim().toLowerCase(), roleId: "role-admin", status: "active", passwordHash: await hashPassword(FIRST_ADMIN_PASSWORD) });
  }
}
