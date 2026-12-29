"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Input } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { routes } from "@/lib/routes";

const schema = z.object({ email: z.email("Enter your work email, such as name@example.com") });
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" }, mode: "onTouched" });
  const send = useMutation({ mutationFn: ({ email }: Values) => api.session.forgotPassword(email) });
  const back = (
    <Link href={routes.signIn} className="inline-flex min-h-11 items-center self-start text-sm underline underline-offset-4">
      Back to sign in
    </Link>
  );
  if (send.isSuccess)
    return (
      <div className="mt-2 flex flex-col gap-3">
        <p role="status" className="text-muted">
          If {send.variables.email} is in the team, a link is on its way. It works for 1 hour.
        </p>
        {back}
      </div>
    );
  return (
    <form noValidate method="post" onSubmit={form.handleSubmit((values) => send.mutate(values))} className="mt-1 flex flex-col gap-4">
      <p className="text-muted">We send a link to your work email to choose a new one.</p>
      <Input label="Email" type="email" autoComplete="username" autoCapitalize="none" error={form.formState.errors.email?.message} {...form.register("email")} />
      {send.isError ? (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(send.error)}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={send.isPending}>
        Send link
      </Button>
      {back}
    </form>
  );
}
