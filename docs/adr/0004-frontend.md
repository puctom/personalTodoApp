# ADR-0004: Frontend — React + TanStack Table/Query + Mantine

Accepted · 2026-06

React + TS + Vite. **TanStack Table** because its state model (column
visibility/order, filters, sorting) is serializable JSON — exactly the
saved-layout requirement. **TanStack Query** for all server state via the
generated client. **Mantine** for batteries-included components (date
pickers, creatable selects) — no hand-written CSS plumbing.

Markdown descriptions: store raw source; render with react-markdown +
rehype-sanitize + linkify; textarea + preview toggle first.

**Rejected:** server-rendered/HTMX (table interactivity is the SPA case);
shadcn/ui (more assembly); AG Grid (heavyweight); TipTap/WYSIWYG (would tempt
storing editor-specific JSON — deferred).
