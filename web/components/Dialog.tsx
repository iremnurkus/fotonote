"use client";

import { useEffect, useId, useRef, useState } from "react";

type PromptOptions = { title: string; label: string; value?: string; confirmLabel?: string };
type ConfirmOptions = { title: string; message: string; confirmLabel?: string; danger?: boolean };
type ChoiceOption = { value: string; label: string; variant?: "primary" | "danger" | "plain" };
type ChoiceOptions = { title: string; message: string; options: ChoiceOption[] };

type Request =
  | ({ id: number; kind: "prompt"; resolve: (value: string | null) => void } & PromptOptions)
  | ({ id: number; kind: "confirm"; resolve: (ok: boolean) => void } & ConfirmOptions)
  | ({ id: number; kind: "choice"; resolve: (value: string | null) => void } & ChoiceOptions);

// Tarayıcının prompt()/confirm() kutuları yerine temaya uyan pencereler.
export function useDialog() {
  const [request, setRequest] = useState<Request | null>(null);
  const counter = useRef(0);

  const ask = (options: PromptOptions) =>
    new Promise<string | null>((resolve) =>
      setRequest({ id: ++counter.current, kind: "prompt", resolve, ...options }),
    );

  const confirm = (options: ConfirmOptions) =>
    new Promise<boolean>((resolve) =>
      setRequest({ id: ++counter.current, kind: "confirm", resolve, ...options }),
    );

  const choose = (options: ChoiceOptions) =>
    new Promise<string | null>((resolve) =>
      setRequest({ id: ++counter.current, kind: "choice", resolve, ...options }),
    );

  const element = request ? (
    <AppDialog key={request.id} request={request} onDone={() => setRequest(null)} />
  ) : null;

  return { ask, confirm, choose, element };
}

function AppDialog({ request, onDone }: { request: Request; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [value, setValue] = useState(request.kind === "prompt" ? (request.value ?? "") : "");
  const isPrompt = request.kind === "prompt";
  const danger = request.kind === "confirm" && request.danger;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function finish(ok: boolean, choice?: string) {
    if (request.kind === "prompt") request.resolve(ok ? value.trim() || null : null);
    else if (request.kind === "choice") request.resolve(ok && choice ? choice : null);
    else request.resolve(ok);
    ref.current?.close();
    onDone();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="app-dialog"
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) finish(false);
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish(true);
        }}
        className="app-dialog-body"
      >
        <h2 id={titleId} className="text-xl font-bold">
          {request.title}
        </h2>
        {request.kind === "prompt" ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {request.label}
            <input
              autoFocus
              value={value}
              maxLength={60}
              onChange={(e) => setValue(e.target.value)}
              className="field font-normal"
            />
          </label>
        ) : (
          <p className="text-sm leading-relaxed text-[var(--muted)]">{request.message}</p>
        )}
        {request.kind === "choice" ? (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => finish(false)} className="btn mr-auto">
              Vazgeç
            </button>
            {request.options.map((option) => (
              <button
                key={option.value}
                type="button"
                autoFocus={option.variant === "primary"}
                onClick={() => finish(true, option.value)}
                className={`btn ${
                  option.variant === "primary"
                    ? "btn-primary"
                    : option.variant === "danger"
                      ? "btn-danger"
                      : ""
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => finish(false)} className="btn" autoFocus={!isPrompt}>
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={isPrompt && !value.trim()}
            className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`}
          >
            {request.confirmLabel ?? "Tamam"}
          </button>
        </div>
        )}
      </form>
    </dialog>
  );
}
