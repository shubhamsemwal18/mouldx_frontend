"use client";

import { useCallback, useEffect, useRef, useState, use } from "react";
import Image from "next/image";
import Link from "next/link";
import { Wrench } from "lucide-react";
import ReviewList from "@/app/components/reviews/ReviewList";
import styles from "./MouldDetail.module.css";
import { getApiErrorMessage } from "@/app/lib/api";
import { publicApi } from "@/app/lib/public-api";
import { useAuth } from "@/app/lib/auth-context";
import { isAdminUser } from "@/app/lib/auth-routing";
import { getBrandLogoOption } from "@/app/lib/brand-logo";
import type { Dimensions, Media, Mould, PublicProductDetail } from "@/app/lib/types";

const formatDimensions = (d?: Partial<Dimensions>) =>
  d?.length && d?.breadth && d?.height ? `${d.length} × ${d.breadth} × ${d.height} mm` : "—";

const dash = (value: string | number | undefined | null, suffix = "") =>
  value === undefined || value === null || value === "" ? "—" : `${value}${suffix}`;

const formatMoney = (value?: number) =>
  value === undefined ? "—" : `₹${value.toLocaleString("en-IN")}`;

interface GalleryItem {
  type: "image" | "video";
  src: string;
}

/** Images first, then videos, in the order the owner uploaded them. */
const toGallery = (images?: Media[] | null, videos?: Media[] | null): GalleryItem[] => [
  ...(images || []).filter((m) => m.url).map((m) => ({ type: "image" as const, src: m.url! })),
  ...(videos || []).filter((m) => m.url).map((m) => ({ type: "video" as const, src: m.url! })),
];

/** The host's own name for a mould. Older records may lack one. */
const getMouldName = (mould: Mould, index: number) =>
  mould.mouldNameOrId?.trim() || mould.component?.name || `Mould ${index + 1}`;

/** Tells the page how tall the fixed action bar is, so its bottom padding always clears it. */
const trackCtaBarHeight = (bar: HTMLDivElement | null) => {
  const page = bar?.parentElement;
  if (!bar || !page) return;

  const observer = new ResizeObserver(() => page.style.setProperty("--cta-bar-height", `${bar.offsetHeight}px`));
  observer.observe(bar);
  return () => {
    observer.disconnect();
    page.style.removeProperty("--cta-bar-height");
  };
};

