"use client";

import { useEffect, useRef, useState } from "react";
import { IconClose, IconPlus } from "@/components/solace-icons";
import AddTextForm from "./add-text-form";

export default function AddTextDialog() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="timmy-btn timmy-btn-primary shrink-0"
      >
        <IconPlus size={16} />
        <span>Add text</span>
      </button>

      <dialog
        ref={dialogRef}
        className="timmy-dialog timmy-frosted-glass"
        onClose={() => setOpen(false)}
        aria-labelledby="add-text-dialog-title"
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="timmy-sheet-handle" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 id="add-text-dialog-title" className="font-display text-xl font-normal">
              Add text
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="timmy-btn timmy-btn-ghost w-11 h-11 min-w-[44px] min-h-[44px] px-0"
            >
              <IconClose size={16} />
            </button>
          </div>
          <AddTextForm onSuccess={() => setOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
