import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export function Button({
  type = "button",
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cn(
        "interactive-button type-label-lg inline-flex min-h-[50px] items-center justify-center gap-2 rounded-lg bg-primary-container text-primary-foreground hover:bg-tertiary px-5 disabled:opacity-75 disabled:cursor-wait",
        className,
      )}
      {...props}
    />
  );
}
