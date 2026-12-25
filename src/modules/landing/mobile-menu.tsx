"use client";
import { useRef, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="md:hidden"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={button}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-nav"
        className="p-3 -mr-2 cursor-pointer rounded-lg text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      <nav
        id="mobile-nav"
        hidden={!open}
        aria-label="Mobile"
        className="absolute top-full max-h-[calc(100dvh-var(--spacing-header))] overflow-y-auto inset-x-0 border-t bg-background shadow-md px-page pb-6 pt-2 grid gap-2 [&_a]:py-3"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("a"))
            setOpen(false);
        }}
      >
        {children}
      </nav>
    </div>
  );
}
