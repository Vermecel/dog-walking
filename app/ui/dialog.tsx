'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

type DialogProps = {
  open: boolean;
  onClose: () => void; // Escape, a click outside, or the page being left
  labelledBy: string; // id of the title inside
  locked?: boolean; // don't close now, e.g. while saving
  children: ReactNode;
};

// The pop-up over a dimmed page that walks open in
export function Dialog({ open, onClose, labelledBy, locked = false, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Runs after rendering, so it's shown once it has its content
  useEffect(() => {
    if (!open) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  // Close it when the page is left (e.g. with the browser's Back button).
  // Next.js keeps the page alive but hidden, and a dialog left open comes back
  // as an ordinary block below the page's content: still "open", so clicking a
  // walk would no longer show it.
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={(event) => locked && event.preventDefault()}
      // A click on the dimmed backdrop lands on the <dialog> itself
      onClick={(event) => event.target === event.currentTarget && !locked && onClose()}
      className="m-auto w-full max-w-sm rounded-xl bg-white text-gray-900 shadow-xl outline-1 outline-gray-200 backdrop:bg-black/40 dark:bg-gray-800 dark:text-white dark:outline-white/10"
    >
      {children}
    </dialog>
  );
}
