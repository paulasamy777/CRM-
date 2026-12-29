"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Input } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { loadPage } from "@/lib/auth/next";
import { USE_MOCK } from "@/lib/env";
import { routes } from "@/lib/routes";
import { MockAccounts } from "./MockAccounts";

const schema = z.object({
  email: z.email("Enter your work email, such as name@example.com"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

export function SignInForm({ next }: { next: string }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });
  const signIn = useMutation({
    mutationFn: (values: Values) => api.session.signIn(values),
    onSuccess: () => loadPage(next),
    onError: () => {
      form.resetField("password");
      form.setFocus("password");
    },
  });
  const { errors } = form.formState;
  // Stays busy after success too, until the next page has loaded.
  const busy = signIn.isPending || signIn.isSuccess;

  return (
    <>
      <form noValidate method="post" onSubmit={form.handleSubmit((values) => signIn.mutate(values))} className="mt-6 flex flex-col gap-4">
        <Input label="Email" type="email" autoComplete="username" autoCapitalize="none" error={errors.email?.message} {...form.register("email")} />
        <Input label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
        {signIn.isError ? (
          <p role="alert" className="text-sm text-danger">
            {getErrorMessage(signIn.error)}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          Sign in
        </Button>
        <Link href={routes.forgotPassword} className="inline-flex min-h-11 items-center self-start text-sm underline underline-offset-4">
          Forgot your password?
        </Link>
      </form>
      {USE_MOCK ? <MockAccounts disabled={busy} onPick={(values) => signIn.mutate(values)} /> : null}
    </>
  );
}
