"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { formatBookingDate } from "@/app/lib/booking-dates";
import styles from "./Bookings.module.css";
import calStyles from "./BookingCalendar.module.css";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");
const toKey = (y: number, m: number, d: number) =>
  `${y}-${pad(m + 1)}-${pad(d)}`;

// Rental days are counted in India, whatever the phone's timezone
function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function parseKey(key: string) {
  const [y, m] = key.split("-").map(Number);
  return { y, m: m - 1 };
}

// 6 weeks x 7 days, week Monday se start
function buildGrid(y: number, m: number) {
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(y, m, 1 - offset + i);
    return {
      key: toKey(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: d.getMonth() === m,
    };
  });
}

/**
 * Date field for phones and tablets, used in place of <input type="date">.
 *
 * iOS fills an empty native date field with today as soon as it is tapped and
 * reports that as a choice, and closing its picker looks the same whether the
 * user confirmed or cancelled. iOS and Android also draw an empty field blank.
 * Here `onChange` runs only when a day is tapped.
 */
export default function DateFilter({
  value,
  onChange,
}: {
  value: string; // "YYYY-MM-DD" ya ""
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => parseKey(value || todayKey()));
  const dialog = useRef<HTMLDialogElement>(null);
  const today = todayKey();

  // Modal, so it is never clipped by the calendar popup or covered by the bottom nav
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    // Otherwise the first arrow button is focused and looks selected
    dialog.current?.focus();
  }, [open]);

  const openPicker = () => {
    setView(parseKey(value || todayKey()));
    setOpen(true);
  };

  // A tap on the dialog itself but outside its box is a tap on the backdrop
  const onDialogClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target !== e.currentTarget) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right) {
      setOpen(false);
    }
  };

  const shift = (delta: number) =>
    setView(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const pick = (key: string) => {
    onChange(key);
    setOpen(false);
  };

  const cells = buildGrid(view.y, view.m);

  return (
    <>
      <button
        type="button"
        className={`${calStyles.dateInput} ${calStyles.dateField}`}
        onClick={openPicker}
        aria-label={value ? `Go to date, ${formatBookingDate(value)} selected` : "Go to date, no date selected"}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {value ? value.split("-").reverse().join("-") : "dd-mm-yyyy"}
        <Calendar size={15} strokeWidth={2.4} aria-hidden />
      </button>

      {open && (
        <dialog
          ref={dialog}
          tabIndex={-1}
          className={styles.calPopover}
          aria-label="Choose a date"
          onClose={() => setOpen(false)}
          onClick={onDialogClick}
        >
          <div className={styles.calHeader}>
            <strong className={styles.calTitle}>
              {MONTHS[view.m]} {view.y}
            </strong>
            <div className={styles.calNav}>
              <button
                type="button"
                className={styles.calNavButton}
                onClick={() => shift(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className={styles.calNavButton}
                onClick={() => shift(1)}
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className={styles.calWeekdays} aria-hidden>
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className={styles.calGrid}>
            {cells.map(({ key, day, inMonth }) => (
              <button
                key={key}
                type="button"
                aria-label={key}
                aria-pressed={key === value}
                className={[
                  styles.calDay,
                  !inMonth ? styles.calDayOut : "",
                  key === today ? styles.calDayToday : "",
                  key === value ? styles.calDaySelected : "",
                ].join(" ")}
                onClick={() => pick(key)}
              >
                {day}
              </button>
            ))}
          </div>

          <div className={styles.calFooter}>
            <button
              type="button"
              className={styles.calLink}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.calLink}
              onClick={() => pick(today)}
            >
              Today
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}