"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export default function DeleteTextButton({ id, title }: { id: number; title?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  async function remove() {
    setBusy(true);
    try {
      await fetch(`/api/texts/${id}`, { method: "DELETE" });
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={busy}
        aria-label={`Delete ${title ?? "text"}`}
        className="timmy-btn timmy-btn-ghost timmy-btn-sm shrink-0"
        style={{ color: "var(--fg-2)" }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.75 6.75 17.25 17.25" />
          <path d="M17.25 6.75 6.75 17.25" />
        </svg>
      </button>

      <dialog
        ref={dialogRef}
        className="timmy-dialog timmy-frosted-glass"
        onClose={() => setOpen(false)}
        aria-labelledby={`delete-title-${id}`}
      >
        <div className="p-6 space-y-4">
          <div className="space-y-1">
            <h3 id={`delete-title-${id}`} className="font-display text-xl font-normal">
              Delete this text?
            </h3>
            <p className="text-sm" style={{ color: "var(--fg-2)" }}>
              {title ? (
                <>
                  <span className="font-hanzi font-medium" style={{ color: "var(--fg-0)" }}>
                    {title}
                  </span>{" "}
                  will be removed from your library.
                </>
              ) : (
                "This passage will be removed from your library."
              )}
            </p>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="timmy-btn timmy-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy}
              className="timmy-btn timmy-btn-destructive"
            >
              {busy ? "Deleting…" : "Delete text"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
