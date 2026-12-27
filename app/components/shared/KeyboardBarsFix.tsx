"use client";

import { useEffect } from "react";

/** Fields that open the on-screen keyboard. Dates and dropdowns open pickers instead. */
const TYPING_FIELDS =
  'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"], [type="hidden"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="date"], [type="time"], [type="month"], [type="week"], [type="datetime-local"])';

/** Keyboards take more height than this; browser toolbars showing or hiding take less. */
const MIN_KEYBOARD_HEIGHT = 150;

/** How long a keyboard may take to appear after a tap, or to leave after a blur. */
const SETTLE_MS = 1000;

/** Set on <html> while the keyboard is open. globals.css then hides every [data-bottom-bar]. */
const KEYBOARD_OPEN = "data-keyboard-open";

/**
 * Keeps bars pinned to the bottom of the screen from riding up on top of the
 * mobile keyboard. Mark such a bar with `data-bottom-bar`; it is hidden without
 * affecting layout while the keyboard is open.
 *
 * Browsers do not announce the keyboard, so it is inferred from the focused
 * field and the loss of visible height. Bars hide as soon as a field is focused,
 * before the keyboard moves, and return once the height is back. Desktop is
 * left alone.
 */
export default function KeyboardBarsFix() {
  useEffect(() => {
    const viewport = window.visualViewport;
    // `-webkit-touch-callout` exists only on iOS and iPadOS.
    const isMobile = CSS.supports("-webkit-touch-callout", "none") || /Android/i.test(navigator.userAgent);
    if (!viewport || !isMobile) return;

    const root = document.documentElement;
    // Undo pinch-zoom, which also shrinks the visible height.
    const getHeight = () => viewport.height * viewport.scale;

    let width = root.clientWidth;
    let fullHeight = getHeight();
    /** The keyboard may be on its way in or out. */
    let settling = false;
    let timer: number | undefined;
    /** The last field focused brought up no keyboard, e.g. a Bluetooth one is connected. */
    let noKeyboard = false;

    const isTypingField = (element: Element | null) =>
      element instanceof HTMLElement &&
      element.matches(TYPING_FIELDS) &&
      element.inputMode !== "none" &&
      !(element as HTMLInputElement).readOnly;

    const update = () => {
      const active = document.activeElement;
      const typing = isTypingField(active);
      const focused = typing || Boolean(active?.matches("input, select"));

      if (root.clientWidth !== width) {
        // Rotated. With the keyboard open the full height cannot be measured, so
        // estimate it from the screen, less roughly 100px of system and browser bars.
        width = root.clientWidth;
        const shortSide = Math.min(screen.width, screen.height);
        const longSide = Math.max(screen.width, screen.height);
        fullHeight = root.hasAttribute(KEYBOARD_OPEN) ? (width > shortSide ? shortSide : longSide) - 100 : 0;
      }

      const height = getHeight();
      const covered = Math.max(fullHeight, root.clientHeight) - height > MIN_KEYBOARD_HEIGHT;
      if (covered && focused) {
        settling = false;
        noKeyboard = false;
      }

      const open = covered ? focused || settling : typing && settling;
      root.toggleAttribute(KEYBOARD_OPEN, open);
      fullHeight = focused || open ? Math.max(fullHeight, height) : height;
    };

    const settle = () => {
      settling = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        noKeyboard = settling && isTypingField(document.activeElement);
        settling = false;
        update();
      }, SETTLE_MS);
      update();
    };

    const onFocusIn = () => {
      if (!noKeyboard) settle();
    };
    // Android's back button closes the keyboard but keeps the focus; the next tap reopens it.
    const onClick = ({ target }: Event) => {
      if (target === document.activeElement && isTypingField(document.activeElement)) onFocusIn();
    };
    // Keep the bars hidden until the keyboard has actually gone.
    const onFocusOut = () => {
      if (root.hasAttribute(KEYBOARD_OPEN)) settle();
    };

    viewport.addEventListener("resize", update);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("click", onClick, true);

    return () => {
      viewport.removeEventListener("resize", update);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(timer);
      root.removeAttribute(KEYBOARD_OPEN);
    };
  }, []);

  return null;
}
