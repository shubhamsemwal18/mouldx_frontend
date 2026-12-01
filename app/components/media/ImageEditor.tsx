"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Crop, Droplets, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import {
  defaultCrop,
  MAX_CROP_ZOOM,
  type BlurRegion,
  type ImageEdits,
  type Rect,
  type WorkingCopy,
} from "@/app/lib/image-edit";
import styles from "./ImageComposer.module.css";

// Konva only downloads once someone opens the blur tool.
const BlurEditor = dynamic(() => import("./BlurEditor"), {
  ssr: false,
  loading: () => (
    <div className={styles.blurStage}>
      <span className={styles.spinner} role="status" aria-label="Loading blur tool" />
    </div>
  ),
});

type Tool = "crop" | "blur";

const toPercent = (rect: Rect): Area => ({
  x: rect.x * 100,
  y: rect.y * 100,
  width: rect.width * 100,
  height: rect.height * 100,
});

const fromPercent = (area: Area): Rect => ({
  x: area.x / 100,
  y: area.y / 100,
  width: area.width / 100,
  height: area.height / 100,
});

function CropTool({
  working,
  crop,
  onChange,
}: {
  working: WorkingCopy;
  crop: Rect;
  onChange: (crop: Rect) => void;
}) {
  const [position, setPosition] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  // Remounting is the supported way to move the cropper to a new initial area.
  const [resetKey, setResetKey] = useState(0);

  return (
    <>
      <div className={styles.cropArea}>
        <Cropper
          key={resetKey}
          image={working.url}
          crop={position}
          zoom={zoom}
          minZoom={1}
          maxZoom={MAX_CROP_ZOOM}
          aspect={1}
          showGrid
          restrictPosition
          initialCroppedAreaPercentages={toPercent(crop)}
          onCropChange={setPosition}
          onZoomChange={setZoom}
          // Not onCropComplete: on load it reports the default crop, and a
          // restored crop at zoom 1 is only ever reported through this callback.
          onCropAreaChange={(area) => onChange(fromPercent(area))}
          mediaProps={{ alt: "Photo being cropped" }}
        />
      </div>

      <div className={styles.toolBar}>
        {/* <p className={styles.toolHint}>Drag to reposition. Everything inside the square is what buyers will see.</p> */}
        <div className={styles.toolRow}>
          <ZoomOut size={18} aria-hidden className={styles.sliderIcon} />
          <input
            type="range"
            className={styles.slider}
            min={1}
            max={MAX_CROP_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            aria-label="Zoom"
          />
          <ZoomIn size={18} aria-hidden className={styles.sliderIcon} />
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => {
              onChange(defaultCrop(working.width, working.height));
              setPosition({ x: 0, y: 0 });
              setZoom(1);
              setResetKey((key) => key + 1);
            }}
          >
            <RotateCcw size={16} aria-hidden /> Reset
          </button>
        </div>
      </div>
    </>
  );
}

/** Full-screen crop and blur editor for one photo. Edits apply only on Done. */
export default function ImageEditor({
  working,
  edits,
  onCancel,
  onApply,
}: {
  working: WorkingCopy;
  edits: ImageEdits;
  onCancel: () => void;
  onApply: (edits: ImageEdits) => void;
}) {
  const [tool, setTool] = useState<Tool>("crop");
  const [crop, setCrop] = useState<Rect>(edits.crop);
  const [blurs, setBlurs] = useState<BlurRegion[]>(edits.blurs);

  return (
    <section className={styles.editor} aria-label="Edit photo">
      <header className={styles.editorHeader}>
        <button type="button" className={styles.textButton} onClick={onCancel}>
          Cancel
        </button>
        <h2 className={styles.editorTitle}>{tool === "crop" ? "Crop" : "Blur"}</h2>
        <button
          type="button"
          className={`${styles.textButton} ${styles.textButtonPrimary}`}
          onClick={() => onApply({ crop, blurs })}
        >
          Done
        </button>
      </header>

      <div className={styles.editorBody}>
        {tool === "crop" ? (
          <CropTool working={working} crop={crop} onChange={setCrop} />
        ) : (
          <BlurEditor working={working} crop={crop} blurs={blurs} onChange={setBlurs} />
        )}
      </div>

      <nav className={styles.tabs} aria-label="Editing tools">
        <button
          type="button"
          className={`${styles.tab} ${tool === "crop" ? styles.tabActive : ""}`}
          aria-pressed={tool === "crop"}
          onClick={() => setTool("crop")}
        >
          <Crop size={20} aria-hidden />
          Crop
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tool === "blur" ? styles.tabActive : ""}`}
          aria-pressed={tool === "blur"}
          onClick={() => setTool("blur")}
        >
          <Droplets size={20} aria-hidden />
          Blur{blurs.length > 0 ? ` (${blurs.length})` : ""}
        </button>
      </nav>
    </section>
  );
}
