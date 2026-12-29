"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Menu, MenuItem, MenuLabel, toast } from "@/components/ui";
import { forgetField } from "@/lib/field/store";
import { api, getErrorMessage } from "@/lib/api";
import { loadPage } from "@/lib/auth/next";
import { useSession } from "@/lib/auth/SessionProvider";
import { initials } from "@/lib/initials";
import { routes } from "@/lib/routes";

export function UserMenu() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: () => api.session.signOut(),
    onSuccess: async () => {
      queryClient.clear();
      await forgetField();
      loadPage(routes.signIn);
    },
    // Say it, so nobody walks away from a shared computer that is still signed in.
    onError: (error) => toast.error(`You are still signed in. ${getErrorMessage(error)}`),
  });
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          className="-ml-1.5 flex min-h-11 min-w-0 items-center gap-2.5 rounded-control px-1.5 text-left transition-colors duration-150 hover:bg-subtle"
        >
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">
            {initials(user.name)}
          </span>
          <span className="sr-only">Account: </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-medium">{user.name}</span>
            <span className="block truncate text-sm text-muted">{user.roleName}</span>
          </span>
        </button>
      }
    >
      <MenuLabel>{user.email}</MenuLabel>
      <MenuItem disabled={signOut.isPending} onSelect={() => signOut.mutate()}>
        <LogOut />
        Sign out
      </MenuItem>
    </Menu>
  );
}
