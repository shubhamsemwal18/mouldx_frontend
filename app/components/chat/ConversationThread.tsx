"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  MessageCircle,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { chatApi } from "@/app/lib/chat-api";
import { getApiErrorMessage } from "@/app/lib/api";
import { chatDay, chatTimestamp } from "@/app/lib/chat-format";
import { useAuth } from "@/app/lib/auth-context";
import { bookingDetailPath } from "@/app/lib/booking-routing";
import { useHomeView } from "@/app/lib/home-view";
import type { ChatMessage, Conversation } from "@/app/lib/chat-types";
import ParticipantProfile from "./ParticipantProfile";
import styles from "./Chat.module.css";

/** How often an open chat checks for new messages, and the slowest it gets while offline. */
const POLL_MS = 4000;
const MAX_POLL_MS = 15000;
/** How often a support chat rechecks its ticket and booking status when no messages arrive. */
const STATUS_MS = 30000;

interface ThreadData {
  thread: Conversation;
  messages: ChatMessage[];
  hasOlder: boolean;
  before: number | null;
}
const mergeMessages = (...groups: ChatMessage[][]) =>
  [
    ...new Map(groups.flat().map((message) => [message._id, message])).values(),
  ].sort((a, b) => a.sequence - b.sequence);

export default function ConversationThread({
  id,
  admin = false,
  ownerArea = false,
}: {
  id: string;
  admin?: boolean;
  ownerArea?: boolean;
}) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <ThreadContent
      key={`${user._id}:${id}:${admin}`}
      id={id}
      admin={admin}
      ownerArea={ownerArea}
    />
  );
}

