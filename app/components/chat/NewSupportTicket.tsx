"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getApiErrorMessage } from "@/app/lib/api";
import { chatApi } from "@/app/lib/chat-api";
import styles from "./Chat.module.css";

export default function NewSupportTicket({ ownerArea = false }: { ownerArea?: boolean }) {
  const base = ownerArea ? "/owner/inbox" : "/inbox";
  const router = useRouter();
  const [issue, setIssue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const pending = useRef<{ text: string; clientMessageId: string } | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = issue.trim();
    if (!text || request.current) return;
    if (pending.current?.text !== text) {
      pending.current = { text, clientMessageId: crypto.randomUUID() };
    }
    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    setError("");
    try {
      const ticket = await chatApi.createTicket(text, pending.current.clientMessageId, controller.signal);
      if (!controller.signal.aborted) router.replace(`${base}/${ticket._id}`);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(getApiErrorMessage(err, "Could not create your support ticket. Try again."));
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSubmitting(false);
    }
  };

  return (
    <section className={`${styles.inbox} ${styles.ticketPage}`}>
      <div className={`${styles.inboxHeading} ${styles.ticketHeading}`}>
        <Link href={base} className={styles.iconButton} aria-label="Back to inbox">
          <ArrowLeft size={19} aria-hidden="true" />
        </Link>
        <h1>New support ticket</h1>
      </div>
      <form className={styles.ticketForm} onSubmit={submit}>
        <label htmlFor="ticket-issue">Describe your issue</label>
        <textarea
          id="ticket-issue"
          rows={6}
          required
          maxLength={4000}
          value={issue}
          onChange={(event) => setIssue(event.target.value)}
          disabled={submitting}
        />
        {error && <p className={styles.ticketError} role="alert">{error}</p>}
        <button type="submit" className={styles.ticketButton} disabled={submitting || !issue.trim()}>
          {submitting ? "Creating ticket..." : "Create ticket"}
        </button>
      </form>
    </section>
  );
}
