"use client";

import { useRef, type ComponentProps, type ReactNode } from "react";
import { confirmDialog } from "./dialog";

type DialogOptions = Parameters<typeof confirmDialog>[0];

/** A form whose server action only runs after the user confirms in an in-app dialog. */
export function ConfirmForm({
  dialog,
  children,
  ...form
}: { dialog: DialogOptions; children: ReactNode } & Omit<ComponentProps<"form">, "onSubmit">) {
  const ref = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);

  return (
    <form
      {...form}
      ref={ref}
      onSubmit={async (event) => {
        if (confirmed.current) {
          confirmed.current = false;
          return;
        }
        event.preventDefault();
        if (await confirmDialog(dialog)) {
          confirmed.current = true;
          ref.current?.requestSubmit();
        }
      }}
    >
      {children}
    </form>
  );
}
