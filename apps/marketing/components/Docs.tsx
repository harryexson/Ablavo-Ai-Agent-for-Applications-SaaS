import { CodeBlock } from "@ablavo/ui";

export const API = (process.env.NEXT_PUBLIC_API_URL ?? "").startsWith("http") ? process.env.NEXT_PUBLIC_API_URL! : "https://YOUR-API-HOST";

export function DocTitle({ title, intro }: { title: string; intro: string }) {
  return (
    <header>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
      <p className="mt-3 text-lg leading-relaxed text-ink-2">{intro}</p>
    </header>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 space-y-4 text-[15px] leading-relaxed text-ink-2">
      <h2 id={id} className="scroll-mt-24 font-display text-xl font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Code({ label, children }: { label: string; children: string }) {
  return <CodeBlock label={label} code={children} />;
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-line bg-muted px-4 py-3 text-sm text-ink-2">{children}</p>;
}

export function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static content
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
