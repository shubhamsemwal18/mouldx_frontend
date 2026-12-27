"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "./ProductDetails.module.css";
import type { ComposerInput } from "@/app/components/media/ImageComposer";
import { getEditSource } from "@/app/lib/image-edit";
import { getApiErrorMessage } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth-context";
import { BRAND_LOGO_OPTIONS, DEFAULT_BRAND_LOGO, getBrandLogoOption, type BrandLogoOption } from "@/app/lib/brand-logo";
import { categoryApi, type PublishedCategory } from "@/app/lib/category-api";
import {
  formatBytes,
  getUploadRejection,
  MAX_UPLOAD_BYTES,
  uploadListingMedia,
} from "@/app/lib/media-api";
import { productApi, type MouldInput, type ProductWritePayload } from "@/app/lib/product-api";
import type { MouldType, RunnerType } from "@/app/lib/types";

const REGEX = {
  name: /^[a-zA-Z0-9\s.,'\-()]{2,80}$/,
  mouldNameOrId: /^[a-zA-Z0-9\s.,'\-·]{3,80}$/,
  text: /^[a-zA-Z0-9\s.,'\-\/]{2,60}$/,
  posInt: /^[1-9]\d*$/,
  posDec: /^\d+(\.\d{1,2})?$/,
};

const MOULD_TYPES: MouldType[] = ["Injection", "Blow", "Die-Cast", "Compression"];
const RUNNER_TYPES: RunnerType[] = ["Hot Runner", "Cold Runner"];
const MAX_COMPONENTS = 10;

interface Option {
  value: string;
  label: string;
}

const toOptions = (values: readonly string[]): Option[] =>
  values.map((value) => ({ value, label: value }));

const PRODUCT_SURFACE_FINISH_OPTIONS = toOptions(["Gloss", "Matte", "Gloss & Matte"]);

const toCategoryOptions = (categories: PublishedCategory[]): Option[] =>
  categories.map((category) => ({ value: category._id, label: category.title }));

const toStoredMedia = (media?: { _id: string; url?: string; originalName?: string }[] | null): MediaItem[] =>
  (media || []).map((item) => ({
    mediaId: item._id,
    previewUrl: item.url,
    name: item.originalName,
  }));

const str = (value: number | undefined | null): string =>
  value === undefined || value === null ? "" : String(value);

const num = (value: string): number | undefined => {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/** The first item in a gallery is the cover, so marking a cover moves it to the front. */
const moveToFront = (items: MediaItem[], index: number): MediaItem[] =>
  index <= 0 || index >= items.length
    ? items
    : [items[index], ...items.filter((_, i) => i !== index)];

interface Coords {
  lat: number;
  lng: number;
}

interface MediaItem {
  file?: File;
  mediaId?: string;
  previewUrl?: string;
  name?: string;
}

type LocationStatus = "idle" | "fetching" | "done" | "denied";

interface ProductState {
  productName: string;
  category: string;
  subCategory: string;
  images: MediaItem[];
  videos: MediaItem[];
  length: string;
  breadth: string;
  height: string;
  weight: string;
  material: string;
  surfaceFinish: string;
  perDayCharges: string;
  securityDeposit: string;
  componentCount: string;
}

interface ComponentState {
  name: string;
  length: string;
  breadth: string;
  height: string;
  weight: string;
  surfaceFinish: string;
}

interface MouldState {
  images: MediaItem[];
  videos: MediaItem[];
  mouldNameOrId: string;
  mouldType: string;
  numberOfInserts: string;
  length: string;
  breadth: string;
  height: string;
  weight: string;
  cavities: string;
  coolingLines: string;
  cycleTime: string;
  tonnage: string;
  runnerType: string;
  changeableLogo: BrandLogoOption;
}

const emptyProduct = (): ProductState => ({
  productName: "",
  category: "",
  subCategory: "",
  images: [],
  videos: [],
  length: "",
  breadth: "",
  height: "",
  weight: "",
  material: "",
  surfaceFinish: "",
  perDayCharges: "",
  securityDeposit: "",
  componentCount: "0",
});

const emptyComponent = (): ComponentState => ({
  name: "",
  length: "",
  breadth: "",
  height: "",
  weight: "",
  surfaceFinish: "",
});

const emptyMould = (): MouldState => ({
  images: [],
  videos: [],
  mouldNameOrId: "",
  mouldType: MOULD_TYPES[0],
  numberOfInserts: "",
  length: "",
  breadth: "",
  height: "",
  weight: "",
  cavities: "",
  coolingLines: "",
  cycleTime: "",
  tonnage: "",
  runnerType: RUNNER_TYPES[0],
  changeableLogo: DEFAULT_BRAND_LOGO,
});

const req = (v: string, re: RegExp, msg: string) =>
  v.trim() === "" ? "Required" : !re.test(v.trim()) ? msg : "";
const dec = (v: string) => req(v, REGEX.posDec, "Numeric value only");
const decPositive = (v: string) => {
  const error = dec(v);
  return error || (Number(v) > 0 ? "" : "Must be greater than 0");
};
const int = (v: string) => req(v, REGEX.posInt, "Whole number only");
const optionalCountError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed || (/^\d+$/.test(trimmed) && Number.isSafeInteger(Number(trimmed)))) return "";
  return "Enter a whole number of 0 or more.";
};

function validateAll(
  product: ProductState,
  components: ComponentState[],
  moulds: MouldState[],
  { hasCategory, hasSubCategory, requiresSubCategory, optionalInsertPositions }: {
    hasCategory: boolean;
    hasSubCategory: boolean;
    requiresSubCategory: boolean;
    optionalInsertPositions: ReadonlySet<number>;
  }
) {
  const e: Record<string, string> = {};
  const add = (key: string, msg: string) => {
    if (msg) e[key] = msg;
  };

  const count = Number(product.componentCount);

  add("p.productName", req(product.productName, REGEX.name, "2–80 characters, letters/numbers only"));
  if (!hasCategory) {
    add("p.category", "Required");
  }
  if (requiresSubCategory && !hasSubCategory) {
    add("p.subCategory", "Required");
  }
  add("p.images", product.images.length > 0 ? "" : "At least one image is required");
  add("p.length", decPositive(product.length));
  add("p.breadth", decPositive(product.breadth));
  add("p.height", decPositive(product.height));
  add("p.weight", decPositive(product.weight));
  add("p.material", req(product.material, REGEX.text, "Enter a valid material"));
  add("p.surfaceFinish", product.surfaceFinish.trim() ? "" : "Required");
  add("p.perDayCharges", dec(product.perDayCharges));
  add("p.securityDeposit", dec(product.securityDeposit));

  if (count < 1) {
    add("count", "Select at least 1 component / mould");
  }

  if (count > 1) {
    components.slice(0, count).forEach((c, i) => {
      const k = `c.${i}`;
      add(`${k}.name`, req(c.name, REGEX.name, "2–80 characters, letters/numbers only"));

      add(`${k}.length`, decPositive(c.length));
      add(`${k}.breadth`, decPositive(c.breadth));
      add(`${k}.height`, decPositive(c.height));
      add(`${k}.weight`, decPositive(c.weight));
      add(`${k}.surfaceFinish`, req(c.surfaceFinish, REGEX.text, "Enter a valid surface finish"));
    });
  }

  if (count >= 1) {
    moulds.slice(0, count).forEach((m, i) => {
      const k = `m.${i}`;
      add(`${k}.mouldNameOrId`, req(m.mouldNameOrId, REGEX.mouldNameOrId, "3–80 characters, letters/numbers only"));
      add(`${k}.images`, m.images.length > 0 ? "" : "At least one image is required");
      add(`${k}.numberOfInserts`,
        !optionalInsertPositions.has(i) && !m.numberOfInserts.trim() ? "Required" : optionalCountError(m.numberOfInserts));
      add(`${k}.length`, decPositive(m.length));
      add(`${k}.breadth`, decPositive(m.breadth));
      add(`${k}.height`, decPositive(m.height));
      add(`${k}.weight`, decPositive(m.weight));
      add(`${k}.cavities`, int(m.cavities));
      add(`${k}.coolingLines`, optionalCountError(m.coolingLines));
      add(`${k}.cycleTime`, int(m.cycleTime));
      add(`${k}.tonnage`, dec(m.tonnage));
    });
  }

  return e;
}

interface Ctx {
  errors: Record<string, string>;
  touched: Record<string, boolean>;
  touch: (key: string) => void;
  locationStatus: LocationStatus;
  coords: Coords | null;
}

type Mode = "text" | "int" | "dec";

const clean = (raw: string, mode: Mode) => {
  if (mode === "text") return raw;
  if (mode === "int") return raw.replace(/\D/g, "");
  let c = raw.replace(/[^0-9.]/g, "");
  const parts = c.split(".");
  if (parts.length > 2) c = parts[0] + "." + parts.slice(1).join("");
  return c;
};

function Field({
  ctx,
  id,
  label,
  value,
  onChange,
  mode = "text",
  inputMode,
  placeholder,
  maxLength,
  required = false,
}: {
  ctx: Ctx;
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  mode?: Mode;
  inputMode?: React.ComponentProps<"input">["inputMode"];
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
}) {
  const error = ctx.touched[id] ? ctx.errors[id] : "";
  return (
    <div>
      <label htmlFor={`listing-${id}`} className={styles.fieldLabel}>
        {label}
        {required && <span className={styles.requiredMark} aria-hidden> *</span>}
      </label>
      <input
        id={`listing-${id}`}
        type="text"
        inputMode={inputMode ?? (mode === "text" ? undefined : mode === "int" ? "numeric" : "decimal")}
        value={value}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `listing-error-${id}` : undefined}
        onChange={(e) => onChange(clean(e.target.value, mode))}
        onBlur={() => ctx.touch(id)}
        placeholder={placeholder}
        className={`${styles.input} ${error ? styles.inputError : ""}`}
      />
      {error && <p id={`listing-error-${id}`} className={styles.errorText}>{error}</p>}
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
  onBlur,
  disabled = false,
  required = false,
  placeholder,
  error,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  error?: string;
}) {
  const fieldId = useId();
  return (
    <div>
      <label htmlFor={fieldId} className={styles.fieldLabel}>
        {label}
        {required && <span className={styles.requiredMark} aria-hidden> *</span>}
      </label>
      <select
        id={fieldId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        aria-required={required || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`${styles.select} ${error ? styles.inputError : ""}`}
      >
        {placeholder !== undefined && <option value="" disabled={required}>{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <p id={`${fieldId}-error`} className={styles.errorText}>{error}</p>}
    </div>
  );
}

const MAX_IMAGES = 10;
const MAX_VIDEOS = 5;

// The crop/blur composer and its libraries load only once photos are picked.
const ImageComposer = dynamic(() => import("@/app/components/media/ImageComposer"), {
  ssr: false,
  loading: () => (
    <div className={styles.composerLoading} role="status">
      Opening photos…
    </div>
  ),
});

interface ComposeJob {
  inputs: ComposerInput[];
  /** Set when re-editing one photo already in the gallery. */
  replaceIndex?: number;
}

function MediaGallery({
  label,
  accept,
  kind,
  items,
  max,
  error,
  onAdd,
  onRemove,
  onReplace,
  onMakeCover,
  required = false,
}: {
  label: string;
  accept: string;
  kind: "image" | "video";
  items: MediaItem[];
  max: number;
  error?: string;
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
  /** Swaps in a re-edited photo; enables the Edit button on composed photos. */
  onReplace?: (index: number, file: File) => void;
  onMakeCover?: (index: number) => void;
  required?: boolean;
}) {
  const [rejected, setRejected] = useState<string[]>([]);
  const [composing, setComposing] = useState<ComposeJob | null>(null);
  const remaining = max - items.length;

  const finishComposing = (files: File[]) => {
    const job = composing;
    setComposing(null);
    if (job?.replaceIndex !== undefined) {
      if (files[0]) onReplace?.(job.replaceIndex, files[0]);
    } else if (files.length) {
      onAdd(files);
    }
  };

  return (
    <div className={styles.galleryBlock}>
      <label className={styles.fieldLabel}>
        {label}
        {required && <span className={styles.requiredMark} aria-hidden> *</span>}{" "}
        <span className={styles.galleryCount}>
          {items.length}/{max}
        </span>
      </label>

      <div className={styles.galleryGrid}>
        {items.map((item, index) => (
          <div key={`${item.mediaId ?? item.name ?? "item"}-${index}`} className={styles.galleryTile}>
            {kind === "image" && item.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.previewUrl} alt={`${label} ${index + 1}`} className={styles.galleryThumb} />
            ) : (
              <span className={styles.galleryVideoTile} aria-hidden>
                🎥
              </span>
            )}

            <button
              type="button"
              className={styles.galleryRemove}
              onClick={() => onRemove(index)}
              aria-label={`Remove ${label} ${index + 1}`}
            >
              ✕
            </button>

            {kind === "image" && index > 0 && onMakeCover && (
              <button
                type="button"
                className={styles.galleryMakeCover}
                onClick={() => onMakeCover(index)}
                aria-label={`Set ${label} ${index + 1} as cover`}
              >
                Set cover
              </button>
            )}

            {index === 0 && kind === "image" && <span className={styles.galleryCover}>Cover</span>}

            {kind === "image" && onReplace && item.file && getEditSource(item.file) && (
              <button
                type="button"
                className={styles.galleryEdit}
                onClick={() => {
                  const source = getEditSource(item.file!);
                  if (source) setComposing({ inputs: [{ file: source.file, edits: source.edits }], replaceIndex: index });
                }}
                aria-label={`Edit ${label} ${index + 1}`}
              >
                Edit
              </button>
            )}
          </div>
        ))}

        {remaining > 0 && (
          <label className={`${styles.galleryAdd} ${error ? styles.mediaBoxError : ""}`}>
            <span className={styles.mediaPlus}>{kind === "image" ? "📷" : "🎥"}</span>
            <span className={styles.mediaLabel}>Add</span>
            <input
              type="file"
              accept={accept}
              multiple
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                const problems: string[] = [];
                const accepted: File[] = [];

                for (const file of picked) {
                  const reason = getUploadRejection(file, kind);
                  if (reason) {
                    problems.push(reason);
                  } else if (accepted.length < remaining) {
                    accepted.push(file);
                  } else {
                    problems.push(`“${file.name}” was skipped — limit of ${max} reached.`);
                  }
                }

                setRejected(problems);
                // Photos are reviewed, cropped and compressed before they join the gallery.
                if (accepted.length) {
                  if (kind === "image") setComposing({ inputs: accepted.map((file) => ({ file })) });
                  else onAdd(accepted);
                }
                e.target.value = "";
              }}
              className={styles.mediaInput}
            />
          </label>
        )}
      </div>

      {error && <p className={styles.errorText}>{error}</p>}

      {rejected.length > 0 && (
        <ul className={styles.rejectList}>
          {rejected.map((reason, i) => (
            <li key={i}>{reason}</li>
          ))}
        </ul>
      )}

      <p className={styles.galleryHint}>
        {kind === "image" ? "JPG, PNG or WebP" : "MP4 or MOV"} · up to{" "}
        {formatBytes(MAX_UPLOAD_BYTES)} each
        {kind === "image" ? " · photos are cropped square and optimised before upload" : ""}
        {kind === "image" && items.length > 1 ? " · tap “Set cover” to choose the main image" : ""}
      </p>

      {composing && (
        <ImageComposer
          inputs={composing.inputs}
          confirmLabel={composing.replaceIndex === undefined ? "Next" : "Save"}
          allowRemove={composing.replaceIndex === undefined}
          onCancel={() => setComposing(null)}
          onComplete={finishComposing}
        />
      )}
    </div>
  );
}

