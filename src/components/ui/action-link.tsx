import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-primary-container text-primary-foreground hover:bg-tertiary",
  outline:
    "border border-border bg-card text-foreground hover:border-primary-container hover:bg-primary-container hover:text-primary-foreground",
  inverse: "bg-background text-tertiary hover:bg-accent",
};
export function ActionLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof variants }) {
  return (
    <Link
      {...props}
      className={cn(
        "interactive-button type-label-lg inline-flex min-h-12 items-center justify-center rounded-lg px-6 py-3 text-center",
        variants[variant],
        className,
      )}
    />
  );
}
