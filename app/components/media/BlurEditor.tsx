"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { Image as KonvaImage, Layer, Stage, Transformer } from "react-konva";
import { Minus, Plus, SquareDashed, Trash2 } from "lucide-react";
import {
  fromCropSpace,
  nextEditId,
  releaseCanvas,
  renderBlurLayers,
  toCropSpace,
  type BlurRegion,
  type Rect,
  type WorkingCopy,
} from "@/app/lib/image-edit";
import styles from "./ImageComposer.module.css";

// Lets a second finger start a pinch while the first is already dragging.
Konva.hitOnDragEnabled = true;

const EDITOR_MAX_SIDE = 1600;
const MAX_ZOOM = 6;
/** Smallest blur box, as a fraction of the visible square. */
const MIN_REGION = 0.02;
/** Smallest box handle drag, in screen pixels. */
const MIN_BOX_PX = 20;

interface Layers {
  base: HTMLCanvasElement;
  blurred: HTMLCanvasElement;
}

interface View {
  zoom: number;
  x: number;
  y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps the zoomed square covering the viewport, never revealing empty space. */
const clampView = (view: View, side: number): View => {
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const min = side - side * zoom;
  return { zoom, x: clamp(view.x, min, 0), y: clamp(view.y, min, 0) };
};

/** Points a box's blurred texture at exactly the pixels beneath it. */
function setBox(node: Konva.Image, x: number, y: number, width: number, height: number) {
  node.position({ x, y });
  node.size({ width, height });
  node.scale({ x: 1, y: 1 });
  node.crop({ x, y, width, height });
};

export default function BlurEditor({
  working,
  crop,
  blurs,
  onChange,
}: {
  working: WorkingCopy;
  crop: Rect;
  blurs: BlurRegion[];
  onChange: (blurs: BlurRegion[]) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const nodes = useRef(new Map<string, Konva.Image>());
  const pinch = useRef<{ distance: number; center: { x: number; y: number } } | null>(null);

  const [layers, setLayers] = useState<Layers | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [side, setSide] = useState(0);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let created: Layers | null = null;
    renderBlurLayers(working, crop, EDITOR_MAX_SIDE).then(
      (result) => {
        created = result;
        if (cancelled) {
          releaseCanvas(result.base);
          releaseCanvas(result.blurred);
        } else {
          setLayers(result);
        }
      },
      () => {
        if (!cancelled) setLoadError(true);
      }
    );
    return () => {
      cancelled = true;
      if (created) {
        releaseCanvas(created.base);
        releaseCanvas(created.blurred);
      }
    };
  }, [working, crop]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const observer = new ResizeObserver(([entry]) => {
      // Resizes are rare (rotation, desktop window); start again fully zoomed out.
      setSide(Math.floor(Math.min(entry.contentRect.width, entry.contentRect.height)));
      setView({ zoom: 1, x: 0, y: 0 });
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  const size = layers?.base.width ?? 1;
  const scale = side > 0 ? (side / size) * view.zoom : 1;

  /** Visible regions in canvas pixels; boxes outside the current crop stay saved but hidden. */
  const regions = useMemo(
    () =>
      blurs
        .map((region) => {
          const r = toCropSpace(region, crop);
          return { id: region.id, x: r.x * size, y: r.y * size, width: r.width * size, height: r.height * size };
        })
        .filter((r) => r.x < size && r.y < size && r.x + r.width > 0 && r.y + r.height > 0),
    [blurs, crop, size]
  );

  const visibleSelectedId = regions.some((r) => r.id === selectedId) ? selectedId : null;

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const node = visibleSelectedId ? nodes.current.get(visibleSelectedId) : undefined;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [visibleSelectedId, regions, layers]);

  /** Moving keeps the box's size and stops it at the photo's edges. */
  const clampMove = useCallback(
    (node: Konva.Image) => {
      const width = node.width();
      const height = node.height();
      setBox(node, clamp(node.x(), 0, size - width), clamp(node.y(), 0, size - height), width, height);
    },
    [size]
  );

  /**
   * Resizing scales the node; fold the scale back into its size (so the
   * texture is re-cropped rather than stretched) and trim it to the photo.
   */
  const clampResize = useCallback(
    (node: Konva.Image) => {
      const minSide = MIN_REGION * size;
      const left = clamp(node.x(), 0, size - minSide);
      const top = clamp(node.y(), 0, size - minSide);
      const right = clamp(node.x() + node.width() * node.scaleX(), left + minSide, size);
      const bottom = clamp(node.y() + node.height() * node.scaleY(), top + minSide, size);
      setBox(node, left, top, right - left, bottom - top);
    },
    [size]
  );

  const commit = useCallback(
    (node: Konva.Image) => {
      const id = node.id();
      const rect = fromCropSpace(
        { x: node.x() / size, y: node.y() / size, width: node.width() / size, height: node.height() / size },
        crop
      );
      onChange(blurs.map((region) => (region.id === id ? { id, ...rect } : region)));
    },
    [blurs, crop, onChange, size]
  );

  const zoomBy = useCallback(
    (factor: number, point?: { x: number; y: number }) => {
      const anchor = point ?? { x: side / 2, y: side / 2 };
      setView((v) => {
        const zoom = clamp(v.zoom * factor, 1, MAX_ZOOM);
        const k = zoom / v.zoom;
        return clampView({ zoom, x: anchor.x - (anchor.x - v.x) * k, y: anchor.y - (anchor.y - v.y) * k }, side);
      });
    },
    [side]
  );

  const addRegion = () => {
    // Centre a new box in whatever part of the photo is currently zoomed into.
    const visible = side / scale;
    const box = visible * 0.3;
    const cx = -view.x / scale + visible / 2;
    const cy = -view.y / scale + visible / 2;
    const id = nextEditId("blur");
    const rect = fromCropSpace({ x: (cx - box / 2) / size, y: (cy - box / 2) / size, width: box / size, height: box / size }, crop);
    onChange([...blurs, { id, ...rect }]);
    setSelectedId(id);
  };

  const removeSelected = () => {
    if (!visibleSelectedId) return;
    onChange(blurs.filter((region) => region.id !== visibleSelectedId));
    setSelectedId(null);
  };

  const handleTouchMove = (event: KonvaEventObject<TouchEvent>) => {
    const [first, second] = Array.from(event.evt.touches);
    if (!first || !second) return;
    event.evt.preventDefault();

    const stage = event.target.getStage();
    if (!stage) return;
    // Two fingers always zoom: cancel any pan or box drag the first finger began.
    if (stage.isDragging()) stage.stopDrag();
    nodes.current.forEach((node) => node.isDragging() && node.stopDrag());

    const bounds = stage.container().getBoundingClientRect();
    const a = { x: first.clientX - bounds.left, y: first.clientY - bounds.top };
    const b = { x: second.clientX - bounds.left, y: second.clientY - bounds.top };
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const distance = Math.hypot(a.x - b.x, a.y - b.y);

    const previous = pinch.current;
    pinch.current = { distance, center };
    if (!previous || previous.distance === 0) return;

    setView((v) => {
      const zoom = clamp(v.zoom * (distance / previous.distance), 1, MAX_ZOOM);
      const k = zoom / v.zoom;
      return clampView(
        { zoom, x: center.x - (previous.center.x - v.x) * k, y: center.y - (previous.center.y - v.y) * k },
        side
      );
    });
  };

  const handleWheel = (event: KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const pointer = event.target.getStage()?.getPointerPosition();
    zoomBy(event.evt.deltaY > 0 ? 1 / 1.12 : 1.12, pointer ?? undefined);
  };

  const deselect = (event: KonvaEventObject<Event>) => {
    if (event.target === event.target.getStage() || event.target.name() === "base") setSelectedId(null);
  };

  return (
    <>
      <div
        ref={wrapperRef}
        className={styles.blurStage}
        tabIndex={-1}
        onKeyDown={(event) => {
          if ((event.key === "Delete" || event.key === "Backspace") && visibleSelectedId) {
            event.preventDefault();
            removeSelected();
          }
        }}
      >
        {loadError ? (
          <p className={styles.toolMessage}>This photo could not be prepared for editing.</p>
        ) : !layers || side === 0 ? (
          <span className={styles.spinner} role="status" aria-label="Preparing photo" />
        ) : (
          <Stage
            width={side}
            height={side}
            scaleX={scale}
            scaleY={scale}
            x={view.x}
            y={view.y}
            draggable={view.zoom > 1}
            dragBoundFunc={(pos) => {
              const v = clampView({ zoom: view.zoom, x: pos.x, y: pos.y }, side);
              return { x: v.x, y: v.y };
            }}
            onDragEnd={(event) => {
              if (event.target === event.target.getStage()) {
                const stage = event.target;
                setView((v) => clampView({ ...v, x: stage.x(), y: stage.y() }, side));
              }
            }}
            onTouchMove={handleTouchMove}
            onTouchEnd={(event) => {
              if (event.evt.touches.length < 2) pinch.current = null;
            }}
            onWheel={handleWheel}
            onMouseDown={deselect}
            onTouchStart={deselect}
          >
            <Layer>
              <KonvaImage name="base" image={layers.base} width={size} height={size} />
              {regions.map((region) => (
                <KonvaImage
                  key={region.id}
                  id={region.id}
                  ref={(node) => {
                    if (node) nodes.current.set(region.id, node);
                    else nodes.current.delete(region.id);
                  }}
                  image={layers.blurred}
                  x={region.x}
                  y={region.y}
                  width={region.width}
                  height={region.height}
                  crop={{ x: region.x, y: region.y, width: region.width, height: region.height }}
                  stroke={region.id === visibleSelectedId ? "#3b82f6" : "rgba(255,255,255,0.85)"}
                  strokeWidth={3}
                  strokeScaleEnabled={false}
                  dash={region.id === visibleSelectedId ? undefined : [6, 4]}
                  draggable
                  onMouseDown={() => setSelectedId(region.id)}
                  onTouchStart={() => setSelectedId(region.id)}
                  onDragMove={(event) => clampMove(event.target as Konva.Image)}
                  onDragEnd={(event) => commit(event.target as Konva.Image)}
                  onTransform={(event) => clampResize(event.target as Konva.Image)}
                  onTransformEnd={(event) => commit(event.target as Konva.Image)}
                />
              ))}
              <Transformer
                ref={transformerRef}
                rotateEnabled={false}
                flipEnabled={false}
                keepRatio={false}
                ignoreStroke
                anchorSize={16}
                anchorCornerRadius={8}
                anchorStroke="#3b82f6"
                anchorFill="#ffffff"
                borderStroke="#3b82f6"
                borderStrokeWidth={1.5}
                enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right", "middle-left", "middle-right", "top-center", "bottom-center"]}
                boundBoxFunc={(oldBox, newBox) =>
                  Math.abs(newBox.width) < MIN_BOX_PX || Math.abs(newBox.height) < MIN_BOX_PX ? oldBox : newBox
                }
              />
            </Layer>
          </Stage>
        )}
      </div>

      <div className={styles.toolBar}>
        <p className={styles.toolHint}>
          {blurs.length === 0
            ? "Add a blur box and drag it over logos, names or numbers. Pinch to zoom in."
            : "Drag a box to move it, pull its handles to resize. Pinch to zoom."}
        </p>
        <div className={styles.toolRow}>
          <button type="button" className={styles.toolButton} onClick={() => zoomBy(1 / 1.5)} disabled={view.zoom <= 1} aria-label="Zoom out">
            <Minus size={18} aria-hidden />
          </button>
          <button type="button" className={`${styles.toolButton} ${styles.toolButtonPrimary}`} onClick={addRegion} disabled={!layers}>
            <SquareDashed size={18} aria-hidden /> Add blur
          </button>
          <button type="button" className={styles.toolButton} onClick={removeSelected} disabled={!visibleSelectedId}>
            <Trash2 size={18} aria-hidden /> Remove
          </button>
          <button type="button" className={styles.toolButton} onClick={() => zoomBy(1.5)} disabled={view.zoom >= MAX_ZOOM} aria-label="Zoom in">
            <Plus size={18} aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}