function MediaSection({
  ctx,
  base,
  images,
  videos,
  onAddImages,
  onRemoveImage,
  onReplaceImage,
  onMakeCoverImage,
  onAddVideos,
  onRemoveVideo,
}: {
  ctx: Ctx;
  base: string;
  images: MediaItem[];
  videos: MediaItem[];
  onAddImages: (files: File[]) => void;
  onRemoveImage: (index: number) => void;
  onReplaceImage: (index: number, file: File) => void;
  onMakeCoverImage: (index: number) => void;
  onAddVideos: (files: File[]) => void;
  onRemoveVideo: (index: number) => void;
}) {
  const imagesKey = `${base}.images`;
  const imageError = ctx.touched[imagesKey] ? ctx.errors[imagesKey] : "";

  return (
    <div className="mt-3">
      <MediaGallery
        label="Images"
        required
        accept="image/*"
        kind="image"
        items={images}
        max={MAX_IMAGES}
        error={imageError}
        onAdd={(files) => {
          onAddImages(files);
          ctx.touch(imagesKey);
        }}
        onRemove={onRemoveImage}
        onReplace={onReplaceImage}
        onMakeCover={onMakeCoverImage}
      />

      <MediaGallery
        label="Videos"
        accept="video/*"
        kind="video"
        items={videos}
        max={MAX_VIDEOS}
        onAdd={onAddVideos}
        onRemove={onRemoveVideo}
      />
    </div>
  );
}

