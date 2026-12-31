import Image from "next/image";
export function Panel({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid lg:grid-cols-[52%_48%] min-h-[calc(100svh-4rem)]">
      <section className="flex items-center px-5 py-8 sm:px-12 lg:py-12 min-w-0">
        <div className="mx-auto w-full max-w-[30rem]">{children}</div>
      </section>
      <aside className="hidden lg:flex relative items-end isolate bg-tertiary text-white p-14">
        <Image
          src="/images/landing/ceremony.jpg"
          alt=""
          fill
          sizes="48vw"
          className="object-cover -z-20"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/20 to-transparent" />
        <div className="max-w-md">
          <p className="type-headline-md">
            Your wedding, beautifully organized.
          </p>
          <p className="mt-3 type-body-lg">
            Every celebration. Every detail. Together in one place.
          </p>
        </div>
      </aside>
    </main>
  );
}
export function Intro({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-7">
      <h1
        tabIndex={-1}
        className="font-heading text-[2rem] sm:text-4xl leading-tight font-bold tracking-tight mb-3"
      >
        {title}
      </h1>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}
