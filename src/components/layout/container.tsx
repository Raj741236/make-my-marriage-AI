import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export function Container({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn("mx-auto w-full max-w-content px-page", className)}
    />
  );
}
