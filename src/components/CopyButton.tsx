"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, toast } from "@/components/ui";
import type { ButtonSize, ButtonVariant } from "@/components/ui/Button";

export function CopyButton({ text, label = "Copy", copied = "Copied", size = "sm", variant }: { text: string; label?: string; copied?: string; size?: ButtonSize; variant?: ButtonVariant }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 2_000);
    return () => clearTimeout(timer);
  }, [done]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
    } catch {
      toast.error("The browser did not allow copying. Select the text and copy it by hand.");
    }
  };
  return (
    <Button size={size} variant={variant} icon={done ? <Check /> : <Copy />} onClick={copy}>
      <span aria-live="polite">{done ? copied : label}</span>
    </Button>
  );
}
