"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Input } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { loadPage } from "@/lib/auth/next";
import { routes } from "@/lib/routes";

const schema = z
  .object({ password: z.string().min(10, "Use at least 10 characters"), again: z.string() })
  .refine(({ password, again }) => password === again, { path: ["again"], message: "The two passwords are not the same" });
type Values = z.infer<typeof schema>;

export function SetPasswordForm() {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "", again: "" }, mode: "onTouched" });
  const save = useMutation({
    // The token is after the "#", so it is never in a server log.
    mutationFn: ({ password }: Values) => api.session.setPassword({ token: window.location.hash.slice(1), password }),
    onSuccess: () => loadPage(routes.signIn),
  });
  const { errors } = form.formState;
  return (
    <form noValidate method="post" onSubmit={form.handleSubmit((values) => save.mutate(values))} className="mt-6 flex flex-col gap-4">
      <Input label="New password" type="password" autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
      <Input label="New password again" type="password" autoComplete="new-password" error={errors.again?.message} {...form.register("again")} />
      {save.isError ? (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(save.error)}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={save.isPending || save.isSuccess}>
        Save password
      </Button>
    </form>
  );
}
