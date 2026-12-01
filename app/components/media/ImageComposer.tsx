"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { LoaderCircle, Pencil, Trash2, X } from "lucide-react";
import {
  createWorkingCopy,
  defaultCrop,
  exportEditedImage,
  nextEditId,
  renderPreviewUrl,
  type ImageEdits,
  type WorkingCopy,
} from "@/app/lib/image-edit";
import ImageEditor from "./ImageEditor";
import styles from "./ImageComposer.module.css";

export interface ComposerInput {
  file: File;
  /** Previous edits, when re-editing a photo that was already composed. */
  edits?: ImageEdits;
}

interface ComposerItem {
  id: string;
  file: File;
  initialEdits?: ImageEdits;
  status: "loading" | "ready" | "error";
  working?: WorkingCopy;
  edits?: ImageEdits;
  /** Rendered square for `edits`; stale while `preview.edits !== edits`. */
  preview?: { url: string | null; edits: ImageEdits };
  edited: boolean;
}

/**
 * Object URLs owned by the composer, revoked when it closes. Revocation waits
 * a tick so React Strict Mode's simulated unmount does not break live images.
 */
function useObjectUrls() {
  const urls = useRef(new Set<string>());
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const owned = urls.current;
    return () => {
      mounted.current = false;
      window.setTimeout(() => {
        if (mounted.current) return;
        owned.forEach((url) => URL.revokeObjectURL(url));
        owned.clear();
      }, 0);
    };
  }, []);

  return useMemo(
    () => ({
      track: (url: string) => void urls.current.add(url),
      release: (url: string | null | undefined) => {
        if (url && urls.current.delete(url)) URL.revokeObjectURL(url);
      },
    }),
    []
  );
}

/**
 * Review step for newly picked photos: a swipeable gallery of the exact
 * squares that will be published, with crop/blur editing. On confirm every
 * photo is cropped, blurred and compressed in the browser, and the resulting
 * JPEG files are handed back for the normal presigned-URL upload.
 */
