import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { SignInForm } from "@/features/auth/SignInForm";
import { safeNext } from "@/lib/auth/next";
import { getStaffSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next);
  if (await getStaffSession()) redirect(next);
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-12 sm:items-center">
      <div className="w-full max-w-sm">
        <span className="flex size-14 items-center justify-center rounded-card bg-brand p-2">
          <Image src="/images/tripit-logo.png" alt="TripIt" width={40} height={43} priority />
        </span>
        <h1 className="mt-6">Sign in to the back office</h1>
        <p className="mt-1 text-muted">For TripIt staff only.</p>
        <SignInForm next={next} />
      </div>
    </main>
  );
}
