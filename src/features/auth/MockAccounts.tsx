import { Button, Card } from "@/components/ui";
import { MOCK_PASSWORD, mockStaff } from "@/lib/api/mock/session";

/** Mock mode only: one tap to look at the app as each role. */
export function MockAccounts({ disabled, onPick }: { disabled: boolean; onPick: (values: { email: string; password: string }) => void }) {
  return (
    <Card className="mt-8 bg-panel p-4">
      <h2>Demo accounts</h2>
      <p className="mb-3 text-sm text-muted">This copy runs on sample data. Pick a role to look around.</p>
      <div className="flex flex-wrap gap-2">
        {mockStaff.map(({ user }) => (
          <Button key={user.id} size="sm" disabled={disabled} onClick={() => onPick({ email: user.email, password: MOCK_PASSWORD })}>
            {user.roleName}
          </Button>
        ))}
      </div>
    </Card>
  );
}
