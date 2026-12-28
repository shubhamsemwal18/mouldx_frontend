"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  Building2, CalendarCheck, CalendarDays, CalendarPlus, CircleCheck, Clock3, Hash, IndianRupee, Mail, Map, MapPin, Package, Phone,
  ReceiptText, Tag, User, X,
} from "lucide-react";
import { getApiErrorMessage } from "@/app/lib/api";
import { bookingMoney, formatBookingDate } from "@/app/lib/booking-dates";
import { chatApi } from "@/app/lib/chat-api";
import { chatDay } from "@/app/lib/chat-format";
import type { ChatParticipant } from "@/app/lib/chat-types";
import styles from "./ParticipantProfile.module.css";

const UNAVAILABLE = "Not available";

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <span className={styles.icon} aria-hidden="true">{icon}</span>
      <div className={styles.detail}>
        <dt>{label}</dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      <dl className={styles.list}>{children}</dl>
    </section>
  );
}

/**
 * The other person in a booking chat, their firm, and that chat's booking. The
 * server decides who that is and which details may be shared.
 */
export default function ParticipantProfile({
  conversationId,
  role,
  onClose,
}: {
  conversationId: string;
  role: "Customer" | "Host";
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [person, setPerson] = useState<ChatParticipant>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
    // Start focus on the dialog, not the close button, so touch users don't see a focus ring.
    dialog.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    chatApi.participant(conversationId, controller.signal).then(setPerson, (err) => {
      if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load these details."));
    });
    return () => controller.abort();
  }, [conversationId, attempt]);

  // The dialog has no padding, so a click on the element itself is on the backdrop
  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  // Missing only while an older server is still answering.
  const firm = person?.firm;
  const booking = person?.booking;
  const phone = person?.phone && (person.phone.startsWith("+") ? person.phone : `+91 ${person.phone}`);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={styles.dialog}
      aria-label={`${role} details`}
      onClose={onClose}
      onClick={onDialogClick}
    >
      <div className={styles.header}>
        <h2>{role} details</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className={styles.body}>
        {person ? (
          <>
            <Section title="Personal Details">
              <Row icon={<User size={18} />} label="Full name">{person.fullName || UNAVAILABLE}</Row>
              <Row icon={<Mail size={18} />} label="Personal email address">
                {person.email ? <a href={`mailto:${person.email}`}>{person.email}</a> : UNAVAILABLE}
              </Row>
              <Row icon={<Phone size={18} />} label="Phone number">
                {phone ? <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a> : UNAVAILABLE}
              </Row>
            </Section>
            <Section title="Firm Details">
              <Row icon={<Building2 size={18} />} label="Firm name">{firm?.name || UNAVAILABLE}</Row>
              <Row icon={<MapPin size={18} />} label="Firm address">{firm?.address || UNAVAILABLE}</Row>
              <Row icon={<Mail size={18} />} label="Firm email">
                {firm?.email ? <a href={`mailto:${firm.email}`}>{firm.email}</a> : UNAVAILABLE}
              </Row>
              <Row icon={<Map size={18} />} label="State">{firm?.state || UNAVAILABLE}</Row>
              <Row icon={<ReceiptText size={18} />} label="GSTIN">{firm?.gstNumber || UNAVAILABLE}</Row>
            </Section>
            <Section title="Booking Details">
              <Row icon={<Hash size={18} />} label="Booking ID">{booking?.code || UNAVAILABLE}</Row>
              <Row icon={<Package size={18} />} label="Product name">{booking?.product.name || UNAVAILABLE}</Row>
              <Row icon={<Tag size={18} />} label="Product ID">{booking?.product.code || UNAVAILABLE}</Row>
              <Row icon={<CircleCheck size={18} />} label="Booking status">
                {booking ? <span className={styles.status}>{booking.status}</span> : UNAVAILABLE}
              </Row>
              <Row icon={<CalendarPlus size={18} />} label="Booking created">{booking?.createdAt ? chatDay(booking.createdAt) : UNAVAILABLE}</Row>
              <Row icon={<CalendarDays size={18} />} label="Start date">{booking ? formatBookingDate(booking.startDate) : UNAVAILABLE}</Row>
              <Row icon={<CalendarCheck size={18} />} label="End date">{booking ? formatBookingDate(booking.endDate) : UNAVAILABLE}</Row>
              <Row icon={<Clock3 size={18} />} label="Duration">
                {booking?.days ? `${booking.days} ${booking.days === 1 ? "Day" : "Days"}` : UNAVAILABLE}
              </Row>
              <Row icon={<IndianRupee size={18} />} label="Booking amount">
                {typeof booking?.total === "number" ? bookingMoney(booking.total) : UNAVAILABLE}
              </Row>
            </Section>
          </>
        ) : error ? (
          <div className={styles.state} role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Try again</button>
          </div>
        ) : (
          <p className={styles.state} role="status">Loading details...</p>
        )}
      </div>
    </dialog>
  );
}
