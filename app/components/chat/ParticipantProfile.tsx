"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Mail, Phone, User, X } from "lucide-react";
import { getApiErrorMessage } from "@/app/lib/api";
import { chatApi } from "@/app/lib/chat-api";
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

/** Contact details of the other person in a booking chat. The server decides who that is. */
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
          <dl className={styles.list}>
            <Row icon={<User size={18} />} label="Full name">{person.fullName || UNAVAILABLE}</Row>
            <Row icon={<Mail size={18} />} label="Email address">
              {person.email ? <a href={`mailto:${person.email}`}>{person.email}</a> : UNAVAILABLE}
            </Row>
            <Row icon={<Phone size={18} />} label="Phone number">
              {phone ? <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a> : UNAVAILABLE}
            </Row>
          </dl>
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
