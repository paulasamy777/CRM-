import "server-only";
import path from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { addDays, cairoDate } from "@/lib/dates";
import { PERMISSIONS, STAFF, TRIP_MANAGER } from "@/lib/auth/permissions";
import { db, pool, type Tx } from "./db";
import { serverEnv } from "./env";
import { roles, staffUsers, trips } from "./schema";
import { hashPassword } from "./secrets";

/** Runs once when the server starts: the tables, the five default roles, and the first person who can sign in. */
export async function start(): Promise<void> {
  const client = await pool().connect();
  try {
    // Two servers that start together take turns.
    await client.query("select pg_advisory_lock(hashtext('tripit:start'))");
    await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await db().transaction(async (tx) => {
      await addDefaultRoles(tx);
      const [{ people }] = await tx.select({ people: sql<number>`count(*)::int` }).from(staffUsers);
      if (!people) await addFirstPeople(tx);
    });
  } finally {
    await client.query("select pg_advisory_unlock(hashtext('tripit:start'))").catch(() => undefined);
    client.release();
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

/** An empty database only. After that, people come from the Team page. */
async function addFirstPeople(tx: Tx) {
  const { FIRST_ADMIN_EMAIL, FIRST_ADMIN_PASSWORD, DEMO_PASSWORD } = serverEnv();
  if (DEMO_PASSWORD) {
    // Made-up names (ENG-15), the same people as in the mock data.
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const person = (id: string, name: string, email: string, roleId: string) => ({ id, name, email, roleId, status: "active" as const, passwordHash });
    await tx.insert(staffUsers).values([
      person("usr-mariam", "Mariam Adel", "admin@example.com", "role-admin"),
      person("usr-karim", "Karim Fouad", "staff@example.com", "role-staff"),
      person("usr-salma", "Salma Nabil", "manager@example.com", "role-manager"),
    ]);
    const trip = (id: string, name: string, startsIn: number, days: number, managerId: string | null) => ({ id, name, status: "published" as const, startDate: addDays(cairoDate(), startsIn), endDate: addDays(cairoDate(), startsIn + days - 1), managerId });
    await tx.insert(trips).values([
      trip("trp-fayoum-desert-escape", "Fayoum Desert Escape", 70, 3, null),
      trip("trp-sokhna-sea-days", "Sokhna Sea Days", 45, 2, "usr-salma"),
    ]);
  } else if (FIRST_ADMIN_EMAIL && FIRST_ADMIN_PASSWORD) {
    await tx.insert(staffUsers).values({ id: "usr-first-admin", name: "Admin", email: FIRST_ADMIN_EMAIL.trim().toLowerCase(), roleId: "role-admin", status: "active", passwordHash: await hashPassword(FIRST_ADMIN_PASSWORD) });
  }
}
