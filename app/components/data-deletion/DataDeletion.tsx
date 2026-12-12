import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./DataDeletion.module.css";

type InlinePart = string | { text: string; href: string };

type Block =
  | { type: "p"; text: string | InlinePart[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "note"; text: string | InlinePart[] }
  | {
      type: "contact";
      name: string;
      lines: { label: string; value: string }[];
    };

type Section = {
  id: string;
  title: string;
  blocks: Block[];
};

const FALLBACK = "/images/mould-and-chair.webp";
const IMG = { hero: FALLBACK };

const EFFECTIVE_DATE = "December 11, 2026";
const EMAIL = "info@mouldx.in";
const SUBJECT = "Data Deletion Request";
const MAILTO = `mailto:${EMAIL}?subject=${encodeURIComponent(SUBJECT)}`;
const PRIVACY_PATH = "/privacy-policy"; // change if your privacy route is different

const INTRO: string[] = [
  "At MouldX, we respect your privacy and your right to request the deletion of your personal information.",
  "This page explains how users can request the deletion of their MouldX accounts and associated personal data, including information processed for authentication through WhatsApp.",
];

/*
  Block types:
    { type: "p", text }        -> text can be a string OR an array of strings / { text, href }
    { type: "ul", items }
    { type: "ol", items }      -> numbered steps
    { type: "note", text }     -> highlighted callout
    { type: "contact", name, lines: [{ label, value }] }
  URLs and email addresses inside text are linked automatically.
*/
const SECTIONS: Section[] = [
  {
    id: "how-to-request-data-deletion",
    title: "How to Request Data Deletion",
    blocks: [
      {
        type: "p",
        text: "To request the deletion of your account or personal information, please follow these steps:",
      },
      {
        type: "ol",
        items: [
          "Send an email to info@mouldx.in.",
          'Use the subject line "Data Deletion Request".',
          "Include your registered email address or mobile number.",
          "Specify whether you wish to delete your entire account or particular personal information.",
        ],
      },
      {
        type: "p",
        text: "For security purposes, we may request additional information necessary to verify your identity.",
      },
      {
        type: "note",
        text: "Please do not include passwords, One-Time Passwords (OTPs) or other confidential authentication credentials in your request.",
      },
    ],
  },
  {
    id: "information-that-may-be-deleted",
    title: "Information That May Be Deleted",
    blocks: [
      {
        type: "p",
        text: "Subject to applicable legal requirements, your deletion request may cover personal information held by MouldX, including:",
      },
      {
        type: "ul",
        items: [
          "Account and profile information.",
          "Registered mobile number.",
          "Registered email address.",
          "Personal contact information.",
          "Associated authentication and verification records.",
          "Other personal information linked to your account.",
        ],
      },
    ],
  },
  {
    id: "whatsapp-and-meta-related-data",
    title: "WhatsApp and Meta-Related Data",
    blocks: [
      {
        type: "p",
        text: "If you have used WhatsApp to receive OTPs or account verification messages from MouldX, you may request deletion of the associated personal information held by MouldX.",
      },
      {
        type: "p",
        text: "MouldX does not control all information independently retained by Meta or WhatsApp.",
      },
      {
        type: "p",
        text: "For information about managing or deleting data held directly by WhatsApp, please refer to its privacy policy at https://www.whatsapp.com/legal/privacy-policy.",
      },
    ],
  },
  {
    id: "data-deletion-process",
    title: "Data Deletion Process",
    blocks: [
      { type: "p", text: "After receiving your request, we will:" },
      {
        type: "ol",
        items: [
          "Review your request.",
          "Verify your identity where necessary.",
          "Identify the personal information associated with your account.",
          "Delete or anonymize eligible information.",
          "Notify you regarding the outcome of your request.",
        ],
      },
      {
        type: "p",
        text: "Requests will be processed within a reasonable period and in accordance with applicable legal requirements.",
      },
    ],
  },
  {
    id: "information-that-may-be-retained",
    title: "Information That May Be Retained",
    blocks: [
      {
        type: "p",
        text: "Certain information may be retained where necessary for:",
      },
      {
        type: "ul",
        items: [
          "Compliance with legal and regulatory obligations.",
          "Fraud prevention and security.",
          "Resolution of disputes.",
          "Enforcement of legal rights.",
          "Other lawful retention requirements.",
        ],
      },
      {
        type: "p",
        text: "Any retained information will remain subject to appropriate privacy and security measures.",
      },
    ],
  },
  {
    id: "consequences-of-account-deletion",
    title: "Consequences of Account Deletion",
    blocks: [
      {
        type: "p",
        text: "Deleting your MouldX account may result in the permanent loss of access to:",
      },
      {
        type: "ul",
        items: [
          "Your user profile.",
          "Account preferences.",
          "Associated product listings.",
          "Saved information and enquiries.",
          "Other account-specific platform features.",
        ],
      },
      {
        type: "p",
        text: "Some information previously shared with other users may remain with those users independently of MouldX.",
      },
    ],
  },
  {
    id: "contact-us",
    title: "Contact Us",
    blocks: [
      {
        type: "p",
        text: "For data deletion requests, privacy-related questions or grievances, please contact:",
      },
      {
        type: "contact",
        name: "MouldX",
        lines: [
          { label: "Email", value: "info@mouldx.in" },
          { label: "Subject", value: SUBJECT },
          { label: "Website", value: "https://www.mouldx.in" },
        ],
      },
      {
        type: "p",
        text: [
          "For further information about how we handle personal information, please refer to our ",
          { text: "Privacy Policy", href: PRIVACY_PATH },
          ".",
        ],
      },
    ],
  },
];

/* ---------- helpers: auto-link URLs + emails ---------- */
const AUTO =
  /(https?:\/\/[^\s]*[^\s.,;:)]|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;

function autoLink(text: string): ReactNode[] {
  return text.split(AUTO).map((part, i) => {
    if (!part) return null;
    if (i % 2 === 0) return part;
    if (/^https?:\/\//.test(part)) {
      return (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer">
          {part}
        </a>
      );
    }
    return (
      <a key={i} href={`mailto:${part}`}>
        {part}
      </a>
    );
  });
}

function renderInline(content: string | InlinePart[]): ReactNode {
  if (Array.isArray(content)) {
    return content.map((c, i) =>
      typeof c === "string" ? (
        <span key={i}>{autoLink(c)}</span>
      ) : (
        <Link key={i} href={c.href}>
          {c.text}
        </Link>
      )
    );
  }
  return autoLink(content);
}

function renderBlock(b: Block, i: number): ReactNode {
  switch (b.type) {
    case "ul":
      return (
        <ul key={i} className={styles.list}>
          {b.items.map((it) => (
            <li key={it}>{it}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={i} className={styles.steps}>
          {b.items.map((it) => (
            <li key={it}>
              <span>{renderInline(it)}</span>
            </li>
          ))}
        </ol>
      );
    case "note":
      return (
        <p key={i} className={styles.note}>
          {renderInline(b.text)}
        </p>
      );
    case "contact":
      return (
        <div key={i} className={styles.contactCard}>
          <strong className={styles.contactName}>{b.name}</strong>
          <dl className={styles.contactList}>
            {b.lines.map((l) => (
              <div key={l.label} className={styles.contactRow}>
                <dt>{l.label}</dt>
                <dd>{renderInline(l.value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      );
    default:
      return (
        <p key={i} className={styles.p}>
          {renderInline(b.text)}
        </p>
      );
  }
}

export default function DataDeletion() {
  return (
    <main className={styles.page}>
      {/* Hero */}
      <section className={styles.hero}>
        <Image src={IMG.hero} alt="" fill priority className={styles.cover} aria-hidden />
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>Legal</p>
          <h1 className={styles.heroTitle}>User Data Deletion Instructions</h1>
          <p className={styles.heroText}>
            How to request deletion of your MouldX account and personal information.
          </p>
          <span className={styles.pill}>Effective Date: {EFFECTIVE_DATE}</span>
        </div>
      </section>

      {/* Body */}
      <section className={styles.section}>
        <div className={styles.layout}>
          <aside className={styles.aside}>
            <nav className={styles.toc} aria-label="On this page">
              <p className={styles.tocTitle}>On this page</p>
              <ol className={styles.tocList}>
                {SECTIONS.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className={styles.tocLink}>
                      <span className={styles.tocNum}>{i + 1}</span>
                      <span>{s.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <article className={styles.article}>
            <div className={styles.intro}>
              {INTRO.map((t) => (
                <p key={t} className={styles.introP}>
                  {t}
                </p>
              ))}
            </div>

            {SECTIONS.map((s, i) => (
              <section key={s.id} id={s.id} className={styles.block}>
                <h2 className={styles.h2}>
                  <span className={styles.num} aria-hidden>
                    {i + 1}
                  </span>
                  <span>{s.title}</span>
                </h2>
                {s.blocks.map(renderBlock)}
              </section>
            ))}
          </article>
        </div>
      </section>

      {/* CTA */}
      <section className={styles.ctaBand}>
        <div className={styles.ctaInner}>
          <div>
            <h2 className={styles.ctaTitle}>Ready to request deletion?</h2>
            <p className={styles.ctaText}>
              Email <a href={MAILTO}>{EMAIL}</a> with the subject &ldquo;{SUBJECT}&rdquo;.
            </p>
          </div>
          <a href={MAILTO} className="btn-primary">
            Send request <span aria-hidden>→</span>
          </a>
        </div>
      </section>
    </main>
  );
}