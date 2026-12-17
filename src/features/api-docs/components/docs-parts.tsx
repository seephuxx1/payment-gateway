import type { ReactNode } from "react";
import type { EndpointDoc, Field } from "../constants/docs-content";
import { CodeBlock } from "./docs-code";

const withBase = (text: string, base: string, placeholder: string) => text.replaceAll(placeholder, base);

export function Section({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 space-y-5">
      <h2 className="flex items-baseline gap-3 text-2xl font-bold tracking-tight">
        <span className="num font-mono text-sm font-medium text-black/30">{String(index).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-7 text-black/70">{children}</p>;
}

export function I({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-black/[0.06] px-1.5 py-0.5 font-mono text-[13px] text-ink">{children}</code>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 text-base font-semibold tracking-tight">{children}</h3>;
}

const CALLOUT = {
  info: "bg-sky-50 text-sky-800 ring-sky-600/15",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/15",
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-600/15",
} as const;

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: keyof typeof CALLOUT;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-2xl px-4 py-3.5 text-sm leading-relaxed ring-1 ring-inset ${CALLOUT[tone]}`}>
      {title && <div className="mb-0.5 font-semibold">{title}</div>}
      {children}
    </div>
  );
}

export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <li key={index} className="flex gap-4 rounded-2xl bg-black/[0.03] p-4 ring-1 ring-black/[0.06]">
          <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
            {index + 1}
          </span>
          <div className="min-w-0 pt-1 text-[15px] leading-7 text-black/70">{item}</div>
        </li>
      ))}
    </ol>
  );
}

export function FieldTable({ fields }: { fields: Field[] }) {
  return (
    <ul className="divide-y divide-black/[0.07] overflow-hidden rounded-2xl ring-1 ring-black/10">
      {fields.map((f) => (
        <li key={f.name} className="grid gap-1.5 px-4 py-3.5 text-sm sm:grid-cols-[200px_1fr] sm:gap-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[13px] font-semibold">{f.name}</span>
            <span className="rounded bg-black/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-black/50">{f.type}</span>
            {f.required && <span className="text-[11px] font-semibold text-rose-600">จำเป็น</span>}
          </div>
          <div className="leading-relaxed text-black/65">{f.text}</div>
        </li>
      ))}
    </ul>
  );
}

const STATUS_TONE = (status: string) =>
  status.startsWith("2")
    ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
    : status.startsWith("4")
      ? "bg-amber-50 text-amber-700 ring-amber-600/15"
      : "bg-rose-50 text-rose-700 ring-rose-600/15";

export function ErrorList({ rows }: { rows: [string, string, string][] }) {
  return (
    <ul className="divide-y divide-black/[0.07] overflow-hidden rounded-2xl ring-1 ring-black/10">
      {rows.map(([status, code, text]) => (
        <li key={status + code} className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,340px)_1fr] sm:gap-5">
          <span className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ring-1 ring-inset ${STATUS_TONE(status)}`}
            >
              {status}
            </span>
            <span className="font-mono text-[13px] break-all">{code}</span>
          </span>
          <span className="leading-relaxed text-black/60">{text}</span>
        </li>
      ))}
    </ul>
  );
}

const METHOD_TONE = {
  GET: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  POST: "bg-sky-50 text-sky-700 ring-sky-600/20",
} as const;

export function MethodBadge({ method }: { method: EndpointDoc["method"] }) {
  return (
    <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ring-1 ring-inset ${METHOD_TONE[method]}`}>
      {method}
    </span>
  );
}

export function EndpointIndex({ docs }: { docs: EndpointDoc[] }) {
  return (
    <ul className="grid gap-px overflow-hidden rounded-2xl bg-black/[0.07] ring-1 ring-black/10 sm:grid-cols-2">
      {docs.map((doc) => (
        <li key={doc.id} className="bg-(--surface)">
          <a href={`#${doc.id}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-black/[0.04]">
            <span className="w-12 shrink-0 text-center">
              <MethodBadge method={doc.method} />
            </span>
            <span className="truncate font-mono text-[12px] text-black/70">{doc.path}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function EndpointCard({ doc, base, placeholder }: { doc: EndpointDoc; base: string; placeholder: string }) {
  return (
    <article id={doc.id} className="scroll-mt-6 space-y-5 rounded-3xl bg-(--surface) p-5 ring-1 ring-black/10 sm:p-7">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <MethodBadge method={doc.method} />
          <span className="font-mono text-[15px] font-semibold break-all">{doc.path}</span>
        </div>
        <h3 className="text-lg font-semibold tracking-tight">{doc.title}</h3>
        <P>{doc.text}</P>
      </header>

      {doc.params && (
        <div className="space-y-2">
          <div className="text-xs font-semibold tracking-wide text-black/45">พารามิเตอร์</div>
          <FieldTable fields={doc.params} />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <CodeBlock label="คำขอ" code={withBase(doc.request, base, placeholder)} />
        <CodeBlock label={`ผลลัพธ์ · ${doc.status}`} code={doc.response} />
      </div>

      <details className="group rounded-2xl ring-1 ring-black/10">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-black/65 transition hover:text-ink">
          ข้อผิดพลาดที่เป็นไปได้ ({doc.errors.length})
          <span aria-hidden className="text-black/35 transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="border-t border-black/[0.07] p-3">
          <ErrorList rows={doc.errors} />
        </div>
      </details>
    </article>
  );
}

export function Accordion({ items }: { items: [string, string][] }) {
  return (
    <div className="divide-y divide-black/[0.07] overflow-hidden rounded-2xl ring-1 ring-black/10">
      {items.map(([question, answer]) => (
        <details key={question} className="group">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-[15px] font-medium transition hover:bg-black/[0.03]">
            {question}
            <span aria-hidden className="mt-0.5 shrink-0 text-black/35 transition group-open:rotate-180">
              ▾
            </span>
          </summary>
          <p className="px-5 pb-5 text-[15px] leading-7 text-black/65">{answer}</p>
        </details>
      ))}
    </div>
  );
}
