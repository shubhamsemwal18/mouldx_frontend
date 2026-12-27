"use client";

import { useEffect } from "react";

/** iOS browsers zoom into a focused field whose CSS font size is below this. */
const MIN_FONT_SIZE = 16;

const TEXT_FIELDS =
  'select, textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"], [type="hidden"], [type="button"], [type="submit"], [type="reset"], [type="image"])';

const DATE_FIELDS = '[type="date"], [type="time"], [type="month"], [type="week"], [type="datetime-local"]';

const PROPERTIES = ["font-size", "font-size-adjust", "line-height", "letter-spacing", "width", "height"] as const;

/** While set on <html>, switches off the fallback rule in globals.css so designed sizes can be read. */
const MEASURING = "data-input-zoom-measuring";

/** x-height of the element's font as a fraction of its font size, measured at a large size for precision. */
function measureAspect({ fontFamily, fontStyle, fontWeight }: CSSStyleDeclaration) {
  const probe = document.createElement("span");
  Object.assign(probe.style, {
    position: "absolute",
    visibility: "hidden",
    width: "1ex",
    fontFamily,
    fontStyle,
    fontWeight,
    fontSize: "1000px",
  });
  document.body.append(probe);
  const aspect = probe.getBoundingClientRect().width / 1000;
  probe.remove();
  return aspect;
}

/**
 * Stops mobile browsers zooming in when a form field is focused, without
 * blocking pinch-to-zoom.
 *
 * iOS decides from the CSS font size alone. Smaller fields are therefore given
 * a 16px font size, and `font-size-adjust` draws the text at the size the
 * design asked for. Android gets the same treatment as a precaution.
 *
 * iOS before 16.4 has no `font-size-adjust`, so its field text really is 16px.
 * globals.css guarantees that without JavaScript; here the fields only keep
 * their designed dimensions. Desktop is left alone.
 */
export default function InputZoomFix() {
  useEffect(() => {
    // `-webkit-touch-callout` exists only on iOS and iPadOS.
    const isIos = CSS.supports("-webkit-touch-callout", "none");
    const canAdjust = CSS.supports("font-size-adjust", "0.5");
    if (!isIos && !(canAdjust && /Android/i.test(navigator.userAgent))) return;

    const root = document.documentElement;
    /** Every field already handled, with the inline styles to put back. */
    const originals = new Map<HTMLElement, [name: string, value: string, priority: string][]>();
    const aspects = new Map<string, number>();

    const getAspect = (style: CSSStyleDeclaration) => {
      const key = `${style.fontStyle}|${style.fontWeight}|${style.fontFamily}`;
      const aspect = aspects.get(key) ?? measureAspect(style);
      aspects.set(key, aspect);
      return aspect;
    };

    const fix = (field: HTMLElement) => {
      const style = getComputedStyle(field);
      const size = parseFloat(style.fontSize);
      // Android sizes the picker icon in date fields from the font size.
      if (!(size > 0 && size < MIN_FONT_SIZE) || (!isIos && field.matches(DATE_FIELDS))) {
        originals.set(field, []);
        return;
      }

      originals.set(field, PROPERTIES.map((name) =>
        [name, field.style.getPropertyValue(name), field.style.getPropertyPriority(name)]));
      const set = (name: (typeof PROPERTIES)[number], value: string) => field.style.setProperty(name, value, "important");

      // Relative line heights and letter spacing would otherwise grow with the font size.
      const { lineHeight, letterSpacing, width, height } = style;
      const before = field.getBoundingClientRect();
      set("line-height", lineHeight);
      set("letter-spacing", letterSpacing);
      if (canAdjust) set("font-size-adjust", String((getAspect(style) * size) / MIN_FONT_SIZE));
      set("font-size", `${MIN_FONT_SIZE}px`);
      if (canAdjust) return;

      const after = field.getBoundingClientRect();
      if (after.height !== before.height) set("height", height);
      // Dates and dropdowns size to their value, which a fixed width would cut off.
      if (after.width !== before.width && !field.matches(`select, ${DATE_FIELDS}`)) set("width", width);
    };

    const fixAll = () => {
      const fields = [...document.querySelectorAll<HTMLElement>(TEXT_FIELDS)].filter((field) => !originals.has(field));
      if (!fields.length) return;
      root.setAttribute(MEASURING, "");
      try {
        fields.forEach(fix);
      } finally {
        root.removeAttribute(MEASURING);
      }
    };

    fixAll();

    // Fields rendered later: navigation, modals, extra form rows.
    const observer = new MutationObserver((mutations) => {
      for (const field of originals.keys()) if (!field.isConnected) originals.delete(field);
      if (mutations.some(({ addedNodes }) => addedNodes.length > 0)) fixAll();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const restoreAll = () => {
      originals.forEach((properties, field) => {
        for (const [name, value, priority] of properties) field.style.setProperty(name, value, priority);
      });
      originals.clear();
    };

    const refresh = () => {
      restoreAll();
      fixAll();
    };

    // Rotation can switch media queries, so read the designed sizes again.
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      refresh();
    };
    window.addEventListener("resize", onResize);

    // A page's stylesheet can arrive after its fields, which changes their size.
    const onLoad = ({ target }: Event) => {
      if (target instanceof HTMLLinkElement && target.relList.contains("stylesheet")) refresh();
    };
    document.addEventListener("load", onLoad, true);

    // Last check before a tap focuses a field: recheck those that needed no change.
    const onTouch = () => {
      originals.forEach((properties, field) => {
        if (!properties.length) originals.delete(field);
      });
      fixAll();
    };
    document.addEventListener("touchstart", onTouch, { capture: true, passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("load", onLoad, true);
      document.removeEventListener("touchstart", onTouch, true);
      restoreAll();
    };
  }, []);

  return null;
}
