"use client";

import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import { Sora } from "next/font/google";
import styles from "./ComingSoon.module.css";

const sora = Sora({ subsets: ["latin"], display: "swap" });

// Example: "2027-01-15T09:00:00+05:30". Keep null to hide the countdown.
const LAUNCH_DATE: string | null = null;

const FEATURES = [
  { title: "Verified moulds", text: "Listings you can trust", path: "M5 12.5l4.5 4.5L19 7.5" },
  { title: "Across India", text: "Find moulds nationwide", path: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zm0-8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" },
  { title: "Easy booking", text: "Reserve without the hassle", path: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" },
];

function useCountdown(date: string | null) {
  const [diff, setDiff] = useState(0);

  useEffect(() => {
    if (!date) return;
    const target = new Date(date).getTime();
    if (Number.isNaN(target)) return;
    const tick = () => setDiff(Math.max(0, target - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [date]);

  if (diff <= 0) return [];
  return [
    { label: "Days", value: Math.floor(diff / 86_400_000) },
    { label: "Hours", value: Math.floor(diff / 3_600_000) % 24 },
    { label: "Minutes", value: Math.floor(diff / 60_000) % 60 },
    { label: "Seconds", value: Math.floor(diff / 1000) % 60 },
  ];
}

// Soft light that follows the mouse
function moveLight(e: PointerEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
}

export default function ComingSoon() {
  const units = useCountdown(LAUNCH_DATE);

  return (
    <main className={`${styles.page} ${sora.className}`} onPointerMove={moveLight}>
      {/* Mould halves that open to reveal the page */}
      <div className={`${styles.half} ${styles.left}`} aria-hidden>
        <i /><i />
      </div>
      <div className={`${styles.half} ${styles.right}`} aria-hidden>
        <i /><i />
      </div>

      <div className={styles.shell}>
        <section className={styles.hero}>
          <h1 className={styles.title}>Coming Soon</h1>
          <p className={styles.tagline}>The smarter way to find moulds is taking shape</p>
          <p className={styles.text}>
            MouldX connects manufacturers with verified moulds across India.
          </p>

          {units.length > 0 && (
            <ul className={styles.timer} aria-label="Time left until launch">
              {units.map((u) => (
                <li key={u.label}>
                  <strong>{String(u.value).padStart(2, "0")}</strong>
                  <span>{u.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <ul className={styles.features}>
          {FEATURES.map((f, i) => (
            <li key={f.title} style={{ "--i": i } as CSSProperties}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={f.path} />
              </svg>
              <div>
                <h2>{f.title}</h2>
                <p>{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}