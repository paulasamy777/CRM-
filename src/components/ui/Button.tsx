import Link from "next/link";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "strong" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

// Yellow marks the one primary action on a screen, and always carries dark text (UX-02).
const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary enabled:hover:bg-primary-hover",
  strong: "bg-strong text-on-strong enabled:hover:bg-strong-hover",
  outline: "border border-line bg-canvas text-text enabled:hover:bg-subtle",
  ghost: "text-text enabled:hover:bg-subtle",
  danger: "border border-danger-line bg-danger-bg text-danger enabled:hover:border-danger",
};

// Touch screens get 44px targets.
const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm pointer-coarse:h-11",
  md: "h-10 px-4 text-[15px] pointer-coarse:h-11",
  lg: "h-11 px-5 text-[15px]",
};

const iconSizes: Record<ButtonSize, string> = {
  sm: "size-9 px-0 pointer-coarse:size-11",
  md: "size-10 px-0 pointer-coarse:size-11",
  lg: "size-11 px-0",
};

export function buttonClasses(variant: ButtonVariant = "outline", size: ButtonSize = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
}

export type ButtonProps = ComponentProps<"button"> & CommonProps & { loading?: boolean };

/** The second click of a double click can land before the button shows that it is busy, or just after it is done. */
function dropDoubleClick(event: MouseEvent) {
  if (event.detail < 2) return;
  event.preventDefault();
  event.stopPropagation();
}

/**
 * `loading` keeps the label, so the button does not change size while it waits.
 * A button that has it sends something, so a double click counts as one click.
 */
export function Button({
  variant,
  size,
  icon,
  loading,
  className,
  children,
  type = "button",
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClickCapture={loading === undefined ? undefined : dropDoubleClick}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

/** Looks like a button, goes to a page. */
export function ButtonLink({ variant, size, icon, className, children, ...props }: ComponentProps<typeof Link> & CommonProps) {
  return (
    <Link
      className={cn(buttonClasses(variant, size), variant === "primary" ? "hover:bg-primary-hover" : "hover:bg-subtle", className)}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}

/** An icon with no visible text always needs a label. */
export function IconButton({
  label,
  variant = "ghost",
  size = "sm",
  className,
  children,
  ...props
}: Omit<ButtonProps, "icon" | "aria-label"> & { label: string }) {
  return (
    <Button variant={variant} size={size} aria-label={label} className={cn(iconSizes[size], className)} {...props}>
      {children}
    </Button>
  );
}
