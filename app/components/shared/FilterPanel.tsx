"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  IndianRupee,
  Layers,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import styles from "./FilterPanel.module.css";
import {
  DEFAULT_FILTERS,
  PRICE_RANGES,
  SORT_LABELS,
  clearFilterValues,
  countActiveFilters,
  type CatalogueFilters,
} from "@/app/lib/catalogue-filters";
import { useCatalogueCategories } from "@/app/lib/use-catalogue-categories";
import { publicApi } from "@/app/lib/public-api";

/* =========================================================
   Filter panel
   ========================================================= */

interface FilterPanelProps {
  value: CatalogueFilters;
  onChange: (next: CatalogueFilters) => void;
  showAll?: boolean;
  /** Kept for compatibility with existing callers. */
  wrapChips?: boolean;
  className?: string;
  /** Clears filters and anything else the page owns (e.g. the search text). */
  onClearAll?: () => void;
  /** Extra reason to show the clear button (e.g. a search term is typed). */
  extraActive?: boolean;
}

export default function FilterPanel({
  value,
  onChange,
  showAll = true,
  className,
  onClearAll,
  extraActive = false,
}: FilterPanelProps) {
  const { categorySlug, subCategorySlug, states, priceLabel, sort } = value;
  const roots = useCatalogueCategories(showAll);
  const children = useCatalogueCategories(showAll, categorySlug, Boolean(categorySlug));
  const [availableStates, setAvailableStates] = useState<string[] | null>(null);
  const [statesError, setStatesError] = useState(false);
  const [statesAttempt, setStatesAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    publicApi
      .listAvailableStates()
      .then((options) => {
        if (active) setAvailableStates(options);
      })
      .catch(() => {
        if (active) setStatesError(true);
      });
    return () => {
      active = false;
    };
  }, [statesAttempt]);

  const set = (patch: Partial<CatalogueFilters>) => onChange({ ...value, ...patch });

  const activeCount = countActiveFilters(value);
  const hasChanges = activeCount > 0 || sort !== DEFAULT_FILTERS.sort || extraActive;

  // ---------- Options ----------
  const categoryOptions: DropdownOption[] = [
    { value: "", label: "All categories" },
    ...roots.categories.map((category) => ({ value: category.slug, label: category.title })),
  ];
  if (categorySlug && !categoryOptions.some((option) => option.value === categorySlug)) {
    categoryOptions.push({ value: categorySlug, label: categorySlug });
  }

  const subCategoryOptions: DropdownOption[] = [
    { value: "", label: "All subcategories" },
    ...children.categories.map((category) => ({ value: category.slug, label: category.title })),
  ];
  if (subCategorySlug && !subCategoryOptions.some((option) => option.value === subCategorySlug)) {
    subCategoryOptions.push({ value: subCategorySlug, label: subCategorySlug });
  }

  const noSubcategories =
    Boolean(categorySlug) &&
    !children.loading &&
    !children.error &&
    children.categories.length === 0;

  const stateOptions: DropdownOption[] = [
    ...(availableStates ?? []),
    ...states.filter((state) => !availableStates?.includes(state)),
  ].map((state) => ({ value: state, label: state }));

  const priceOptions: DropdownOption[] = PRICE_RANGES.map((range) => ({
    value: range.label,
    label: range.label,
  }));

  const sortOptions: DropdownOption[] = SORT_LABELS.map((option) => ({
    value: String(option.value),
    label: option.label,
  }));

  const handleClear = () => {
    if (onClearAll) onClearAll();
    else onChange(clearFilterValues(value));
  };

  const hasErrors = roots.error || children.error || statesError;

  return (
    <div className={`${styles.filterPanel} ${className ?? ""}`}>
      <div className={styles.inner}>
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            <SlidersHorizontal size={16} aria-hidden />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className={styles.countBadge} aria-label={`${activeCount} active filters`}>
                {activeCount}
              </span>
            )}
          </div>
          {hasChanges && (
            <button type="button" onClick={handleClear} className={styles.clearBtn}>
              <RotateCcw size={13} aria-hidden />
              <span>Clear all</span>
            </button>
          )}
        </div>

        <div className={styles.grid}>
          <FilterDropdown
            label="Category"
            icon={<LayoutGrid size={16} />}
            options={categoryOptions}
            value={categorySlug}
            loading={roots.loading}
            onChange={(next) => set({ categorySlug: next, subCategorySlug: "" })}
          />

          <FilterDropdown
            label="Subcategory"
            icon={<Layers size={16} />}
            options={subCategoryOptions}
            value={subCategorySlug}
            placeholder={
              !categorySlug
                ? "Pick a category first"
                : noSubcategories
                  ? "No subcategories"
                  : "All subcategories"
            }
            loading={children.loading}
            disabled={!categorySlug || noSubcategories}
            onChange={(next) => set({ subCategorySlug: next })}
          />

          <FilterDropdown
            multiple
            label="State"
            icon={<MapPin size={16} />}
            options={stateOptions}
            value={states}
            placeholder="Any state"
            loading={availableStates === null && !statesError}
            emptyText="No states available"
            searchPlaceholder="Search states..."
            onChange={(next) => set({ states: next })}
          />

          <FilterDropdown
            label="Price"
            icon={<IndianRupee size={16} />}
            options={priceOptions}
            value={priceLabel}
            active={priceLabel !== DEFAULT_FILTERS.priceLabel}
            onChange={(next) => set({ priceLabel: next })}
          />

          <FilterDropdown
            label="Sort by"
            icon={<ArrowUpDown size={16} />}
            options={sortOptions}
            value={String(sort)}
            active={sort !== DEFAULT_FILTERS.sort}
            onChange={(next) => set({ sort: next as CatalogueFilters["sort"] })}
          />
        </div>

        {hasErrors && (
          <div className={styles.statusRow}>
            {roots.error && (
              <button type="button" className={styles.retryBtn} onClick={roots.retry}>
                Retry loading categories
              </button>
            )}
            {children.error && (
              <button type="button" className={styles.retryBtn} onClick={children.retry}>
                Retry loading subcategories
              </button>
            )}
            {statesError && (
              <button
                type="button"
                className={styles.retryBtn}
                onClick={() => {
                  setStatesError(false);
                  setAvailableStates(null);
                  setStatesAttempt((attempt) => attempt + 1);
                }}
              >
                Retry loading states
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   Dropdown used by the filter panel
   Desktop: floating menu. Phones: bottom sheet.
   ========================================================= */

interface DropdownOption {
  value: string;
  label: string;
}

interface BaseProps {
  /** Small caption shown above the selected value, and the sheet title on mobile. */
  label: string;
  icon?: ReactNode;
  options: DropdownOption[];
  /** Shown when nothing is selected. */
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  emptyText?: string;
  /** Highlights the trigger. Defaults to "has a non-empty value". */
  active?: boolean;
  searchPlaceholder?: string;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string;
  onChange: (value: string) => void;
}

interface MultiProps extends BaseProps {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
}

type FilterDropdownProps = SingleProps | MultiProps;

/** Lists longer than this get a search box. */
const SEARCH_THRESHOLD = 8;
const MENU_MIN_WIDTH = 260;
const MENU_EST_HEIGHT = 340;
const VIEWPORT_GAP = 12;
const MOBILE_QUERY = "(max-width: 639px)";

type MenuPosition = { top?: number; bottom?: number; left: number; width: number };

function FilterDropdown(props: FilterDropdownProps) {
  const {
    label,
    icon,
    options,
    placeholder = "Select",
    disabled = false,
    loading = false,
    emptyText = "No options available",
    searchPlaceholder = "Search...",
  } = props;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const id = useId();
  const menuId = `${id}-menu`;

  const selectedValues = props.multiple ? props.value : [props.value];
  const isSelected = (value: string) => selectedValues.includes(value);
  const isActive =
    props.active ?? (props.multiple ? props.value.length > 0 : props.value !== "");

  const showSearch = options.length > SEARCH_THRESHOLD;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter((option) => option.label.toLowerCase().includes(normalizedQuery))
    : options;

  // ---------- Trigger text ----------
  let displayValue: string;
  if (loading && options.length === 0) {
    displayValue = "Loading...";
  } else if (props.multiple) {
    if (props.value.length === 0) {
      displayValue = placeholder;
    } else {
      const first =
        options.find((option) => option.value === props.value[0])?.label ?? props.value[0];
      displayValue = props.value.length > 1 ? `${first} +${props.value.length - 1}` : first;
    }
  } else {
    const match = options.find((option) => option.value === props.value);
    displayValue = match?.label ?? (props.value || placeholder);
  }

  // ---------- Positioning (desktop popover; mobile uses a bottom sheet via CSS) ----------
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, MENU_MIN_WIDTH),
      window.innerWidth - VIEWPORT_GAP * 2
    );
    const left = Math.max(
      VIEWPORT_GAP,
      Math.min(rect.left, window.innerWidth - width - VIEWPORT_GAP)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < MENU_EST_HEIGHT && rect.top > spaceBelow;

    setPosition(
      openUpward
        ? { bottom: window.innerHeight - rect.top + 6, left, width }
        : { top: rect.bottom + 6, left, width }
    );
  }, []);

  const close = useCallback((focusTrigger = true) => {
    setOpen(false);
    setQuery("");
    if (focusTrigger) triggerRef.current?.focus();
  }, []);

  const openMenu = () => {
    if (disabled) return;
    updatePosition();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  // Close on outside press / Escape; follow the trigger on scroll and resize
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, close, updatePosition]);

  // Lock page scroll while the mobile bottom sheet is open
  useEffect(() => {
    if (!open || !window.matchMedia(MOBILE_QUERY).matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Move focus into the menu when it opens
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const isTouch = window.matchMedia("(pointer: coarse)").matches;
      if (showSearch && !isTouch) {
        searchRef.current?.focus();
        return;
      }
      const items = getOptionElements();
      const selected = items.find((item) => item.getAttribute("aria-selected") === "true");
      (selected ?? items[0])?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const getOptionElements = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLElement>("[role='option']") ?? []);

  const handleSelect = (value: string) => {
    if (props.multiple) {
      const next = props.value.includes(value)
        ? props.value.filter((item) => item !== value)
        : [...props.value, value];
      props.onChange(next);
    } else {
      props.onChange(value);
      close();
    }
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu();
    }
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = getOptionElements();
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        items[Math.min(items.length - 1, index + 1)]?.focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        if (index <= 0 && showSearch) searchRef.current?.focus();
        else items[Math.max(0, index - 1)]?.focus();
        break;
      case "Home":
        event.preventDefault();
        items[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        items[items.length - 1]?.focus();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      getOptionElements()[0]?.focus();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const first = filteredOptions[0];
      if (first) handleSelect(first.value);
    }
  };

  const menuStyle = {
    "--dd-top": position?.top !== undefined ? `${position.top}px` : "auto",
    "--dd-bottom": position?.bottom !== undefined ? `${position.bottom}px` : "auto",
    "--dd-left": `${position?.left ?? 0}px`,
    "--dd-width": `${position?.width ?? MENU_MIN_WIDTH}px`,
  } as CSSProperties;

  const menu = open ? (
    <>
      <div className={styles.overlay} onClick={() => close(false)} aria-hidden />
      <div
        ref={menuRef}
        id={menuId}
        className={`${styles.menu} ${position?.bottom !== undefined ? styles.menuUp : ""}`}
        style={menuStyle}
        role="dialog"
        aria-label={label}
      >
        <div className={styles.sheetHeader}>
          <span className={styles.sheetTitle}>{label}</span>
          <button
            type="button"
            className={styles.sheetClose}
            onClick={() => close()}
            aria-label={`Close ${label}`}
          >
            <X size={16} />
          </button>
        </div>

        {showSearch && (
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} aria-hidden />
            <input
              ref={searchRef}
              type="text"
              className={styles.searchInput}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onSearchKeyDown}
              aria-label={`Search ${label}`}
            />
            {query && (
              <button
                type="button"
                className={styles.searchClear}
                onClick={() => {
                  setQuery("");
                  searchRef.current?.focus();
                }}
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        <div
          ref={listRef}
          role="listbox"
          aria-label={label}
          aria-multiselectable={props.multiple || undefined}
          className={styles.list}
          onKeyDown={onListKeyDown}
        >
          {loading && options.length === 0 ? (
            <p className={styles.empty}>Loading...</p>
          ) : filteredOptions.length === 0 ? (
            <p className={styles.empty}>{normalizedQuery ? "No matches found" : emptyText}</p>
          ) : (
            filteredOptions.map((option) => {
              const selected = isSelected(option.value);
              return (
                <div
                  key={option.value || "__all__"}
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  className={`${styles.option} ${selected ? styles.optionSelected : ""}`}
                  onClick={() => handleSelect(option.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleSelect(option.value);
                    }
                  }}
                >
                  {props.multiple && (
                    <span
                      className={`${styles.checkbox} ${selected ? styles.checkboxOn : ""}`}
                      aria-hidden
                    >
                      {selected && <Check size={12} strokeWidth={3} />}
                    </span>
                  )}
                  <span className={styles.optionLabel}>{option.label}</span>
                  {!props.multiple && selected && (
                    <Check size={15} className={styles.optionCheck} aria-hidden />
                  )}
                </div>
              );
            })
          )}
        </div>

        {props.multiple && (
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.footerGhost}
              onClick={() => props.onChange([])}
              disabled={props.value.length === 0}
            >
              Clear
            </button>
            <button type="button" className={styles.footerPrimary} onClick={() => close()}>
              Done{props.value.length > 0 ? ` (${props.value.length})` : ""}
            </button>
          </div>
        )}
      </div>
    </>
  ) : null;

  return (
    <div ref={rootRef} className={`${styles.root} ${open ? styles.rootOpen : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${isActive ? styles.triggerActive : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        {icon && (
          <span className={styles.icon} aria-hidden>
            {icon}
          </span>
        )}
        <span className={styles.text}>
          <span className={styles.caption}>{label}</span>
          <span className={styles.value}>{displayValue}</span>
        </span>
        <ChevronDown size={16} className={styles.chevron} aria-hidden />
      </button>

      {menu && createPortal(menu, document.body)}
    </div>
  );
}