function DimensionsRow({
  ctx,
  base,
  values,
  onChange,
}: {
  ctx: Ctx;
  base: string;
  values: { length: string; breadth: string; height: string };
  onChange: (key: "length" | "breadth" | "height", v: string) => void;
}) {
  return (
    <>
      <div className="mt-3">
        <Field ctx={ctx} id={`${base}.length`} label="Length (mm)" required value={values.length} mode="dec" placeholder="420" onChange={(v) => onChange("length", v)} />
      </div>
      <div className="mt-3">
        <Field ctx={ctx} id={`${base}.breadth`} label="Breadth (mm)" required value={values.breadth} mode="dec" placeholder="310" onChange={(v) => onChange("breadth", v)} />
      </div>
      <div className="mt-3">
        <Field ctx={ctx} id={`${base}.height`} label="Height (mm)" required value={values.height} mode="dec" placeholder="280" onChange={(v) => onChange("height", v)} />
      </div>
    </>
  );
}

function Accordion({
  title,
  subtitle,
  open,
  onToggle,
  hasError,
  children,
}: {
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  hasError: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`${styles.accordion} ${hasError ? styles.accordionError : ""}`}>
      <button type="button" onClick={onToggle} className={styles.accHeader} aria-expanded={open}>
        <div>
          <p className={styles.accTitle}>{title}</p>
          {subtitle && <p className={styles.accSubtitle}>{subtitle}</p>}
        </div>
        <div className={styles.accRight}>
          {hasError && <span className={styles.accBadge}>Fix errors</span>}
          <span className={`${styles.accChevron} ${open ? styles.accChevronOpen : ""}`} aria-hidden>
            ▾
          </span>
        </div>
      </button>
      {open && <div className={styles.accBody}>{children}</div>}
    </div>
  );
}

