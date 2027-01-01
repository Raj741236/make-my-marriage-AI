import type { SavedWedding } from "@/modules/wedding/api/wedding";

export function Rings({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`text-secondary ${className}`}
      viewBox="0 0 32 24"
      width="28"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="11" cy="12" r="9" />
      <circle cx="21" cy="12" r="9" />
    </svg>
  );
}

export function WeddingCountdown({
  days,
  state,
}: {
  days: number;
  state: SavedWedding["state"];
}) {
  const message =
    state === "archived"
      ? "Archived · Read only"
      : state === "completed"
        ? "Wedding completed"
        : days < 0
          ? "Wedding date has passed"
          : days === 0
            ? "It’s your wedding day!"
            : null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted p-4 lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0">
      {message ? (
        <p className="type-headline-sm text-primary">{message}</p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-2 text-muted-foreground type-label-lg lg:type-body-md">
          <span className="font-heading font-bold text-4xl lg:text-[3.5rem] leading-none tabular-nums text-primary-container">
            {days}
          </span>{" "}
          {days === 1 ? "Day to go" : "Days to go"}
        </p>
      )}
      <Rings className="ml-auto lg:ml-0 lg:w-5" />
    </div>
  );
}
