import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./TermsAndConditions.module.css";

type InlinePart = string | { text: string; href: string };

type Block =
  | { type: "p"; text: string | InlinePart[] }
  | { type: "ul"; items: string[] }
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
const CONTACT_PATH = "/contact-us"; // change if your contact route is different
const PRIVACY_PATH = "/privacy-policy"; // change if your privacy route is different
const DELETION_PATH = "/user-data-deletion"; // change to your real deletion page route

const INTRO: string[] = [
  "Welcome to MouldX. These Terms and Conditions govern your access to and use of the MouldX website, platform and associated services.",
  "By accessing, registering on or using our platform, you agree to these Terms and Conditions. If you do not agree, please discontinue use of the platform.",
];

/*
  Block types:
    { type: "p", text }        -> text can be a string OR an array of strings / { text, href }
    { type: "ul", items }
    { type: "note", text }     -> highlighted callout
    { type: "contact", name, lines: [{ label, value }] }
  URLs and email addresses inside text are linked automatically.
*/
const SECTIONS: Section[] = [
  {
    id: "about-mouldx",
    title: "About MouldX",
    blocks: [
      {
        type: "p",
        text: "MouldX is a digital platform designed to facilitate business opportunities, product discovery, listings, enquiries and interactions within the mould and related industrial sectors.",
      },
      {
        type: "p",
        text: "The platform enables users to discover relevant products, businesses and opportunities and communicate with other participants.",
      },
    ],
  },
  {
    id: "eligibility",
    title: "Eligibility",
    blocks: [
      { type: "p", text: "To use MouldX, you must:" },
      {
        type: "ul",
        items: [
          "Be at least 18 years of age.",
          "Have the legal capacity to enter into a binding agreement.",
          "Provide accurate and complete registration information.",
          "Have appropriate authorization if acting on behalf of a company or business.",
        ],
      },
    ],
  },
  {
    id: "user-accounts",
    title: "User Accounts",
    blocks: [
      {
        type: "p",
        text: "Certain features of the platform may require account registration.",
      },
      { type: "p", text: "You agree to:" },
      {
        type: "ul",
        items: [
          "Provide accurate and up-to-date information.",
          "Maintain the confidentiality of your account credentials.",
          "Keep your registered contact information updated.",
          "Notify MouldX of any suspected unauthorized access or security breach.",
          "Use your account only for lawful and authorized purposes.",
        ],
      },
      {
        type: "p",
        text: "You are responsible for activities carried out through your account, subject to applicable law.",
      },
    ],
  },
  {
    id: "mobile-number-verification-and-whatsapp-otp",
    title: "Mobile Number Verification and WhatsApp OTP",
    blocks: [
      {
        type: "p",
        text: "MouldX may use One-Time Passwords (OTPs) to verify mobile numbers, authenticate users and protect account security.",
      },
      {
        type: "p",
        text: "OTPs may be delivered through WhatsApp or other supported communication channels.",
      },
      {
        type: "p",
        text: "By requesting an OTP through WhatsApp, you authorize MouldX to send the requested authentication message to the mobile number provided.",
      },
      { type: "p", text: "You agree not to:" },
      {
        type: "ul",
        items: [
          "Share OTPs with unauthorized individuals.",
          "Attempt to bypass authentication mechanisms.",
          "Use another person's mobile number without authorization.",
          "Misuse OTP or verification services.",
        ],
      },
      {
        type: "p",
        text: "Authentication messages are intended for account verification and security purposes and do not constitute consent to promotional communications.",
      },
    ],
  },
  {
    id: "acceptable-use",
    title: "Acceptable Use",
    blocks: [
      {
        type: "p",
        text: "You agree to use MouldX only for lawful business and personal purposes.",
      },
      { type: "p", text: "You must not:" },
      {
        type: "ul",
        items: [
          "Provide false, misleading or fraudulent information.",
          "Publish unlawful, offensive or unauthorized content.",
          "Impersonate another individual or business.",
          "Engage in spam, fraud or unauthorized advertising.",
          "Infringe intellectual property or privacy rights.",
          "Upload malicious software or harmful code.",
          "Attempt to gain unauthorized access to our systems.",
          "Disrupt the operation, security or availability of the platform.",
          "Collect or misuse personal information belonging to other users.",
        ],
      },
    ],
  },
  {
    id: "product-listings-and-business-information",
    title: "Product Listings and Business Information",
    blocks: [
      {
        type: "p",
        text: "Users who submit product listings, business profiles or other content are responsible for ensuring that such information is accurate, lawful and appropriately authorized.",
      },
      {
        type: "p",
        text: "Users are responsible for the accuracy of information relating to product specifications, condition, availability, pricing, ownership and other commercial details.",
      },
      {
        type: "p",
        text: "MouldX may review, restrict or remove content that violates these Terms and Conditions or applicable law.",
      },
    ],
  },
  {
    id: "business-transactions-and-third-party-interactions",
    title: "Business Transactions and Third-Party Interactions",
    blocks: [
      {
        type: "p",
        text: "Unless expressly stated otherwise, MouldX acts as a platform facilitating discovery and communication between users.",
      },
      {
        type: "p",
        text: "Users are responsible for independently verifying the identity, credibility, product quality, commercial terms and suitability of any third party before entering into a transaction.",
      },
      {
        type: "p",
        text: "Where transactions are conducted directly between users, the parties are responsible for agreeing upon payment terms, delivery arrangements, warranties, inspections and other contractual obligations.",
      },
      {
        type: "p",
        text: "Nothing in this section excludes responsibilities imposed on MouldX by applicable law.",
      },
    ],
  },
  {
    id: "intellectual-property",
    title: "Intellectual Property",
    blocks: [
      {
        type: "p",
        text: "The MouldX name, logo, website design, software, graphics and original platform content are owned by or licensed to MouldX and are protected by applicable intellectual property laws.",
      },
      {
        type: "p",
        text: "You may not reproduce, distribute, modify or commercially exploit such materials without prior authorization.",
      },
      {
        type: "p",
        text: "Users retain ownership of content they lawfully submit to the platform. By submitting content, users grant MouldX a non-exclusive license to display, store and process that content to the extent necessary to operate and provide the platform.",
      },
    ],
  },
  {
    id: "privacy-and-data-protection",
    title: "Privacy and Data Protection",
    blocks: [
      {
        type: "p",
        text: [
          "Your use of MouldX is also governed by our ",
          { text: "Privacy Policy", href: PRIVACY_PATH },
          ".",
        ],
      },
      {
        type: "p",
        text: "The Privacy Policy explains how personal information is collected, used, stored and protected, including information processed for WhatsApp OTP authentication.",
      },
      {
        type: "p",
        text: "Users may request access, correction or deletion of personal information in accordance with applicable law.",
      },
    ],
  },
  {
    id: "service-availability",
    title: "Service Availability",
    blocks: [
      {
        type: "p",
        text: "We aim to provide a reliable and secure platform. However, services may occasionally be unavailable due to maintenance, technical issues, third-party service interruptions or circumstances beyond our reasonable control.",
      },
      {
        type: "p",
        text: "MouldX may update, modify or discontinue features where necessary, subject to applicable legal and contractual obligations.",
      },
    ],
  },
  {
    id: "account-suspension-and-termination",
    title: "Account Suspension and Termination",
    blocks: [
      {
        type: "p",
        text: "MouldX may restrict, suspend or terminate access to the platform where reasonably necessary in cases involving:",
      },
      {
        type: "ul",
        items: [
          "Violation of these Terms and Conditions.",
          "Fraudulent or unlawful activity.",
          "Security threats or unauthorized access.",
          "Misuse of platform features.",
          "Legal or regulatory requirements.",
        ],
      },
      {
        type: "p",
        text: "Where appropriate, users may contact MouldX to request a review of an account restriction.",
      },
      {
        type: "p",
        text: [
          "Users may also request account deletion by following the instructions provided on our ",
          { text: "User Data Deletion page", href: DELETION_PATH },
          ".",
        ],
      },
    ],
  },
  {
    id: "disclaimer",
    title: "Disclaimer",
    blocks: [
      {
        type: "p",
        text: 'The platform and its content are provided on an "as available" basis, subject to applicable law.',
      },
      {
        type: "p",
        text: "While MouldX makes reasonable efforts to maintain accurate and reliable information, we do not guarantee the accuracy, completeness or suitability of information supplied by third parties.",
      },
      {
        type: "p",
        text: "Users should exercise independent judgment and appropriate due diligence before making commercial decisions.",
      },
    ],
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    blocks: [
      {
        type: "p",
        text: "To the extent permitted by applicable law, MouldX shall not be liable for indirect, incidental or consequential losses arising from the use of the platform, third-party interactions or service interruptions.",
      },
      {
        type: "p",
        text: "Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited, including applicable statutory and consumer protection rights.",
      },
    ],
  },
  {
    id: "governing-law-and-dispute-resolution",
    title: "Governing Law and Dispute Resolution",
    blocks: [
      {
        type: "p",
        text: "These Terms and Conditions shall be governed by the applicable laws of India.",
      },
      {
        type: "p",
        text: "In the event of a dispute, users are encouraged to first contact MouldX to seek an amicable resolution.",
      },
      {
        type: "p",
        text: "Unresolved disputes shall be subject to the jurisdiction of the competent courts in India, in accordance with applicable law.",
      },
    ],
  },
  {
    id: "changes-to-these-terms",
    title: "Changes to These Terms",
    blocks: [
      {
        type: "p",
        text: "MouldX may revise these Terms and Conditions from time to time to reflect changes in services, business practices or legal requirements.",
      },
      {
        type: "p",
        text: "Updated terms will be published on our website with a revised effective date. Additional notice or acceptance will be obtained where required by law.",
      },
    ],
  },
  {
    id: "contact-information",
    title: "Contact Information",
    blocks: [
      {
        type: "p",
        text: "For questions, complaints or support regarding these Terms and Conditions, please contact:",
      },
      {
        type: "contact",
        name: "MouldX",
        lines: [
          { label: "Email", value: "info@mouldx.in" },
          { label: "Website", value: "https://www.mouldx.in" },
          { label: "Location", value: "India" },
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

export default function TermsAndConditions() {
  return (
    <main className={styles.page}>
      {/* Hero */}
      <section className={styles.hero}>
        <Image src={IMG.hero} alt="" fill priority className={styles.cover} aria-hidden />
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>Legal</p>
          <h1 className={styles.heroTitle}>Terms and Conditions</h1>
          <p className={styles.heroText}>
            The terms that govern your access to and use of the MouldX platform.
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
            <h2 className={styles.ctaTitle}>Questions about these terms?</h2>
            <p className={styles.ctaText}>
              Write to us at <a href={`mailto:${EMAIL}`}>{EMAIL}</a> and we will get back to you.
            </p>
          </div>
          <Link href={CONTACT_PATH} className="btn-primary">
            Contact us <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </main>
  );
}