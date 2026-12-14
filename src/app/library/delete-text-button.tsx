"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconClose } from "@/components/solace-icons";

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
        className="timmy-btn timmy-btn-ghost shrink-0 w-11 h-11 min-w-[44px] min-h-[44px] px-0"
        style={{ color: "var(--fg-2)" }}
      >
        <IconClose size={15} />
      </button>

      <dialog
        ref={dialogRef}
        className="timmy-dialog timmy-frosted-glass"
        onClose={() => setOpen(false)}
        aria-labelledby={`delete-title-${id}`}
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="timmy-sheet-handle" aria-hidden="true" />
          <div className="space-y-1">
            <h3 id={`delete-title-${id}`} className="font-display text-xl font-normal">
              Delete{" "}
              {title ? (
                <span className="font-hanzi font-medium">{title}</span>
              ) : (
                "this text"
              )}
              ?
            </h3>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-1">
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
              {busy ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