function MouldFields({
  ctx,
  base,
  m,
  requiresInsertCount,
  set,
  onAddImages,
  onRemoveImage,
  onReplaceImage,
  onMakeCoverImage,
  onAddVideos,
  onRemoveVideo,
}: {
  ctx: Ctx;
  base: string;
  m: MouldState;
  requiresInsertCount: boolean;
  set: (patch: Partial<MouldState>) => void;
  onAddImages: (files: File[]) => void;
  onRemoveImage: (index: number) => void;
  onReplaceImage: (index: number, file: File) => void;
  onMakeCoverImage: (index: number) => void;
  onAddVideos: (files: File[]) => void;
  onRemoveVideo: (index: number) => void;
}) {
  return (
    <>
      <Field ctx={ctx} id={`${base}.mouldNameOrId`} label="Mould Name / ID" value={m.mouldNameOrId} placeholder="Bottle Cap Mould · MX-000123" onChange={(v) => set({ mouldNameOrId: v })} />

      <MediaSection
        ctx={ctx}
        base={base}
        images={m.images}
        videos={m.videos}
        onAddImages={onAddImages}
        onRemoveImage={onRemoveImage}
        onReplaceImage={onReplaceImage}
        onMakeCoverImage={onMakeCoverImage}
        onAddVideos={onAddVideos}
        onRemoveVideo={onRemoveVideo}
      />

      <div className="mt-3 grid grid-cols-2 gap-3">
        <SelectField label="Mould Type" value={m.mouldType} options={toOptions(MOULD_TYPES)} onChange={(v) => set({ mouldType: v })} />
        <Field
          ctx={ctx}
          id={`${base}.numberOfInserts`}
          label="No. Of Inserts"
          value={m.numberOfInserts}
          required={requiresInsertCount}
          inputMode="numeric"
          placeholder="0"
          onChange={(value) => set({ numberOfInserts: value })}
        />
      </div>

      <DimensionsRow
        ctx={ctx}
        base={base}
        values={m}
        onChange={(k, v) => set({ [k]: v } as Partial<MouldState>)}
      />

      <div className="mt-3">
        <Field ctx={ctx} id={`${base}.weight`} label="Weight (kg)" required value={m.weight} mode="dec" placeholder="185" onChange={(v) => set({ weight: v })} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field ctx={ctx} id={`${base}.cycleTime`} label="Expected cycle time (SEC) " value={m.cycleTime} mode="int" placeholder="28" onChange={(v) => set({ cycleTime: v })} />
        <Field ctx={ctx} id={`${base}.tonnage`} label="Recommended Machine Tonnage (T)" value={m.tonnage} mode="dec" placeholder="220" onChange={(v) => set({ tonnage: v })} />
        <Field ctx={ctx} id={`${base}.cavities`} label="No. of Cavities / Core" value={m.cavities} mode="int" placeholder="4" onChange={(v) => set({ cavities: v })} />
        <Field ctx={ctx} id={`${base}.coolingLines`} label="No. of cooling lines" value={m.coolingLines} inputMode="numeric" placeholder="6" onChange={(v) => set({ coolingLines: v })} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <SelectField label="Hot/Cold Runner" value={m.runnerType} options={toOptions(RUNNER_TYPES)} onChange={(v) => set({ runnerType: v })} />
        <SelectField
          label="Changeable Logo"
          value={m.changeableLogo}
          options={toOptions(BRAND_LOGO_OPTIONS)}
          onChange={(value) => set({ changeableLogo: getBrandLogoOption(value) })}
        />
      </div>
    </>
  );
}

