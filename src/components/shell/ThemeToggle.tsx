"use client";

import { useMutation } from "@tanstack/react-query";
import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Segmented, toast } from "@/components/ui";
import { api } from "@/lib/api";
import { parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const readTheme = () => parseTheme(document.documentElement.dataset.theme);

function applyTheme(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  listeners.forEach((listener) => listener());
}

const options = [
  { value: "system", label: "System theme", icon: <Monitor />, hideLabel: true },
  { value: "light", label: "Light theme", icon: <Sun />, hideLabel: true },
  { value: "dark", label: "Dark theme", icon: <Moon />, hideLabel: true },
] as const;

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as const);
  // The change shows at once. The server copy makes it follow the person to another computer.
  const save = useMutation({
    mutationFn: (next: Theme) => api.session.savePreferences({ theme: next }),
    onError: () => toast.error("Your theme was changed here, but not saved to your account."),
  });
  return (
    <Segmented
      label="Theme"
      value={theme}
      options={options}
      onValueChange={(next) => {
        applyTheme(next);
        save.mutate(next);
      }}
      className="[&_button]:h-7 [&_button]:px-1.5 pointer-coarse:[&_button]:h-10 pointer-coarse:[&_button]:px-3"
    />
  );
}
