import type { Metadata } from "next";
import Image from "next/image";
import { SetPasswordForm } from "@/features/auth/SetPasswordForm";

export const metadata: Metadata = { title: "Set your password" };

/** Opened from the link in an invitation, or in the email for a forgotten password. */
export default function SetPasswordPage() {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-12 sm:items-center">
      <div className="w-full max-w-sm">
        <span className="flex size-14 items-center justify-center rounded-card bg-brand p-2">
          <Image src="/images/tripit-logo.png" alt="TripIt" width={40} height={43} priority />
        </span>
        <h1 className="mt-6">Set your password</h1>
        <p className="mt-1 text-muted">Then sign in with your work email.</p>
        <SetPasswordForm />
      </div>
    </main>
  );
}
