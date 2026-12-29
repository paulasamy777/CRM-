import { Suspense } from "react";
import { FieldApp } from "@/features/field/FieldApp";
import { requirePermission } from "@/lib/auth/guard";
import { SessionProvider } from "@/lib/auth/SessionProvider";

/** One page for the whole app. The phone keeps it, and the trip and the tab are in the address. */
export default async function FieldPage() {
  const session = await requirePermission("field.use");
  return (
    <SessionProvider session={session}>
      <Suspense>
        <FieldApp />
      </Suspense>
    </SessionProvider>
  );
}
