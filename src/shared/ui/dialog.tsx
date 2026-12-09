"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

type Tone = "default" | "danger";

interface BaseOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
}

export interface PromptOptions extends BaseOptions {
  label?: string;
  placeholder?: string;
  initialValue?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  multiline?: boolean;
  /** Show the value read-only and selected so it can be copied by hand. */
  readOnly?: boolean;
}

type Request = { id: number } & (
  | { kind: "confirm"; options: BaseOptions; resolve: (value: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (value: string | null) => void }
);

let nextId = 1;

// A tiny external store: requests queue up here and DialogHost shows them one at a time.
const queue: Request[] = [];
const subscribers = new Set<() => void>();
let snapshot: Request | null = null;

function emit(): void {
  snapshot = queue[0] ?? null;
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

function enqueue(request: Request): void {
  queue.push(request);
  emit();
}

function finishCurrent(): void {
  queue.shift();
  emit();
}

/** In-app replacement for window.confirm. Resolves true when the user confirms. */
export function confirmDialog(options: BaseOptions): Promise<boolean> {
  return new Promise((resolve) => enqueue({ id: nextId++, kind: "confirm", options, resolve }));
}

/** In-app replacement for window.prompt. Resolves the entered text, or null when cancelled. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => enqueue({ id: nextId++, kind: "prompt", options, resolve }));
}

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], select";

/** Mount once near the root of the app. Renders whichever dialog was asked for, one at a time. */
export function DialogHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
  if (!current) return null;
  return <DialogView key={current.id} request={current} onDone={finishCurrent} />;
}

function DialogView({ request, onDone }: { request: Request; onDone: () => void }) {
  const { options } = request;
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const returnFocus = useRef<Element | null>(typeof document === "undefined" ? null : document.activeElement);
  const [value, setValue] = useState(request.kind === "prompt" ? (request.options.initialValue ?? "") : "");
  const [error, setError] = useState<string | null>(null);
  const danger = options.tone === "danger";

  function close(result: boolean | string | null) {
    if (request.kind === "confirm") request.resolve(result === true);
    else request.resolve(typeof result === "string" ? result : null);
    onDone();
    if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus({ preventScroll: true });
  }

  function submit() {
    if (request.kind === "confirm") return close(true);
    const text = value.trim();
    const { required, minLength, readOnly } = request.options;
    if (readOnly) return close(null);
    const problem =
      required && !text
        ? "กรุณากรอกข้อมูล"
        : minLength && text.length < minLength
          ? `ต้องมีอย่างน้อย ${minLength} ตัวอักษร`
          : null;
    if (problem) {
      setError(problem);
      field.current?.focus();
      return;
    }
    close(text);
  }

  useEffect(() => {
    const target = field.current ?? panel.current?.querySelector<HTMLElement>("[data-confirm]");
    target?.focus({ preventScroll: true });
    if (request.kind === "prompt" && request.options.readOnly) field.current?.select();
    // Run once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(request.kind === "confirm" ? false : null);
    } else if (
      event.key === "Enter" &&
      !(event.target instanceof HTMLTextAreaElement) &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      submit();
    } else if (event.key === "Tab" && panel.current) {
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  const prompt = request.kind === "prompt" ? request.options : null;
  const inputCls =
    "w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-black/30 hover:border-black/20 focus:border-black/50 focus:ring-4 focus:ring-black/5";

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" onKeyDown={onKeyDown}>
      <div
        aria-hidden
        className="dialog-backdrop absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={() => close(request.kind === "confirm" ? false : null)}
      />
      <div
        ref={panel}
        role={danger ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        className="dialog-panel relative w-full max-w-md rounded-3xl bg-white p-6 shadow-lift ring-1 ring-black/[0.08]"
      >
        <h2 id={titleId} className="text-base font-semibold tracking-tight">
          {options.title}
        </h2>
        {options.message && <p className="mt-1.5 text-sm leading-relaxed text-black/55">{options.message}</p>}

        {prompt && (
          <div className="mt-4">
            {prompt.label && <label className="mb-1.5 block text-xs font-medium text-black/60">{prompt.label}</label>}
            {prompt.multiline ? (
              <textarea
                ref={field}
                rows={3}
                value={value}
                maxLength={prompt.maxLength}
                readOnly={prompt.readOnly}
                placeholder={prompt.placeholder}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
                className={`${inputCls} resize-none`}
              />
            ) : (
              <input
                ref={field}
                value={value}
                maxLength={prompt.maxLength}
                readOnly={prompt.readOnly}
                placeholder={prompt.placeholder}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
                className={inputCls}
              />
            )}
            {error && (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {!prompt?.readOnly && (
            <button
              type="button"
              onClick={() => close(request.kind === "confirm" ? false : null)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-black/10 px-5 text-sm font-medium text-black/65 transition hover:border-black/25 hover:text-ink"
            >
              {options.cancelLabel ?? "ยกเลิก"}
            </button>
          )}
          <button
            type="button"
            data-confirm
            onClick={submit}
            className={`inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium transition hover:opacity-90 ${
              danger ? "bg-rose-500 text-white" : "bg-ink text-white"
            }`}
          >
            {options.confirmLabel ?? (prompt?.readOnly ? "ปิด" : "ยืนยัน")}
          </button>
        </div>
      </div>
    </div>
  );
}
