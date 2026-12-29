import Link from "next/link";
export function Logo() {
  return (
    <Link
      href="/"
      tabIndex={0}
      className="group inline-flex items-center gap-2 font-heading text-lg font-bold tracking-tight transition-colors hover:text-primary-container"
    >
      <svg
        aria-hidden="true"
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        className="text-primary-container motion-safe:transition-transform motion-safe:group-hover:scale-110"
        stroke="currentColor"
        strokeWidth={2}
      >
        <circle cx="12.5" cy="16" r="7.5" />
        <circle cx="19.5" cy="16" r="7.5" />
      </svg>
      Make My Marriage
    </Link>
  );
}