export default function ProductDetailsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editingId = searchParams.get("id");

  const [product, setProduct] = useState<ProductState>(emptyProduct);
  const [components, setComponents] = useState<ComponentState[]>([emptyComponent()]);
  const [moulds, setMoulds] = useState<MouldState[]>([emptyMould()]);
  const [optionalInsertPositions, setOptionalInsertPositions] = useState<ReadonlySet<number>>(() => new Set());
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<Record<number, boolean>>({});

  const [coords, setCoords] = useState<Coords | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");

  const [rootCategories, setRootCategories] = useState<PublishedCategory[] | null>(null);
  const [subCategoryResult, setSubCategoryResult] = useState<{
    parentId: string;
    categories: PublishedCategory[];
    error?: string;
  } | null>(null);
  const [categoryError, setCategoryError] = useState("");
  const [categoryLoadAttempt, setCategoryLoadAttempt] = useState(0);

  const selectedProductFinish = PRODUCT_SURFACE_FINISH_OPTIONS.find(
    ({ value }) => value.toLowerCase() === product.surfaceFinish.trim().toLowerCase()
  );
  const selectedCategory = rootCategories?.find((category) => category._id === product.category);
  const currentSubCategories = subCategoryResult?.parentId === selectedCategory?._id ? subCategoryResult : null;
  const subCategories = currentSubCategories?.categories ?? [];
  const selectedSubCategory = subCategories.find((category) => category._id === product.subCategory);
  const loadingSubCategories = Boolean(selectedCategory && !currentSubCategories);
  const categoryOptionsBlocked = rootCategories === null || loadingSubCategories || Boolean(currentSubCategories?.error);

  const { user, loading: authLoading } = useAuth();
  const [saving, setSaving] = useState<null | "draft" | "submit">(null);
  const [progress, setProgress] = useState("");
  const [serverError, setServerError] = useState("");
  const [serverDetails, setServerDetails] = useState<string[]>([]);
  const uploadedMedia = useRef(new Map<File, string>());
  const saveInFlight = useRef(false);

  const count = Number(product.componentCount);
  const hasSelection = count >= 1;
  const multiple = count > 1;

  const isApprovedOwner =
    Boolean(user?.approvedRoles.includes("owner")) && user?.profileVerificationStatus === "approved";

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace(`/login?next=${encodeURIComponent("/owner/moulds/new/product")}`);
      return;
    }

    if (!isApprovedOwner) {
      router.replace("/onboarding");
    }
  }, [authLoading, isApprovedOwner, router, user]);

  useEffect(() => {
    let cancelled = false;

    categoryApi
      .listPublished({ limit: 100, showAll: true })
      .then((data) => {
        if (cancelled) return;
        setRootCategories(data.categories);
        setCategoryError(
          data.categories.length === 0 ? "No categories are published yet. Ask admin to publish one." : ""
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setRootCategories([]);
        setCategoryError(getApiErrorMessage(err, "Could not load categories"));
      });

    return () => {
      cancelled = true;
    };
  }, [categoryLoadAttempt]);

  useEffect(() => {
    if (!selectedCategory) return;

    let cancelled = false;

    categoryApi
      .listPublished({ parentSlug: selectedCategory.slug, limit: 100, showAll: true })
      .then((data) => {
        if (!cancelled) setSubCategoryResult({ parentId: selectedCategory._id, categories: data.categories });
      })
      .catch((err) => {
        if (cancelled) return;
        setSubCategoryResult({
          parentId: selectedCategory._id,
          categories: [],
          error: getApiErrorMessage(err, "Could not load subcategories"),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);

  const [loadingListing, setLoadingListing] = useState(Boolean(editingId));
  const [listingStatus, setListingStatus] = useState<string | null>(null);
  const [revisionStatus, setRevisionStatus] = useState<string | null>(null);
  const [revisionId, setRevisionId] = useState<string | undefined>();
  const [listingLoadError, setListingLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    if (!editingId) return;

    let cancelled = false;

    const timer = window.setTimeout(() => {
      setLoadingListing(true);
      setListingLoadError("");
      setListingStatus(null);
      setRevisionStatus(null);

      productApi
        .get(editingId)
        .then((detail) => {
        if (cancelled) return;

        const { product: listing, moulds: storedMoulds } = detail.pendingUpdate || detail;
        setOptionalInsertPositions(new Set(detail.moulds
          .filter((mould) => !mould.numberOfInsertsRequired)
          .map((mould) => mould.position)));
        setListingStatus(detail.product.status);
        setRevisionStatus(detail.pendingUpdate?.status || null);
        setRevisionId(detail.pendingUpdate?._id);
        setRejectionReason(detail.pendingUpdate?.rejectionReason || listing.rejectionReason || "");

        const total = Math.max(listing.componentCount || storedMoulds.length || 1, 1);

        setProduct({
          productName: listing.name || "",
          category: listing.category?._id || "",
          subCategory: listing.subCategory?._id || "",
          images: toStoredMedia(listing.images),
          videos: toStoredMedia(listing.videos),
          length: str(listing.dimensions?.length),
          breadth: str(listing.dimensions?.breadth),
          height: str(listing.dimensions?.height),
          weight: str(listing.weight),
          material: listing.material || "",
          surfaceFinish: listing.surfaceFinish || "",
          perDayCharges: str(listing.pricing?.perDayCharges),
          securityDeposit: str(listing.pricing?.securityDeposit),
          componentCount: String(total),
        });

        setComponents(
          Array.from({ length: total }, (_, i) => {
            const component = storedMoulds[i]?.component;
            if (!component) return emptyComponent();

            return {
              name: component.name || "",
              length: str(component.dimensions?.length),
              breadth: str(component.dimensions?.breadth),
              height: str(component.dimensions?.height),
              weight: str(component.weight),
              surfaceFinish: component.surfaceFinish || "",
            };
          })
        );

        setMoulds(
          Array.from({ length: total }, (_, i) => {
            const stored = storedMoulds[i];
            if (!stored) return emptyMould();

            return {
              images: toStoredMedia(stored.images),
              videos: toStoredMedia(stored.videos),
              mouldNameOrId: stored.mouldNameOrId || "",
              mouldType: stored.mouldType || MOULD_TYPES[0],
              numberOfInserts: str(stored.numberOfInserts),
              length: str(stored.dimensions?.length),
              breadth: str(stored.dimensions?.breadth),
              height: str(stored.dimensions?.height),
              weight: str(stored.weight),
              cavities: str(stored.cavities),
              coolingLines: str(stored.coolingLines),
              cycleTime: str(stored.expectedCycleTime),
              tonnage: str(stored.recommendedMachineTonnage),
              runnerType: stored.runnerType || RUNNER_TYPES[0],
              changeableLogo: getBrandLogoOption(stored.changeableBrandLogo),
            };
          })
        );

        setCoords(listing.location || null);
        })
        .catch((err) => {
          if (!cancelled) setListingLoadError(getApiErrorMessage(err, "Could not load the listing"));
        })
        .finally(() => {
          if (!cancelled) setLoadingListing(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [editingId, loadAttempt]);

  const errors = validateAll(product, components, moulds, {
    hasCategory: Boolean(selectedCategory),
    hasSubCategory: Boolean(selectedSubCategory),
    requiresSubCategory: subCategories.length > 0,
    optionalInsertPositions,
  });
  const ctx: Ctx = {
    errors,
    touched,
    touch: (key) => setTouched((prev) => ({ ...prev, [key]: true })),
    locationStatus,
    coords,
  };

  const setP = (patch: Partial<ProductState>) => setProduct((prev) => ({ ...prev, ...patch }));
  const setComp = (i: number, patch: Partial<ComponentState>) =>
    setComponents((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  const setMould = (i: number, patch: Partial<MouldState>) =>
    setMoulds((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));

  const handleCategoryChange = (category: string) => {
    setP({ category, subCategory: "" });
    setSubCategoryResult(null);
  };

  const reloadCategories = () => {
    setRootCategories(null);
    setSubCategoryResult(null);
    setCategoryError("");
    setCategoryLoadAttempt((attempt) => attempt + 1);
  };

  const handleCountChange = (value: string) => {
    const n = Number(value);
    setP({ componentCount: value });
    setTouched((prev) => ({ ...prev, count: true }));
    setComponents((prev) =>
      prev.length >= n ? prev : [...prev, ...Array.from({ length: n - prev.length }, emptyComponent)]
    );
    setMoulds((prev) =>
      prev.length >= n ? prev : [...prev, ...Array.from({ length: n - prev.length }, emptyMould)]
    );
  };

  const fetchLocation = (): Promise<Coords | null> => {
    if (coords) return Promise.resolve(coords);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationStatus("denied");
      return Promise.resolve(null);
    }
    setLocationStatus("fetching");
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setCoords(c);
          setLocationStatus("done");
          resolve(c);
        },
        () => {
          setLocationStatus("denied");
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  };

  const toMediaItems = (files: File[]): MediaItem[] =>
    files.map((file) => ({
      file,
      name: file.name,
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));

  const addProductMedia = (key: "images" | "videos", files: File[]) => {
    setP({ [key]: [...product[key], ...toMediaItems(files)] } as Partial<ProductState>);
    fetchLocation();
  };

  const removeProductMedia = (key: "images" | "videos", index: number) => {
    const item = product[key][index];
    if (item?.file && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setP({ [key]: product[key].filter((_, i) => i !== index) } as Partial<ProductState>);
  };

  const replaceProductImage = (index: number, file: File) => {
    const previous = product.images[index];
    if (previous?.file && previous.previewUrl) URL.revokeObjectURL(previous.previewUrl);
    const [next] = toMediaItems([file]);
    setProduct((prev) => ({ ...prev, images: prev.images.map((item, i) => (i === index ? next : item)) }));
  };

  const makeProductCover = (index: number) =>
    setProduct((prev) => ({ ...prev, images: moveToFront(prev.images, index) }));

  const addMouldMedia = (mouldIndex: number, key: "images" | "videos", files: File[]) => {
    setMoulds((prev) =>
      prev.map((mould, i) =>
        i === mouldIndex ? { ...mould, [key]: [...mould[key], ...toMediaItems(files)] } : mould
      )
    );
    fetchLocation();
  };

  const removeMouldMedia = (mouldIndex: number, key: "images" | "videos", index: number) => {
    const item = moulds[mouldIndex]?.[key][index];
    if (item?.file && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setMoulds((prev) =>
      prev.map((mould, i) =>
        i === mouldIndex ? { ...mould, [key]: mould[key].filter((_, j) => j !== index) } : mould
      )
    );
  };

  const replaceMouldImage = (mouldIndex: number, index: number, file: File) => {
    const previous = moulds[mouldIndex]?.images[index];
    if (previous?.file && previous.previewUrl) URL.revokeObjectURL(previous.previewUrl);
    const [next] = toMediaItems([file]);
    setMoulds((prev) =>
      prev.map((mould, i) =>
        i === mouldIndex ? { ...mould, images: mould.images.map((item, j) => (j === index ? next : item)) } : mould
      )
    );
  };

  const makeMouldCover = (mouldIndex: number, index: number) =>
    setMoulds((prev) =>
      prev.map((mould, i) =>
        i === mouldIndex ? { ...mould, images: moveToFront(mould.images, index) } : mould
      )
    );

  const isOpen = (i: number) => open[i] ?? i === 0;
  const toggle = (i: number) => setOpen((prev) => ({ ...prev, [i]: !isOpen(i) }));

  const sectionHasError = (i: number) =>
    Object.keys(errors).some(
      (k) => (k.startsWith(`c.${i}.`) || k.startsWith(`m.${i}.`)) && errors[k] && touched[k]
    );

  const [step, setStep] = useState<1 | 2>(1);

  const isStepOneKey = (k: string) => k === "count" || k.startsWith("p.");

  const goToStep = (next: 1 | 2) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goNext = () => {
    if (categoryOptionsBlocked) return;
    const stepKeys = Object.keys(errors).filter(isStepOneKey);
    if (stepKeys.length > 0) {
      setTouched((prev) => ({ ...prev, ...Object.fromEntries(stepKeys.map((k) => [k, true])) }));
      return;
    }
    goToStep(2);
  };

  const uploadOnce = useCallback(async (file: File, location: Coords | null) => {
    const cached = uploadedMedia.current.get(file);
    if (cached) return cached;

    const mediaId = await uploadListingMedia(file, { folder: "product", location });
    uploadedMedia.current.set(file, mediaId);
    return mediaId;
  }, []);

  const resolveGallery = async (items: MediaItem[], onProgress: () => void) => {
    const ids: string[] = [];

    for (const item of items) {
      if (item.mediaId) {
        ids.push(item.mediaId);
        continue;
      }

      if (!item.file) continue;

      ids.push(await uploadOnce(item.file, coords));
      onProgress();
    }

    return ids;
  };

  const buildPayload = async (submit: boolean): Promise<ProductWritePayload> => {
    const activeMoulds = moulds.slice(0, count);
    const pendingUploads =
      product.images.filter((m) => !m.mediaId).length +
      product.videos.filter((m) => !m.mediaId).length +
      activeMoulds.reduce(
        (sum, mould) =>
          sum +
          mould.images.filter((m) => !m.mediaId).length +
          mould.videos.filter((m) => !m.mediaId).length,
        0
      );

    let done = 0;
    const tick = () => {
      done += 1;
      setProgress(`Uploading media ${done} of ${pendingUploads}...`);
    };

    if (pendingUploads > 0) setProgress(`Uploading media 1 of ${pendingUploads}...`);

    const productImageIds = await resolveGallery(product.images, tick);
    const productVideoIds = await resolveGallery(product.videos, tick);

    const mouldPayload: MouldInput[] = [];

    for (let index = 0; index < activeMoulds.length; index += 1) {
      const mould = activeMoulds[index];
      const imageIds = await resolveGallery(mould.images, tick);
      const videoIds = await resolveGallery(mould.videos, tick);

      mouldPayload.push({
        mouldNameOrId: mould.mouldNameOrId.trim() || undefined,
        mouldType: mould.mouldType as MouldType,
        numberOfInserts: num(mould.numberOfInserts) ?? null,
        dimensions: {
          length: num(mould.length),
          breadth: num(mould.breadth),
          height: num(mould.height),
        },
        weight: num(mould.weight),
        cavities: num(mould.cavities),
        coolingLines: num(mould.coolingLines) ?? null,
        expectedCycleTime: num(mould.cycleTime),
        recommendedMachineTonnage: num(mould.tonnage),
        runnerType: mould.runnerType as RunnerType,
        changeableBrandLogo: mould.changeableLogo,
        imageIds,
        videoIds,
        ...(multiple
          ? {
              component: {
                name: components[index]?.name?.trim() || undefined,
                dimensions: {
                  length: num(components[index]?.length ?? ""),
                  breadth: num(components[index]?.breadth ?? ""),
                  height: num(components[index]?.height ?? ""),
                },
                weight: num(components[index]?.weight ?? ""),
                surfaceFinish: components[index]?.surfaceFinish?.trim() || undefined,
              },
            }
          : {}),
      });
    }

    setProgress(submit ? "Submitting listing..." : editingId ? "Saving changes..." : "Saving draft...");

    return {
      name: product.productName.trim(),
      categoryId: selectedCategory?._id ?? null,
      subCategoryId: selectedSubCategory?._id ?? null,
      imageIds: productImageIds,
      videoIds: productVideoIds,
      dimensions: {
        length: num(product.length),
        breadth: num(product.breadth),
        height: num(product.height),
      },
      weight: num(product.weight),
      material: product.material.trim() || undefined,
      surfaceFinish: product.surfaceFinish.trim() || undefined,
      pricing: {
        perDayCharges: num(product.perDayCharges),
        securityDeposit: num(product.securityDeposit),
      },
      componentCount: count >= 1 ? count : undefined,
      location: coords,
      moulds: mouldPayload,
      submit,
      ...(listingStatus === "approved" ? { revisionId: revisionId || null } : {}),
    };
  };

  const save = async (mode: "draft" | "submit") => {
    if (saving || saveInFlight.current || categoryOptionsBlocked || (categoryError && product.category)) return;

    setServerError("");
    setServerDetails([]);

    const errorKeys = Object.keys(errors).filter((key) =>
      mode === "submit" || key.endsWith(".coolingLines") ||
      (key.endsWith(".numberOfInserts") && errors[key] !== "Required")
    );
    if (errorKeys.length > 0) {
      setTouched((previous) => ({ ...previous, ...Object.fromEntries(errorKeys.map((key) => [key, true])) }));
      if (count > 0) {
        setOpen(Object.fromEntries(Array.from({ length: count }, (_, i) => [i, true])));
      }
      if (errorKeys.some(isStepOneKey)) goToStep(1);
      else if (step === 1) goToStep(2);
      return;
    }
    if (mode === "draft" && !product.productName.trim()) {
      setTouched((prev) => ({ ...prev, "p.productName": true }));
      setServerError("Add a product name before saving a draft.");
      return;
    }

    saveInFlight.current = true;
    setSaving(mode);

    try {
      const payload = await buildPayload(mode === "submit");

      const detail = editingId ? await productApi.update(editingId, payload) : await productApi.create(payload);
      router.push(mode === "submit" ? `/owner/moulds/new/submitted?id=${encodeURIComponent(detail.product._id)}` : "/owner/moulds");
    } catch (err) {
      const details = (err as { response?: { data?: { details?: { message: string }[] } } })?.response
        ?.data?.details;
      setServerDetails(Array.isArray(details) ? details.map((detail) => detail.message) : []);
      setServerError(getApiErrorMessage(err, "Could not save the listing"));
    } finally {
      setSaving(null);
      setProgress("");
      saveInFlight.current = false;
    }
  };

  const countError = touched["count"] ? errors["count"] : "";
  const isBusy = saving !== null;

  const isLocked = listingStatus === "in_review" || revisionStatus === "in_review";

  if (loadingListing) {
    return (
      <div className={styles.page}>
        <div className={styles.content}>
          <p className={styles.loadingText}>Loading listing...</p>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className={styles.page}>
        <div className={styles.content}>
          <h1 className="text-[26px] font-extrabold text-gray-900">Product Details</h1>
          <div className={styles.lockedCard}>
            <p className={styles.lockedTitle}>
              {revisionStatus === "in_review" ? "Your listing update is under admin review" : "This listing is under admin review"}
            </p>
            <p className={styles.lockedText}>
              {revisionStatus === "in_review" ? "The published version stays unchanged until this update is approved." : "You can edit it again if admin asks for changes."}
            </p>
            <button
              type="button"
              onClick={() => router.push("/owner/moulds")}
              className={`${styles.ctaBtn} btn-primary`}
            >
              Back to My Products
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (listingLoadError) return <div className={styles.page}><div className={styles.content}>
    <p className={styles.errorText} role="alert">{listingLoadError}</p>
    <button type="button" className={styles.ctaDraftBtn} onClick={() => setLoadAttempt((value) => value + 1)}>Try again</button>
    <button type="button" className={styles.ctaDraftBtn} onClick={() => router.push("/owner/moulds")}>Back to My Products</button>
  </div></div>;

  const isUpdate = listingStatus === "approved";
  const isResubmit = listingStatus === "rejected" || revisionStatus === "rejected";

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <h1 className="text-[26px] font-extrabold text-gray-900">{isUpdate ? "Update Product" : "Product Details"}</h1>
        {isUpdate ? <p className={styles.updateNotice}>Changes are saved separately. The published details and booking prices stay unchanged until admin approval.</p> : <p className="mt-1 text-sm text-black">Add the product, its components &amp; moulds.</p>}
        {(listingStatus === "rejected" || revisionStatus === "rejected") && (
          <div className={styles.rejectedCard}>
            <span className={styles.rejectedPill}>CHANGES REQUESTED</span>
            <p className={styles.rejectedTitle}>Admin remarks</p>
            <p className={styles.rejectedText}>{rejectionReason || "No reason was provided."}</p>
          </div>
        )}

        {step === 1 && (
          <>
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Product Details</h2>

              <Field ctx={ctx} id="p.productName" label="Product Name" required value={product.productName} placeholder="28mm PET Bottle Cap" onChange={(v) => setP({ productName: v })} />

              <div className="mt-3 grid grid-cols-2 gap-3">
                <SelectField
                  label="Category"
                  value={selectedCategory?._id ?? ""}
                  options={toCategoryOptions(rootCategories ?? [])}
                  onChange={handleCategoryChange}
                  placeholder={rootCategories === null ? "Loading..." : "Select category"}
                  disabled={!rootCategories?.length}
                  error={touched["p.category"] ? errors["p.category"] : ""}
                />
                <SelectField
                  label="Sub Category"
                  value={selectedSubCategory?._id ?? ""}
                  options={toCategoryOptions(subCategories)}
                  onChange={(v) => setP({ subCategory: v })}
                  placeholder={loadingSubCategories ? "Loading..." : subCategories.length === 0 ? "—" : "Select sub category"}
                  disabled={subCategories.length === 0}
                  error={touched["p.subCategory"] ? errors["p.subCategory"] : ""}
                />
              </div>

              {(categoryError || currentSubCategories?.error) && (
                <div role="alert">
                  <p className={styles.errorText}>{categoryError || currentSubCategories?.error}</p>
                  <button type="button" className="btn btn-link p-0" onClick={reloadCategories}>Retry loading categories</button>
                </div>
              )}
              {editingId && rootCategories?.length && !selectedCategory ? (
                <p className={styles.errorText} role="status">Choose a published category for this listing to continue.</p>
              ) : null}

              <MediaSection
                ctx={ctx}
                base="p"
                images={product.images}
                videos={product.videos}
                onAddImages={(files) => addProductMedia("images", files)}
                onRemoveImage={(i) => removeProductMedia("images", i)}
                onReplaceImage={replaceProductImage}
                onMakeCoverImage={makeProductCover}
                onAddVideos={(files) => addProductMedia("videos", files)}
                onRemoveVideo={(i) => removeProductMedia("videos", i)}
              />

              <DimensionsRow
                ctx={ctx}
                base="p"
                values={product}
                onChange={(k, v) => setP({ [k]: v } as Partial<ProductState>)}
              />

              <div className="mt-3">
                <Field ctx={ctx} id="p.weight" label="Weight (GMS)" required value={product.weight} mode="dec" placeholder="3.2" onChange={(v) => setP({ weight: v })} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field ctx={ctx} id="p.material" label="Material" required value={product.material} placeholder="HDPE" onChange={(v) => setP({ material: v })} />
                <SelectField
                  label="Surface Finish"
                  required
                  value={selectedProductFinish?.value ?? ""}
                  placeholder={(!selectedProductFinish && product.surfaceFinish) || "Select surface finish"}
                  options={PRODUCT_SURFACE_FINISH_OPTIONS}
                  error={ctx.touched["p.surfaceFinish"] ? ctx.errors["p.surfaceFinish"] : undefined}
                  onBlur={() => ctx.touch("p.surfaceFinish")}
                  onChange={(surfaceFinish) => setP({ surfaceFinish })}
                />
              </div>

              <div className="mt-3">
                <Field ctx={ctx} id="p.securityDeposit" label="Security Deposit Amount (₹)" value={product.securityDeposit} mode="dec" placeholder="50000" onChange={(v) => setP({ securityDeposit: v })} />
              </div>
            </div>

            <div className={styles.rentalCard}>
              <span className={styles.rentalPill}>RENTAL</span>
              <div className={styles.rentalPriceRow}>
                <span className={styles.rentalPrice}>₹{product.perDayCharges || "0"}</span>
                <span className={styles.rentalPeriod}>/ day</span>
              </div>
              <p className={styles.rentalSubtext}>Per day rental charges</p>

              <input
                aria-label="Per day rental charges"
                type="text"
                inputMode="decimal"
                value={product.perDayCharges}
                onChange={(e) => setP({ perDayCharges: clean(e.target.value, "dec") })}
                onBlur={() => ctx.touch("p.perDayCharges")}
                placeholder="Enter amount"
                className={styles.rentalInput}
              />
              {touched["p.perDayCharges"] && errors["p.perDayCharges"] && (
                <p className={styles.rentalError}>{errors["p.perDayCharges"]}</p>
              )}
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Set of Components / Moulds Involved</h2>
              <label className={styles.fieldLabel}>Number of components / moulds</label>
              <select
                aria-label="Number of components or moulds"
                value={product.componentCount}
                onChange={(e) => handleCountChange(e.target.value)}
                className={`${styles.select} ${countError ? styles.inputError : ""}`}
              >
                {Array.from({ length: MAX_COMPONENTS + 1 }, (_, i) => String(i)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              {countError && <p className={styles.errorText}>{countError}</p>}
              {/* <p className={styles.helperText}>
                {!hasSelection
                  ? "Select how many components / moulds are involved. The forms will appear below."
                  : multiple
                  ? `Fill details for all ${count} components below (example: Pen → Cap, Body, Bottom, Top).`
                  : "Single mould. Fill the mould details below."}
              </p> */}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <button
              type="button"
              onClick={() => goToStep(1)}
              disabled={isBusy}
              className="mt-4 text-sm font-semibold text-gray-500"
            >
              ← Back to Product Details
            </button>

            <div className={styles.card}>
              <h2 className={styles.cardTitle}>
                {count} {count === 1 ? "Component / Mould" : "Components / Moulds"} Involved
              </h2>
              <p className={styles.helperText}>
                {multiple
                  ? "Tap a component to open or close its component and mould details."
                  : "Fill the mould details below."}
              </p>
            </div>

            {count === 1 && (
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Mould Details</h2>
                <MouldFields
                  ctx={ctx}
                  base="m.0"
                  m={moulds[0]}
                  requiresInsertCount={!optionalInsertPositions.has(0)}
                  set={(patch) => setMould(0, patch)}
                  onAddImages={(files) => addMouldMedia(0, "images", files)}
                  onRemoveImage={(i) => removeMouldMedia(0, "images", i)}
                  onReplaceImage={(i, file) => replaceMouldImage(0, i, file)}
                  onMakeCoverImage={(i) => makeMouldCover(0, i)}
                  onAddVideos={(files) => addMouldMedia(0, "videos", files)}
                  onRemoveVideo={(i) => removeMouldMedia(0, "videos", i)}
                />
              </div>
            )}

            {multiple &&
              Array.from({ length: count }, (_, i) => {
                const c = components[i];
                const m = moulds[i];
                if (!c || !m) return null;
                const cBase = `c.${i}`;
                return (
                  <Accordion
                    key={i}
                    title={`Component ${i + 1}`}
                    subtitle={c.name || "Tap to fill component and mould details"}
                    open={isOpen(i)}
                    onToggle={() => toggle(i)}
                    hasError={sectionHasError(i)}
                  >
                    <p className={styles.subTitle}>Component Details</p>

                    <div className="mt-3">
                      <Field ctx={ctx} id={`${cBase}.name`} label="Component Name" value={c.name} placeholder="Cap" onChange={(v) => setComp(i, { name: v })} />
                    </div>

                    <DimensionsRow
                      ctx={ctx}
                      base={cBase}
                      values={c}
                      onChange={(k, v) => setComp(i, { [k]: v } as Partial<ComponentState>)}
                    />

                    <div className="mt-3">
                      <Field ctx={ctx} id={`${cBase}.weight`} label="Weight (GMS)" required value={c.weight} mode="dec" placeholder="3.2" onChange={(v) => setComp(i, { weight: v })} />
                    </div>

                    <div className="mt-3">
                      <Field ctx={ctx} id={`${cBase}.surfaceFinish`} label="Surface Finish" required value={c.surfaceFinish} placeholder="Matte" onChange={(v) => setComp(i, { surfaceFinish: v })} />
                    </div>

                    <div className={styles.divider} />
                    <p className={styles.subTitle}>Mould Details</p>
                    <div className="mt-3">
                      <MouldFields
                        ctx={ctx}
                        base={`m.${i}`}
                        m={m}
                        requiresInsertCount={!optionalInsertPositions.has(i)}
                        set={(patch) => setMould(i, patch)}
                        onAddImages={(files) => addMouldMedia(i, "images", files)}
                        onRemoveImage={(idx) => removeMouldMedia(i, "images", idx)}
                        onReplaceImage={(idx, file) => replaceMouldImage(i, idx, file)}
                        onMakeCoverImage={(idx) => makeMouldCover(i, idx)}
                        onAddVideos={(files) => addMouldMedia(i, "videos", files)}
                        onRemoveVideo={(idx) => removeMouldMedia(i, "videos", idx)}
                      />
                    </div>
                  </Accordion>
                );
              })}
          </>
        )}
      </div>

      <div className={styles.ctaBar} data-bottom-bar>
        {(serverError || progress) && (
          <div className={styles.ctaStatus}>
            {progress && <p className={styles.ctaProgress}>{progress}</p>}
            {serverError && <p className={styles.ctaError}>{serverError}</p>}
            {serverDetails.length > 0 && (
              <ul className={styles.ctaErrorList}>
                {serverDetails.slice(0, 4).map((detail, i) => (
                  <li key={i}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className={styles.ctaActions}>
          <button
            type="button"
            onClick={() => save("draft")}
            disabled={isBusy || categoryOptionsBlocked || Boolean(categoryError && product.category)}
            className={styles.ctaDraftBtn}
          >
            {saving === "draft" ? "Saving..." : isUpdate ? "Save Draft" : editingId ? "Save Changes" : "Save as Draft"}
          </button>
          {step === 1 ? (
            <button
              type="button"
              onClick={goNext}
              disabled={isBusy || categoryOptionsBlocked}
              className={`${styles.ctaBtn} btn-primary`}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={() => save("submit")}
              disabled={isBusy || categoryOptionsBlocked}
              className={`${styles.ctaBtn} btn-primary`}
            >
              {saving === "submit"
                ? "Submitting..."
                : isResubmit
                  ? "Resubmit"
                  : isUpdate ? "Submit Update" : "Submit for Approval"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