function ThreadContent({
  id,
  admin,
  ownerArea,
}: {
  id: string;
  admin: boolean;
  ownerArea: boolean;
}) {
  const base = admin ? "/admin/support" : ownerArea ? "/owner/inbox" : "/inbox";
  const mode = useHomeView() === "owner" ? "host" : "customer";
  const [data, setData] = useState<ThreadData>();
  const [attempt, setAttempt] = useState(0);
  const [initialError, setInitialError] = useState<{
    attempt: number;
    message: string;
  }>();
  const [error, setError] = useState("");
  const [readWarning, setReadWarning] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<
    "older" | "refresh" | "send" | "status" | null
  >(null);
  const [showProfile, setShowProfile] = useState(false);
  const inFlight = useRef(false);
  /** Everything up to this sequence has been fetched. Own sends do not advance it. */
  const fetchedThrough = useRef(0);
  /** Sequence still to be marked as read, or 0. */
  const pendingRead = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const olderSentinel = useRef<HTMLDivElement>(null);
  const pendingMessage = useRef<{
    text: string;
    clientMessageId: string;
  } | null>(null);
  const scrollPlan = useRef<
    { kind: "bottom" } | { kind: "prepend"; height: number; top: number } | null
  >(null);

  const acknowledge = useCallback(
    async (sequence: number, signal?: AbortSignal) => {
      try {
        await chatApi.read(id, sequence, admin);
        if (pendingRead.current <= sequence) pendingRead.current = 0;
        if (!signal?.aborted) setReadWarning("");
      } catch {
        if (!signal?.aborted)
          setReadWarning(
            "Read status could not be updated. Refresh to try again.",
          );
      }
    },
    [id, admin],
  );
  useEffect(() => {
    const lifecycle = new AbortController();
    controller.current = lifecycle;
    Promise.all([
      chatApi.get(id, admin, lifecycle.signal),
      chatApi.messages(id, {}, admin, lifecycle.signal),
    ]).then(
      ([thread, page]) => {
        if (lifecycle.signal.aborted) return;
        const latest = page.messages.at(-1)?.sequence || 0;
        fetchedThrough.current = latest;
        pendingRead.current = latest;
        scrollPlan.current = { kind: "bottom" };
        setData({
          thread,
          messages: page.messages,
          hasOlder: page.pagination.hasMore,
          before: page.pagination.before,
        });
        void acknowledge(latest, lifecycle.signal);
      },
      (err) => {
        if (!lifecycle.signal.aborted)
          setInitialError({
            attempt,
            message: getApiErrorMessage(err, "Conversation not found."),
          });
      },
    );
    return () => lifecycle.abort();
  }, [id, admin, attempt, acknowledge]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const plan = scrollPlan.current;
    if (!element || !plan) return;
    element.scrollTop =
      plan.kind === "bottom"
        ? element.scrollHeight
        : plan.top + element.scrollHeight - plan.height;
    scrollPlan.current = null;
  }, [data?.messages]);

  const loadOlder = useCallback(async () => {
    const signal = controller.current?.signal;
    if (
      !data?.hasOlder ||
      !data.before ||
      !scroller.current ||
      inFlight.current ||
      signal?.aborted
    )
      return;
    inFlight.current = true;
    setBusy("older");
    setError("");
    const position = {
      kind: "prepend" as const,
      height: scroller.current.scrollHeight,
      top: scroller.current.scrollTop,
    };
    try {
      const page = await chatApi.messages(
        id,
        { before: data.before },
        admin,
        signal,
      );
      if (signal?.aborted) return;
      position.top = scroller.current?.scrollTop ?? position.top;
      scrollPlan.current = position;
      setData(
        (previous) =>
          previous && {
            ...previous,
            messages: mergeMessages(page.messages, previous.messages),
            hasOlder: page.pagination.hasMore,
            before: page.pagination.before,
          },
      );
    } catch (err) {
      if (!signal?.aborted)
        setError(getApiErrorMessage(err, "Unable to load earlier messages."));
    } finally {
      if (!signal?.aborted) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  }, [data, id, admin]);
  useEffect(() => {
    const target = olderSentinel.current;
    const root = scroller.current;
    if (!data?.hasOlder || !target || !root || busy || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadOlder();
      },
      { root, rootMargin: "80px 0px 0px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [data?.hasOlder, busy, error, loadOlder]);

  // Chats update themselves. Only the admin support desk keeps its refresh button.
  const live = Boolean(data) && !admin;
  const support = data?.thread.kind === "support";
  useEffect(() => {
    if (!live) return;
    let timer: number | undefined;
    let delay = POLL_MS;
    let request: AbortController | undefined;
    let statusCheckedAt = Date.now();

    const sync = async (event?: Event) => {
      window.clearTimeout(timer);
      request?.abort();
      // Back in view or online again: recheck everything.
      if (event) statusCheckedAt = 0;
      if (document.hidden) return;
      const { signal } = (request = new AbortController());
      try {
        let after = fetchedThrough.current;
        let hasMore = true;
        const incoming: ChatMessage[] = [];
        while (hasMore) {
          const page = await chatApi.messages(id, { after }, admin, signal);
          if (signal.aborted) return;
          incoming.push(...page.messages);
          after = page.pagination.after ?? after;
          hasMore = page.pagination.hasMore;
        }
        // While sending or loading earlier messages, leave these for the next round.
        if (incoming.length && !inFlight.current) {
          const element = scroller.current;
          if (
            element &&
            element.scrollHeight - element.scrollTop - element.clientHeight < 100
          )
            scrollPlan.current = { kind: "bottom" };
          fetchedThrough.current = after;
          if (incoming.some((message) => message.sender === "other"))
            pendingRead.current = after;
          setData(
            (previous) =>
              previous && {
                ...previous,
                messages: mergeMessages(previous.messages, incoming),
              },
          );
        }
        if (pendingRead.current) await acknowledge(pendingRead.current, signal);
        if (incoming.length) statusCheckedAt = 0;
        if (support && Date.now() - statusCheckedAt >= STATUS_MS) {
          const thread = await chatApi.get(id, admin, signal);
          if (signal.aborted) return;
          statusCheckedAt = Date.now();
          if (!inFlight.current) setData((previous) => previous && { ...previous, thread });
        }
        delay = POLL_MS;
      } catch {
        delay = Math.min(delay * 2, MAX_POLL_MS);
      }
      if (!signal.aborted) timer = window.setTimeout(sync, delay);
    };

    timer = window.setTimeout(sync, delay);
    // Catch up at once when the tab is shown again or the connection returns.
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      window.clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [live, support, id, admin, acknowledge]);

  const refresh = async () => {
    const signal = controller.current?.signal;
    if (!data || inFlight.current || signal?.aborted) return;
    inFlight.current = true;
    setBusy("refresh");
    setError("");
    const element = scroller.current;
    const atBottom =
      !element ||
      element.scrollHeight - element.scrollTop - element.clientHeight < 100;
    try {
      const thread = await chatApi.get(id, admin, signal);
      let after = fetchedThrough.current;
      const incoming: ChatMessage[] = [];
      let target: number | undefined;
      do {
        const page = await chatApi.messages(id, { after }, admin, signal);
        if (signal?.aborted) return;
        target ??= page.latestSequence;
        incoming.push(...page.messages);
        if (!page.pagination.after || page.pagination.after <= after) break;
        after = page.pagination.after;
        if (!page.pagination.hasMore) break;
      } while (after < target);
      if (atBottom) scrollPlan.current = { kind: "bottom" };
      fetchedThrough.current = after;
      setData(
        (previous) =>
          previous && {
            ...previous,
            thread,
            messages: mergeMessages(previous.messages, incoming),
          },
      );
      await acknowledge(after, signal);
    } catch (err) {
      if (!signal?.aborted)
        setError(
          getApiErrorMessage(err, "Unable to refresh this conversation."),
        );
    } finally {
      if (!signal?.aborted) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    const signal = controller.current?.signal;
    if (
      !text ||
      text.length > 4000 ||
      !data?.thread.canSend ||
      inFlight.current ||
      signal?.aborted
    )
      return;
    if (pendingMessage.current?.text !== text)
      pendingMessage.current = { text, clientMessageId: crypto.randomUUID() };
    inFlight.current = true;
    setBusy("send");
    setError("");
    try {
      const message = await chatApi.send(
        id,
        text,
        pendingMessage.current.clientMessageId,
        admin,
      );
      if (signal?.aborted) return;
      scrollPlan.current = { kind: "bottom" };
      setData(
        (previous) =>
          previous && {
            ...previous,
            thread: { ...previous.thread, status: "open" },
            messages: mergeMessages(previous.messages, [message]),
          },
      );
      setDraft("");
      pendingMessage.current = null;
    } catch (err) {
      if (!signal?.aborted)
        setError(
          getApiErrorMessage(err, "Message could not be sent. Try again."),
        );
    } finally {
      if (!signal?.aborted) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  };
  const toggleStatus = async () => {
    const signal = controller.current?.signal;
    if (!data || !admin || inFlight.current || signal?.aborted) return;
    inFlight.current = true;
    setBusy("status");
    setError("");
    try {
      const thread = await chatApi.status(
        id,
        data.thread.status === "open" ? "resolved" : "open",
        true,
      );
      if (!signal?.aborted)
        setData((previous) => previous && { ...previous, thread });
    } catch (err) {
      if (!signal?.aborted)
        setError(getApiErrorMessage(err, "Unable to update support status."));
    } finally {
      if (!signal?.aborted) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  };

  if (!data)
    return (
      <div className={styles.state}>
        {initialError?.attempt === attempt ? (
          <>
            <p role="alert">{initialError.message}</p>
            <button
              className={styles.textButton}
              onClick={() => setAttempt((n) => n + 1)}
            >
              Try again
            </button>
          </>
        ) : (
          <p role="status">Loading conversation...</p>
        )}
        <Link href={base}>Back to inbox</Link>
      </div>
    );
  const { thread, messages } = data;
  const { booking } = thread;
  const bookingHref = booking && (admin ? `/admin/bookings/${booking._id}` : bookingDetailPath(booking._id, thread.viewerRole === "host" ? "host" : "customer", mode));
  return (
    <section
      className={`${styles.chat} ${admin ? styles.adminChat : ""}`}
      aria-label="Conversation"
    >
      <header className={styles.chatHeader}>
        <Link
          href={base}
          className={styles.iconButton}
          aria-label="Back to inbox"
          title="Back to inbox"
        >
          <ArrowLeft size={19} />
        </Link>
        {thread.kind === "support" ? (
          <span className={`${styles.avatar} ${styles.supportAvatar}`}>
            <ShieldCheck size={20} />
          </span>
        ) : (
          <button
            type="button"
            className={`${styles.avatar} ${styles.profileIcon}`}
            onClick={() => setShowProfile(true)}
            aria-label={`View profile of ${thread.title}`}
          >
            <MessageCircle size={20} />
          </button>
        )}
        <div className={styles.chatIdentity}>
          <h1>
            {thread.kind === "support" ? (
              thread.title
            ) : (
              <button
                type="button"
                className={styles.profileName}
                onClick={() => setShowProfile(true)}
                aria-haspopup="dialog"
              >
                {thread.title}
              </button>
            )}
          </h1>
          <p>
            {booking?.code ?? "Support ticket"}
            {thread.kind === "support"
              ? ` · ${thread.status === "resolved" ? "Resolved" : booking ? "Support" : "Open"}`
              : " · Booking chat"}
          </p>
        </div>
        {admin && (
          <button
            className={`${styles.iconButton} ${thread.status === "resolved" ? styles.resolveActive : ""}`}
            onClick={toggleStatus}
            disabled={Boolean(busy)}
            aria-label={
              thread.status === "resolved"
                ? "Reopen conversation"
                : "Mark resolved"
            }
            title={
              thread.status === "resolved"
                ? "Reopen conversation"
                : "Mark resolved"
            }
          >
            <CheckCircle2 size={19} />
          </button>
        )}
        {admin && (
          <button
            className={styles.iconButton}
            onClick={refresh}
            disabled={Boolean(busy)}
            aria-label="Refresh chat"
            title="Refresh chat"
          >
            <RefreshCw
              size={18}
              className={busy === "refresh" ? styles.spin : undefined}
            />
          </button>
        )}
      </header>
      {showProfile && (
        <ParticipantProfile
          conversationId={id}
          role={thread.viewerRole === "host" ? "Customer" : "Host"}
          onClose={() => setShowProfile(false)}
        />
      )}
      {booking && bookingHref ? <Link className={styles.bookingContext} href={bookingHref}>
        <span className={styles.contextImage}>
          {booking.product.imageUrl ? (
            <Image
              src={booking.product.imageUrl}
              alt=""
              fill
              sizes="46px"
              unoptimized
            />
          ) : (
            <Package size={22} />
          )}
        </span>
        <div>
          <strong>{booking.product.name}</strong>
          <p>
            {booking.product.code} · {booking.code}
          </p>
        </div>
        <span
          className={styles.bookingStatus}
          data-status={String(booking.status).toLowerCase()}
        >
          {booking.status === "pending"
            ? "Pending"
            : booking.status}
        </span>
      </Link> : <p className={styles.ticketSubject}>{thread.subject}</p>}
      {/* Live chats retry this on their own */}
      {readWarning && !live && (
        <p className={styles.readWarning} role="status">
          {readWarning}
        </p>
      )}
      {error && (
        <div className={styles.chatError} role="alert">
          {error}
          <button
            className={styles.textButton}
            onClick={() => setError("")}
            disabled={Boolean(busy)}
          >
            Dismiss
          </button>
        </div>
      )}
      <div
        className={styles.messages}
        ref={scroller}
        aria-label="Messages"
        tabIndex={0}
      >
        {data.hasOlder && (
          <div className={styles.older} ref={olderSentinel}>
            <span role="status">
              {busy === "older"
                ? "Loading earlier messages..."
                : "Earlier messages"}
            </span>
            {error && (
              <button className={styles.textButton} onClick={loadOlder}>
                Try again
              </button>
            )}
          </div>
        )}
        {messages.length === 0 && (
          <div className={styles.emptyConversation}>
            <MessageCircle size={32} strokeWidth={1.4} />
            <p>No messages yet.</p>
          </div>
        )}
        {messages.map((message, index) => (
          <Fragment key={message._id}>
            {(index === 0 ||
              chatDay(message.createdAt) !==
                chatDay(messages[index - 1].createdAt)) && (
              <p className={styles.daySeparator}>
                {chatDay(message.createdAt)}
              </p>
            )}
            <div
              className={
                message.sender === "me" ? styles.rowMe : styles.rowOther
              }
            >
              <div
                className={
                  message.sender === "me" ? styles.bubbleMe : styles.bubbleOther
                }
              >
                {admin &&
                  message.senderRole === "admin" &&
                  message.sender !== "me" && (
                    <span className={styles.senderLabel}>MouldX Support</span>
                  )}
                <p>{message.text}</p>
                <time dateTime={message.createdAt}>
                  {chatTimestamp(message.createdAt)}
                </time>
              </div>
            </div>
          </Fragment>
        ))}
      </div>
      <form onSubmit={send} className={styles.composer}>
        <textarea
          rows={1}
          aria-label="Message"
          placeholder={
            thread.canSend ? "Type a message..." : "Booking approval required"
          }
          value={draft}
          disabled={!thread.canSend || busy === "send"}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={4000}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          type="submit"
          className={styles.sendButton}
          disabled={!draft.trim() || !thread.canSend || Boolean(busy)}
          aria-label="Send message"
          title="Send message"
        >
          {busy === "send" ? (
            <RefreshCw size={19} className={styles.spin} />
          ) : (
            <Send size={19} />
          )}
        </button>
      </form>
    </section>
  );
}
