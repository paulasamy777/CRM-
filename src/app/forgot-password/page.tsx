import type { Metadata } from "next";
import Image from "next/image";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot your password" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-12 sm:items-center">
      <div className="w-full max-w-sm">
        <span className="flex size-14 items-center justify-center rounded-card bg-brand p-2">
          <Image src="/images/tripit-logo.png" alt="TripIt" width={40} height={43} priority />
        </span>
        <h1 className="mt-6">Forgot your password</h1>
        <ForgotPasswordForm />
      </div>
    </main>
  );
}
