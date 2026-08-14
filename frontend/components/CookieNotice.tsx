"use client";

import { useEffect, useState } from "react";
import { Info, X } from "lucide-react";

const KEY = "setu360.notice.acknowledged";

/**
 * Prototype disclosure, bottom-left. States plainly that seeded values are
 * calibrated rather than transcribed from the official indices — the same
 * caveat carried by the API and every generated brief.
 */
export default function CookieNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(KEY)) setShow(true);
    } catch {
      setShow(true);
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* private mode — dismiss for this session only */
    }
    setShow(false);
  };

  return (
    <div
      role="status"
      className="fade-up fixed bottom-4 left-4 z-50 flex max-w-[330px] items-start gap-3 rounded-2xl border border-line bg-panel-2 p-4 shadow-[0_12px_36px_rgb(15_23_42_/_0.14)]"
    >
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-brand/10 text-brand">
        <Info size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-bright">Prototype data</p>
        <p className="mt-1 text-[11px] leading-relaxed text-dim-2">
          Indicator values are calibrated to published national ranges, not
          transcribed from the official indices.
        </p>
        <button
          onClick={dismiss}
          className="mt-2.5 text-[11.5px] font-semibold text-brand hover:underline"
        >
          Understood
        </button>
      </div>
      <button
        onClick={dismiss}
        aria-label="Dismiss notice"
        className="flex-none text-dim-3 transition hover:text-bright"
      >
        <X size={14} />
      </button>
    </div>
  );
}