export default function ProductDetailPage({
  params,
}: {
  // Carries the listing slug (the route segment is still named `id`).
  params: Promise<{ id: string }>;
}) {
  const { id: slug } = use(params);
  const { user, loading: authLoading } = useAuth();

  const [detail, setDetail] = useState<PublicProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 0 = Product, 1..N = Component 1..N
  const [activeTab, setActiveTab] = useState(0);
  // The mould whose media the gallery shows; null shows the product's own.
  const [galleryMouldId, setGalleryMouldId] = useState<string | null>(null);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const swipedRef = useRef(false);
  const recordedVisits = useRef(new Set<string>());

  useEffect(() => {
    let controller: AbortController | null = null;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      controller?.abort(); controller = new AbortController();
      const signal = controller.signal;
      publicApi.getProduct(slug, signal).then((data) => { if (!signal.aborted) setDetail(data); }).catch(() => { /* Checkout rechecks availability while offline. */ });
    };
    window.addEventListener("focus", refresh);
    return () => { controller?.abort(); window.removeEventListener("focus", refresh); };
  }, [slug]);

  useEffect(() => {
    let cancelled = false;

    const timer = window.setTimeout(() => {
      setLoading(true);

      publicApi
        .getProduct(slug)
        .then((data) => {
          if (!cancelled) {
            setDetail(data);
            setError("");
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setDetail(null);
            setError(getApiErrorMessage(err, "Listing not found"));
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  useEffect(() => {
    const productSlug = detail?.product.slug;
    if (!productSlug || recordedVisits.current.has(productSlug)) return;
    const timer = window.setTimeout(() => {
      const visitId = crypto.randomUUID();
      recordedVisits.current.add(productSlug);
      // Analytics must never block viewing or booking the product.
      publicApi.recordVisit(productSlug, visitId).catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [detail]);

  /** Image tabs: change the gallery only. */
  const selectGallery = useCallback((mouldId: string | null) => {
    setGalleryMouldId(mouldId);
    setActiveMediaIndex(0);
  }, []);

  /** Component tabs: change the details, and the gallery with them. */
  const selectTab = useCallback((index: number, mouldId: string | null) => {
    setActiveTab(index);
    selectGallery(mouldId);
  }, [selectGallery]);

  if (loading) {
    return (
      <div className={styles.notFoundWrap}>
        <p className={styles.notFoundText}>Loading listing…</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className={styles.notFoundWrap}>
        <p className={styles.notFoundText}>{error || "Mould not found."}</p>
        <Link href="/explore" className={styles.notFoundLink}>
          ← Back to Explore
        </Link>
      </div>
    );
  }

  const { product, moulds } = detail;
  const underMaintenance = product.availability === "maintenance";
  // Component tabs only exist when the listing has more than one component.
  const components = moulds.filter((mould) => Boolean(mould.component?.name));
  const hasComponents = components.length > 0;
  const activeComponent: Mould | null = activeTab > 0 ? components[activeTab - 1] ?? null : null;
  const singleMould = !hasComponents ? moulds[0] ?? null : null;

  const tabs = [
    { label: "Product", mouldId: null },
    ...components.map((mould, i) => ({ label: mould.component?.name || `Component ${i + 1}`, mouldId: mould._id })),
  ];

  // A mould tab shows that mould's own gallery; the product tab shows the
  // product gallery.
  const galleryMould = moulds.find((mould) => mould._id === galleryMouldId) ?? null;
  const media = galleryMould
    ? toGallery(galleryMould.images, galleryMould.videos)
    : toGallery(product.images, product.videos);
  const galleryKey = galleryMould?._id ?? "product";
  const galleryTabs = [
    { id: null, label: "Product" },
    ...moulds.map((mould, i) => ({ id: mould._id, label: getMouldName(mould, i) })),
  ];
  // Keep room for the thumbnails when any tab has them, so switching never moves the page.
  const reserveThumbs = [product, ...moulds].some(({ images, videos }) => toGallery(images, videos).length > 1);
  const showThumbs = media.length > 1 || (reserveThumbs && galleryMould !== null && media.length === 1);

  const galleryLabel = galleryMould ? getMouldName(galleryMould, moulds.indexOf(galleryMould)) : product.name;
  const safeMediaIndex = Math.min(activeMediaIndex, Math.max(media.length - 1, 0));
  const activeMedia = media[safeMediaIndex];

  // Only images can be opened in the zoom viewer (videos keep their own controls).
  const lightboxImages = media.filter((item) => item.type === "image").map((item) => item.src);
  const lightboxStartIndex = Math.max(
    lightboxImages.findIndex((src) => src === activeMedia?.src),
    0
  );

  const specSource = activeComponent ?? singleMould ?? moulds[0] ?? null;
  const quickSpecs = specSource
    ? [
        { label: "Tonnage", value: dash(specSource.recommendedMachineTonnage, "T") },
        { label: "Cavities", value: dash(specSource.cavities) },
        ...(typeof specSource.coolingLines === "number"
          ? [{ label: "Cooling lines", value: dash(specSource.coolingLines) }]
          : []),
        { label: "Cycle", value: dash(specSource.expectedCycleTime, "s") },
      ]
    : [];

  const goToMedia = (index: number) => {
    if (index < 0 || index >= media.length) return;
    setActiveMediaIndex(index);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const SWIPE_THRESHOLD = 40;
    if (deltaX > SWIPE_THRESHOLD) {
      swipedRef.current = true;
      goToMedia(safeMediaIndex - 1);
    } else if (deltaX < -SWIPE_THRESHOLD) {
      swipedRef.current = true;
      goToMedia(safeMediaIndex + 1);
    }
    if (swipedRef.current) {
      // A swipe must not be mistaken for a tap that opens the viewer.
      window.setTimeout(() => {
        swipedRef.current = false;
      }, 300);
    }
    touchStartX.current = null;
  };

  const openLightbox = () => {
    if (swipedRef.current) return;
    if (activeMedia?.type !== "image" || lightboxImages.length === 0) return;
    setLightboxOpen(true);
  };

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <div className={styles.layout}>
          {/* ---------- Gallery (changes with the selected tab) ---------- */}
          <div className={styles.gallery}>
            <div
              className={styles.galleryMain}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {activeMedia ? (
                activeMedia.type === "image" ? (
                  <Image
                    key={`${galleryKey}-${safeMediaIndex}`}
                    src={activeMedia.src}
                    alt={`${galleryLabel} photo ${safeMediaIndex + 1}`}
                    fill
                    sizes="(max-width: 1023px) 100vw, 520px"
                    className={styles.galleryImage}
                    priority
                  />
                ) : (
                  <video
                    key={`${galleryKey}-${safeMediaIndex}`}
                    src={activeMedia.src}
                    controls
                    playsInline
                    preload="metadata"
                    className={styles.galleryVideo}
                  />
                )
              ) : galleryMould ? (
                <p className={styles.galleryEmpty}>No images available</p>
              ) : (
                <div className={styles.galleryVideoWrap} aria-hidden />
              )}

              {/* Click the main image to open the zoom viewer */}
              {activeMedia?.type === "image" && (
                <>
                  <button
                    type="button"
                    className={styles.galleryZoomHit}
                    onClick={openLightbox}
                    aria-label="Open image in full screen to zoom"
                  />
                  <span className={styles.galleryZoomHint} aria-hidden>
                    <svg
                      width={16}
                      height={16}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      <line x1="11" y1="8" x2="11" y2="14" />
                      <line x1="8" y1="11" x2="14" y2="11" />
                    </svg>
                  </span>
                </>
              )}

              {media.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goToMedia(safeMediaIndex - 1)}
                    disabled={safeMediaIndex === 0}
                    className={`${styles.galleryNav} ${styles.galleryNavLeft}`}
                    aria-label="Previous media"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => goToMedia(safeMediaIndex + 1)}
                    disabled={safeMediaIndex === media.length - 1}
                    className={`${styles.galleryNav} ${styles.galleryNavRight}`}
                    aria-label="Next media"
                  >
                    ›
                  </button>
                </>
              )}

              {activeMedia && (
                <span className={styles.galleryCounter}>
                  {activeMedia.type === "video" ? "Video" : "Photo"} · {safeMediaIndex + 1}/
                  {media.length}
                </span>
              )}
            </div>

            {showThumbs && (
              <div key={galleryKey} className={styles.thumbStrip}>
                {media.map((item, index) => (
                  <button
                    key={`${item.type}-${index}`}
                    type="button"
                    onClick={() => goToMedia(index)}
                    className={`${styles.thumb} ${
                      index === safeMediaIndex ? styles.thumbActive : ""
                    }`}
                    aria-label={`View ${item.type} ${index + 1}`}
                  >
                    {item.type === "image" ? (
                      <Image src={item.src} alt="" fill sizes="80px" className={styles.thumbImage} />
                    ) : (
                      <span className={styles.thumbPlay}>▶</span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {!showThumbs && reserveThumbs && (
              <div className={styles.thumbStrip} aria-hidden>
                <span className={`${styles.thumb} ${styles.thumbSpacer}`} />
              </div>
            )}

            {/* Whose images the gallery shows: the product's or one mould's */}
            {moulds.length > 0 && (
              <div className={styles.galleryTabs} role="tablist" aria-label="Choose images">
                {galleryTabs.map(({ id, label }) => {
                  const active = id === (galleryMould?._id ?? null);
                  return (
                    <button
                      key={id ?? "product"}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectGallery(id)}
                      className={`${styles.galleryTab} ${active ? styles.tabBtnActive : ""}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ---------- Details column ---------- */}
          <div className={styles.info}>
            {/* Title + quick specs + price */}
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{product.name}</h1>
            </div>

            <p className={styles.metaRow}>
              {[product.code, product.category?.title, product.subCategory?.title]
                .filter(Boolean)
                .join(" · ")}
            </p>

            {quickSpecs.length > 0 && (
              <div className={styles.quickSpecs}>
                {quickSpecs.map((spec) => (
                  <div key={spec.label} className={styles.quickSpecCard}>
                    <p className={styles.quickSpecValue}>{spec.value}</p>
                    <p className={styles.quickSpecLabel}>{spec.label}</p>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.priceRow}>
              <p className={styles.priceValue}>
                {formatMoney(product.pricing?.perDayCharges)}
                <span className={styles.pricePeriod}> / day</span>
              </p>
            </div>

            {/* Tabs: Product + one tab per component */}
            {hasComponents && (
              <div className={styles.tabsRow} role="tablist">
                {tabs.map((tab, index) => (
                  <button
                    key={`${tab.label}-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === index}
                    onClick={() => selectTab(index, tab.mouldId)}
                    className={`${styles.tabBtn} ${activeTab === index ? styles.tabBtnActive : ""}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Product tab */}
            {activeTab === 0 && (
              <>
                <Section key="product" title="Product Details">
                  <Row label="Product Name" value={product.name} />
                  <Row label="Category" value={dash(product.category?.title)} />
                  <Row label="Sub Category" value={dash(product.subCategory?.title)} />
                  <Row label="Dimensions (L × B × H)" value={formatDimensions(product.dimensions)} />
                  <Row label="Weight" value={dash(product.weight, " g")} />
                  <Row label="Material" value={dash(product.material)} />
                  <Row label="Surface Finish" value={dash(product.surfaceFinish)} />
                  <Row
                    label="Per Day Rental Charges"
                    value={formatMoney(product.pricing?.perDayCharges)}
                  />
                  <Row
                    label="Security Deposit (MouldX payments only)"
                    value={formatMoney(product.pricing?.securityDeposit)}
                    isLast
                  />
                </Section>

                {/* Single mould: mould details follow the product details */}
                {singleMould && (
                  <Section key="single-mould" title="Mould Details">
                    <MouldRows mould={singleMould} />
                  </Section>
                )}
              </>
            )}

            {/* Component tabs */}
            {activeComponent && (
              <>
                <Section key={`${activeComponent._id}-component`} title="Component Details">
                  <Row label="Component Name" value={dash(activeComponent.component?.name)} />
                  <Row
                    label="Dimensions (L × B × H)"
                    value={formatDimensions(activeComponent.component?.dimensions)}
                  />
                  <Row label="Weight" value={dash(activeComponent.component?.weight, " g")} />
                  <Row
                    label="Surface Finish"
                    value={dash(activeComponent.component?.surfaceFinish)}
                    isLast
                  />
                </Section>

                <Section key={`${activeComponent._id}-mould`} title="Mould Details">
                  <MouldRows mould={activeComponent} />
                </Section>
              </>
            )}
          </div>
        </div>

        {/* ---------- Ratings & Reviews: always last, below every detail section ---------- */}
        <Section
          title="Ratings & Reviews"
          bodyClassName={styles.reviewsBody}
        >
          <ReviewList scope="product" slug={product.slug} />
        </Section>
      </div>

      {!authLoading && !isAdminUser(user) && <div ref={trackCtaBarHeight} className={styles.ctaBar} data-bottom-bar>
        {underMaintenance ? <div className={styles.maintenanceNotice} role="status"><Wrench size={19} aria-hidden="true" /><span><strong>Under maintenance</strong><span>This product is temporarily unavailable for new bookings.</span></span></div> : <Link
          href={`/explore/${product.slug}/dates`}
          className={`${styles.ctaBtn} flex items-center justify-center no-underline btn-primary`}
        >
          Select Dates →
        </Link>}
      </div>}

      {/* ---------- Zoomable image viewer ---------- */}
      {lightboxOpen && lightboxImages.length > 0 && (
        <ImageLightbox
          images={lightboxImages}
          startIndex={lightboxStartIndex}
          alt={galleryLabel}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
}

/* =====================================================================
   IMAGE LIGHTBOX (zoom in / zoom out modal)
===================================================================== */
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.5;

function ImageLightbox({
  images,
  startIndex,
  alt,
  onClose,
}: {
  images: string[];
  startIndex: number;
  alt: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);

  // Keep the picture from being dragged completely out of view.
  const clampOffset = useCallback((x: number, y: number, s: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const maxX = rect ? (rect.width * (s - 1)) / 2 : 0;
    const maxY = rect ? (rect.height * (s - 1)) / 2 : 0;
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }, []);

  const applyZoom = useCallback(
    (next: number) => {
      const s = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
      setScale(s);
      setOffset((prev) => (s === 1 ? { x: 0, y: 0 } : clampOffset(prev.x, prev.y, s)));
    },
    [clampOffset]
  );

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= images.length) return;
      setIndex(next);
      setScale(1);
      setOffset({ x: 0, y: 0 });
    },
    [images.length]
  );

  // Lock the page scroll while the viewer is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard: Esc closes, arrows change image, + / - / 0 control zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goTo(index - 1);
      else if (e.key === "ArrowRight") goTo(index + 1);
      else if (e.key === "+" || e.key === "=") applyZoom(scale + ZOOM_STEP);
      else if (e.key === "-") applyZoom(scale - ZOOM_STEP);
      else if (e.key === "0") resetZoom();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, goTo, applyZoom, resetZoom, index, scale]);

  /* ----- Mouse wheel zoom ----- */
  const handleWheel = (e: React.WheelEvent) => {
    applyZoom(scale + (e.deltaY < 0 ? 0.25 : -0.25));
  };

  /* ----- Drag to pan (only while zoomed in) ----- */
  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (scale <= 1 || pinchRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || pinchRef.current) return;
    setOffset(
      clampOffset(
        drag.originX + (e.clientX - drag.startX),
        drag.originY + (e.clientY - drag.startY),
        scale
      )
    );
  };

  const endDrag = (e: React.PointerEvent<HTMLImageElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  /* ----- Pinch to zoom (touch devices) ----- */
  const touchDistance = (e: React.TouchEvent) => {
    const [a, b] = [e.touches[0], e.touches[1]];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchRef.current = { distance: touchDistance(e), scale };
      dragRef.current = null;
      setDragging(false);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const ratio = touchDistance(e) / pinchRef.current.distance;
      applyZoom(pinchRef.current.scale * ratio);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) pinchRef.current = null;
  };

  const zoomPercent = Math.round(scale * 100);

  return (
    <div
      className={styles.lightbox}
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} image viewer`}
    >
      <div className={styles.lightboxTopBar}>
        <span className={styles.lightboxCount}>
          {index + 1} / {images.length}
        </span>
        <button
          type="button"
          className={styles.lightboxClose}
          onClick={onClose}
          aria-label="Close image viewer"
        >
          ✕
        </button>
      </div>

      <div
        ref={stageRef}
        className={styles.lightboxStage}
        onClick={(e) => {
          // Click on the dark area (not the picture) closes the viewer
          if (e.target === e.currentTarget) onClose();
        }}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={images[index]}
          alt={`${alt} photo ${index + 1}`}
          draggable={false}
          className={`${styles.lightboxImage} ${scale > 1 ? styles.lightboxImageZoomed : ""}`}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transition: dragging ? "none" : "transform 0.15s ease-out",
          }}
          onDoubleClick={() => (scale > 1 ? resetZoom() : applyZoom(2))}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />

        {images.length > 1 && (
          <>
            <button
              type="button"
              className={`${styles.lightboxNav} ${styles.lightboxNavLeft}`}
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label="Previous image"
            >
              ‹
            </button>
            <button
              type="button"
              className={`${styles.lightboxNav} ${styles.lightboxNavRight}`}
              onClick={() => goTo(index + 1)}
              disabled={index === images.length - 1}
              aria-label="Next image"
            >
              ›
            </button>
          </>
        )}
      </div>

      <div className={styles.lightboxControls}>
        <button
          type="button"
          className={styles.lightboxCtrlBtn}
          onClick={() => applyZoom(scale - ZOOM_STEP)}
          disabled={scale <= ZOOM_MIN}
          aria-label="Zoom out"
        >
          −
        </button>
        <span className={styles.lightboxZoomLabel}>{zoomPercent}%</span>
        <button
          type="button"
          className={styles.lightboxCtrlBtn}
          onClick={() => applyZoom(scale + ZOOM_STEP)}
          disabled={scale >= ZOOM_MAX}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className={`${styles.lightboxCtrlBtn} ${styles.lightboxResetBtn}`}
          onClick={resetZoom}
          disabled={scale === 1}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   SMALL PIECES
===================================================================== */
function Section({
  title,
  children,
  defaultOpen = true,
  className = "",
  bodyClassName = "",
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`${styles.section} ${className}`}>
      <button
        type="button"
        className={styles.sectionHeader}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className={styles.sectionTitle}>{title}</span>
        <span
          className={`${styles.sectionChevron} ${open ? styles.sectionChevronOpen : ""}`}
          aria-hidden
        >
          ▾
        </span>
      </button>
      {open && <div className={`${styles.sectionBody} ${bodyClassName}`}>{children}</div>}
    </div>
  );
}

function MouldRows({ mould }: { mould: Mould }) {
  return (
    <>
      <Row label="Mould Name / ID" value={dash(mould.mouldNameOrId)} />
      <Row label="Mould Type" value={dash(mould.mouldType)} />
      <Row label="No. Of Inserts" value={dash(mould.numberOfInserts)} />
      <Row label="Dimensions (L × B × H)" value={formatDimensions(mould.dimensions)} />
      <Row label="Weight" value={dash(mould.weight, " kg")} />
      <Row label="No. of Cavities / Core" value={dash(mould.cavities)} />
      <Row label="No. of cooling lines" value={dash(mould.coolingLines)} />
      <Row
        label="Expected Cycle Time (virgin material)"
        value={dash(mould.expectedCycleTime, " s")}
      />
      <Row
        label="Recommended Machine Tonnage"
        value={dash(mould.recommendedMachineTonnage, " T")}
      />
      <Row label="Hot/Cold Runner" value={dash(mould.runnerType)} />
      <Row
        label="Changeable Logo"
        value={getBrandLogoOption(mould.changeableBrandLogo)}
        isLast
      />
    </>
  );
}

function Row({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <div className={`${styles.detailRow} ${isLast ? styles.detailRowLast : ""}`}>
      <span className={styles.detailLabel}>{label}</span>
      <span className={styles.detailValue}>{value}</span>
    </div>
  );
}