export default function ImageComposer({
  inputs,
  confirmLabel = "Next",
  allowRemove = true,
  onCancel,
  onComplete,
}: {
  inputs: ComposerInput[];
  confirmLabel?: string;
  allowRemove?: boolean;
  onCancel: () => void;
  onComplete: (files: File[]) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const urls = useObjectUrls();
  const [items, setItems] = useState<ComposerItem[]>(() =>
    inputs.map((input) => ({
      id: nextEditId("photo"),
      file: input.file,
      initialEdits: input.edits,
      status: "loading",
      edited: false,
    }))
  );
  const [selected, setSelected] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const [viewportRef, embla] = useEmblaCarousel({ align: "center", containScroll: false });

  const index = Math.min(selected, Math.max(0, items.length - 1));
  const current = items[index];
  const editing = items.find((item) => item.id === editingId && item.working && item.edits);
  const loading = items.some((item) => item.status === "loading");
  const ready = items.filter((item) => item.status === "ready");

  /* ---- Dialog lifecycle ---- */

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      // Start focus on the dialog, not the close button, so touch users don't see a focus ring.
      dialog.focus();
    }
    // showModal does not stop the page behind from scrolling on iOS.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!embla) return;
    const sync = () => setSelected(embla.selectedScrollSnap());
    embla.on("select", sync).on("reInit", sync);
    return () => {
      embla.off("select", sync).off("reInit", sync);
    };
  }, [embla]);

  /* ---- Decode one photo at a time, so ten 48MP photos never sit in memory together ---- */

  const pending = items.find((item) => item.status === "loading");
  const pendingId = pending?.id;
  const pendingFile = pending?.file;
  const pendingEdits = pending?.initialEdits;

  useEffect(() => {
    if (!pendingId || !pendingFile) return;
    let cancelled = false;
    createWorkingCopy(pendingFile).then(
      (working) => {
        if (cancelled) {
          URL.revokeObjectURL(working.url);
          return;
        }
        urls.track(working.url);
        const edits = pendingEdits ?? { crop: defaultCrop(working.width, working.height), blurs: [] };
        setItems((prev) => prev.map((item) => (item.id === pendingId ? { ...item, status: "ready", working, edits } : item)));
      },
      () => {
        if (!cancelled) setItems((prev) => prev.map((item) => (item.id === pendingId ? { ...item, status: "error" } : item)));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [pendingId, pendingFile, pendingEdits, urls]);

  /* ---- Render previews whenever edits change ---- */

  const stale = items.find((item) => item.status === "ready" && item.working && item.edits && item.preview?.edits !== item.edits);
  const staleId = stale?.id;
  const staleWorking = stale?.working;
  const staleEdits = stale?.edits;
  const stalePreviewUrl = stale?.preview?.url;

  useEffect(() => {
    if (!staleId || !staleWorking || !staleEdits) return;
    let cancelled = false;
    const settle = (url: string | null) =>
      setItems((prev) => prev.map((item) => (item.id === staleId ? { ...item, preview: { url, edits: staleEdits } } : item)));

    renderPreviewUrl(staleWorking, staleEdits).then(
      (url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        urls.track(url);
        settle(url);
        urls.release(stalePreviewUrl);
      },
      // Fall back to the working copy rather than retrying forever.
      () => !cancelled && settle(null)
    );
    return () => {
      cancelled = true;
    };
  }, [staleId, staleWorking, staleEdits, stalePreviewUrl, urls]);

  /* ---- Actions ---- */

  const requestClose = useCallback(() => {
    if (exporting) return;
    if (items.some((item) => item.edited) && !window.confirm("Discard these photos and your edits?")) return;
    onCancel();
  }, [exporting, items, onCancel]);

  const removeCurrent = () => {
    if (!current || exporting) return;
    urls.release(current.working?.url);
    urls.release(current.preview?.url);
    const remaining = items.filter((item) => item.id !== current.id);
    if (remaining.length === 0) {
      onCancel();
      return;
    }
    setItems(remaining);
    setSelected(Math.min(index, remaining.length - 1));
  };

  const applyEdits = (id: string, edits: ImageEdits) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, edits, edited: true } : item)));
    setEditingId(null);
  };

  const handleConfirm = async () => {
    if (loading || exporting || ready.length === 0) return;
    setError("");
    setExporting({ done: 0, total: ready.length });
    const files: File[] = [];
    try {
      // Sequential on purpose: each export decodes a full-resolution original.
      for (const item of ready) {
        files.push(await exportEditedImage(item.file, item.edits!));
        setExporting({ done: files.length, total: ready.length });
      }
    } catch {
      setError("Some photos could not be processed. Remove them or try again.");
      setExporting(null);
      return;
    }
    onComplete(files);
  };

  const goTo = (next: number) => {
    setSelected(next);
    embla?.scrollTo(next);
  };

  const skipped = items.filter((item) => item.status === "error").length;
  const confirmText = exporting
    ? `Preparing ${Math.min(exporting.done + 1, exporting.total)} of ${exporting.total}…`
    : loading
      ? "Loading photos…"
      : confirmLabel;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Review photos"
      tabIndex={-1}
      onCancel={(event) => {
        // Escape closes the editor first, then the composer.
        event.preventDefault();
        if (editingId) setEditingId(null);
        else requestClose();
      }}
      onKeyDown={(event) => {
        if (editingId || exporting) return;
        if (event.key === "ArrowLeft") embla?.scrollPrev();
        if (event.key === "ArrowRight") embla?.scrollNext();
      }}
    >
      <div className={styles.shell}>
        <header className={styles.header}>
          <button type="button" className={styles.iconButton} onClick={requestClose} disabled={Boolean(exporting)} aria-label="Close">
            <X size={22} aria-hidden />
          </button>
          <p className={styles.counter} aria-live="polite">
            {items.length > 0 ? `${index + 1} of ${items.length}` : ""}
          </p>
          {allowRemove ? (
            <button type="button" className={styles.iconButton} onClick={removeCurrent} disabled={!current || Boolean(exporting)} aria-label="Remove this photo">
              <Trash2 size={20} aria-hidden />
            </button>
          ) : (
            <span className={styles.iconSpacer} />
          )}
        </header>

        {items.length > 1 && (
          <div className={styles.thumbs} role="tablist" aria-label="Selected photos">
            {items.map((item, i) => {
              const src = item.preview?.url ?? item.working?.url;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`Photo ${i + 1}`}
                  className={`${styles.thumb} ${i === index ? styles.thumbActive : ""}`}
                  onClick={() => goTo(i)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                  {src ? <img src={src} alt="" draggable={false} /> : <span className={styles.thumbPlaceholder} />}
                </button>
              );
            })}
          </div>
        )}

        <div className={styles.stage}>
          <div className={styles.viewport} ref={viewportRef}>
            <div className={styles.track}>
              {items.map((item, i) => {
                const src = item.preview?.url ?? item.working?.url;
                return (
                  <div key={item.id} className={styles.slide} aria-roledescription="slide" aria-label={`Photo ${i + 1} of ${items.length}`}>
                    <div className={styles.square}>
                      {item.status === "error" ? (
                        <p className={styles.slideError}>
                          This photo can’t be opened in your browser and will be skipped.
                          {allowRemove ? " Tap the bin to remove it." : ""}
                        </p>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- local object URL
                        src && <img src={src} alt={`Photo ${i + 1} as it will appear`} className={styles.squareImage} draggable={false} />
                      )}
                      {(item.status === "loading" || (item.status === "ready" && item.preview?.edits !== item.edits)) && (
                        <span className={styles.spinner} role="status" aria-label="Preparing preview" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <p className={styles.hint} role={error ? "alert" : undefined}>
          {error ||
            (skipped > 0
              ? `${skipped} photo${skipped > 1 ? "s" : ""} can’t be used and will be skipped.`
              : "Tap Edit to crop or blur logos.")}
        </p>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.editButton}
            onClick={() => current && setEditingId(current.id)}
            disabled={!current || current.status !== "ready" || Boolean(exporting)}
          >
            <Pencil size={18} aria-hidden /> Edit
          </button>
          <button
            type="button"
            className={styles.confirmButton}
            onClick={handleConfirm}
            disabled={loading || Boolean(exporting) || ready.length === 0}
          >
            {(exporting || loading) && <LoaderCircle size={18} className={styles.spin} aria-hidden />}
            {confirmText}
          </button>
        </footer>

        {editing?.working && editing.edits && (
          <ImageEditor
            key={editing.id}
            working={editing.working}
            edits={editing.edits}
            onCancel={() => setEditingId(null)}
            onApply={(edits) => applyEdits(editing.id, edits)}
          />
        )}
      </div>
    </dialog>
  );
}
