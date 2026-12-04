const PAGES = [
  ["/docs", "Quickstart"],
  ["/docs/sdk", "Widget and SDKs"],
  ["/docs/knowledge", "Knowledge and app map"],
  ["/docs/guidance", "Onboarding and training"],
  ["/docs/actions", "Actions and webhooks"],
  ["/docs/api", "API reference"],
] as const;

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Documentation" className="lg:sticky lg:top-24 lg:self-start">
        <ul className="flex flex-wrap gap-1 lg:flex-col">
          {PAGES.map(([href, label]) => (
            <li key={href}>
              <a href={href} className="block rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-muted hover:text-ink">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 pb-16">{children}</main>
    </div>
  );
}
