"use client";
// /creative: every photo, the film and Clayducation in one shuffled list on the wall (PhotoWall: Kavieng's archive
// wall, pinned while the page scrolls through it), with the liquid magnifier as the cursor over the pictures
// (photoLens.ts); a click or tap opens an item large here. The wall's bar ([data-read] spans) names the set and the
// number of the item in focus.
import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import PhotoWall from "./PhotoWall";

/** no: the read line's number ("IMG 004 / 113", "Film / 70 s"); chip: a label on the tile (film, Clayducation). */
export type Shot = {
  src: string; thumb: string; w: number; h: number; kind: "photo" | "film" | "clay"; group: string; set: string; no: string;
  chip?: string; alt: string; video?: string; text?: string; href?: string; hrefLabel?: string;
};
/** Shared between this frame and the wall: whether the mini window is open. */
export type ViewCtl = { open: boolean };
export type ViewProps = { shots: Shot[]; onFocus: (i: number) => void; onOpen: (i: number) => void; ctl: MutableRefObject<ViewCtl> };

export default function PhotoViews({ shots, frame }: { shots: Shot[]; frame?: ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const ctl = useRef<ViewCtl>({ open: false });
  const closing = useRef(false);
  const closeTimer = useRef<number | null>(null);

  const onFocus = useCallback((i: number) => {
    const s = shots[i];
    document.querySelectorAll("[data-read='set']").forEach((e) => { e.textContent = `${s.group} / ${s.set}`; });
  }, [shots]);
  const onOpen = useCallback((i: number) => {
    if (closeTimer.current !== null) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    closing.current = false;
    dlg.current?.classList.remove("is-closing");
    setAt(i);
  }, []);

  // ---------- the centered mini window (smooth open/close; wall continues from where it was) ----------
  useEffect(() => {
    const d = dlg.current;
    if (at === null || !d) return;
    ctl.current.open = true;
    d.classList.remove("is-closing");
    if (!d.open) { d.showModal(); document.documentElement.classList.add("cr-view-open"); }
  }, [at]);
  useEffect(() => () => { if (closeTimer.current !== null) clearTimeout(closeTimer.current); }, []);
  const finishClose = useCallback(() => {
    const d = dlg.current;
    if (closeTimer.current !== null) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    closing.current = false;
    d?.classList.remove("is-closing");
    if (d?.open) d.close();
  }, []);
  const close = useCallback(() => {
    const d = dlg.current;
    if (!d || !d.open || closing.current) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { d.close(); return; }
    closing.current = true;
    d.classList.add("is-closing");
    ctl.current.open = false;
    closeTimer.current = window.setTimeout(finishClose, 185);
  }, [finishClose]);
  const onClose = () => {
    if (closeTimer.current !== null) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    closing.current = false;
    dlg.current?.classList.remove("is-closing");
    setAt(null);
    ctl.current.open = false;
    document.documentElement.classList.remove("cr-view-open");
    document.querySelector<HTMLElement>(".cw-stage")?.focus({ preventScroll: true });
  };
  const p = at === null ? null : shots[at];

  return (
    <section className="cr-car" aria-label="All photos, the film and Clayducation">
      <PhotoWall shots={shots} onFocus={onFocus} onOpen={onOpen} ctl={ctl} frame={frame} />

      <dialog
        ref={dlg}
        className="cr-view"
        aria-label={p ? `${p.group} / ${p.set}` : "Photo"}
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClick={(e) => { if (e.target === dlg.current && e.detail !== 0) close(); }}
        onClose={onClose}
      >
        {p && (
          <div className="cr-view-box">
            <div className="mono cr-view-top">
              <span>{p.group} / {p.set}</span>
              <button type="button" onClick={close} className="cr-view-close" aria-label="Close">✕</button>
            </div>
            <figure className="cr-view-fig">
              {p.kind === "film" && p.video
                ? <video key={p.video} src={p.video} poster={p.src} controls autoPlay playsInline preload="metadata" aria-label={p.alt} />
                : (
                  <div className="cr-view-media">
                    {/* already-decoded thumbnail gives exact size and instant pixels on frame 0 */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img key={`t-${p.thumb}`} className="cr-view-thumb" src={p.thumb} width={p.w} height={p.h} alt="" aria-hidden="true" />
                    {/* full-resolution image decodes off the main thread without stalling the popup animation */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img key={p.src} className="cr-view-full" src={p.src} width={p.w} height={p.h} alt={p.alt} decoding="async" />
                  </div>
                )}
              {p.text && (
                <figcaption className="cr-view-cap">
                  {p.text} {p.href && <a className="mono" href={p.href} target="_blank" rel="noreferrer">{p.hrefLabel} ↗</a>}
                </figcaption>
              )}
            </figure>
          </div>
        )}
      </dialog>
    </section>
  );
}
