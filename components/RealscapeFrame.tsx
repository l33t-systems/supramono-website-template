"use client";

// A RealNet item shown in Realscape (RealNet's viewer) inside the page.
// The frame loads only when the reader asks: it is another site's
// application, and a page should not start one unasked. The RealNet App must
// list this site's origin in ui.frame_ancestors. Build `src` with
// realnet.embedUrl("realscape", id) from src/lib/realnet.
import { useState } from "react";

export default function RealscapeFrame({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="rounded-md border border-brand-primary px-4 py-2 text-sm font-medium text-brand-primary"
      >
        {open ? "Hide the 3D view" : "Show the 3D view"}
      </button>
      {open && (
        <iframe
          src={src}
          title={title}
          loading="lazy"
          allowFullScreen
          className="mt-4 h-[70vh] min-h-[420px] w-full rounded-md border"
        />
      )}
    </div>
  );
}
