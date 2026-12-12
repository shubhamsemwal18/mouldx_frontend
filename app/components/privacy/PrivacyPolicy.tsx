import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./PrivacyPolicy.module.css";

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
const DELETION_PATH = "/user-data-deletion"; // change to your real deletion page route

const INTRO =
  'MouldX ("MouldX", "we", "our", or "us") respects your privacy and is committed to protecting your personal information. This Privacy Policy explains how we collect, use, store, disclose and protect information when you access our website, platform and associated services.';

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
    id: "information-we-collect",
    title: "Information We Collect",
    blocks: [
      {
        type: "p",
        text: "Depending on how you interact with our platform, we may collect the following information:",
      },
      {
        type: "ul",
        items: [
          "Full name",
          "Email address",
          "Mobile number",
          "Company or business name",
          "Business contact information",
          "Account and profile information",
          "Product listings and business enquiries",
          "Communications with MouldX",
          "IP address, browser type and device information",
          "Website usage and authentication records",
        ],
      },
      {
        type: "p",
        text: "We collect information when you register, access your account, submit an enquiry, use our services or communicate with us.",
      },
    ],
  },
  {
    id: "how-we-use-your-information",
    title: "How We Use Your Information",
    blocks: [
      {
        type: "p",
        text: "We may use your personal information for the following purposes:",
      },
      {
        type: "ul",
        items: [
          "Creating and managing user accounts.",
          "Verifying user identities and mobile numbers.",
          "Providing and improving our platform and services.",
          "Facilitating business enquiries and interactions.",
          "Sending account-related notifications and authentication messages.",
          "Providing customer support.",
          "Preventing fraud, unauthorized access and misuse.",
          "Complying with applicable legal and regulatory obligations.",
        ],
      },
    ],
  },
  {
    id: "whatsapp-communication-and-otp-verification",
    title: "WhatsApp Communication and OTP Verification",
    blocks: [
      {
        type: "p",
        text: "MouldX may use the WhatsApp Business Platform, operated by Meta, to deliver One-Time Passwords (OTPs) and account-related communications.",
      },
      {
        type: "p",
        text: "When you request verification through WhatsApp, your mobile number and information necessary to deliver the authentication message may be processed by Meta and its associated service providers.",
      },
      {
        type: "p",
        text: "WhatsApp authentication messages may be used for:",
      },
      {
        type: "ul",
        items: [
          "Account registration.",
          "Mobile number verification.",
          "Secure account login.",
          "Account recovery.",
          "Other security-related verification processes.",
        ],
      },
      {
        type: "note",
        text: "OTPs are confidential and should not be shared with anyone, including individuals claiming to represent MouldX.",
      },
      {
        type: "p",
        text: "Marketing or promotional communications, if offered, will be handled separately in accordance with applicable consent requirements. Requesting an OTP does not automatically constitute consent to receive promotional messages.",
      },
      {
        type: "p",
        text: "For information about WhatsApp's privacy practices, please visit https://www.whatsapp.com/legal/privacy-policy.",
      },
    ],
  },
  {
    id: "cookies-and-similar-technologies",
    title: "Cookies and Similar Technologies",
    blocks: [
      {
        type: "p",
        text: "Our website may use cookies and similar technologies to:",
      },
      {
        type: "ul",
        items: [
          "Maintain user sessions.",
          "Remember user preferences.",
          "Support website security.",
          "Understand website performance and usage.",
          "Improve the overall user experience.",
        ],
      },
      {
        type: "p",
        text: "You may manage cookie preferences through your browser settings. Disabling certain cookies may affect website functionality.",
      },
    ],
  },
  {
    id: "sharing-of-information",
    title: "Sharing of Information",
    blocks: [
      { type: "note", text: "We do not sell your personal information." },
      {
        type: "p",
        text: "We may share information where necessary with:",
      },
      {
        type: "ul",
        items: [
          "Hosting and cloud infrastructure providers.",
          "Authentication and communication service providers, including Meta and WhatsApp.",
          "Technical and customer support service providers.",
          "Other platform users, where you choose to share business information or submit enquiries.",
          "Government authorities or regulatory bodies where disclosure is legally required.",
        ],
      },
      {
        type: "p",
        text: "Information may be processed outside India by service providers, subject to applicable legal requirements and appropriate safeguards.",
      },
    ],
  },
  {
    id: "data-security",
    title: "Data Security",
    blocks: [
      {
        type: "p",
        text: "We take reasonable technical and organizational measures to protect personal information against unauthorized access, misuse, disclosure, alteration or loss.",
      },
      {
        type: "p",
        text: "However, no internet-based system or electronic storage method can guarantee absolute security. Users are responsible for maintaining the confidentiality of their account credentials.",
      },
    ],
  },
  {
    id: "data-retention",
    title: "Data Retention",
    blocks: [
      {
        type: "p",
        text: "We retain personal information only for as long as reasonably necessary to provide our services, fulfil the purposes described in this Privacy Policy, resolve disputes, maintain security and comply with applicable legal obligations.",
      },
      {
        type: "p",
        text: "Information that is no longer required will be deleted or anonymized in accordance with our applicable retention practices.",
      },
    ],
  },
  {
    id: "your-privacy-rights",
    title: "Your Privacy Rights",
    blocks: [
      {
        type: "p",
        text: "Subject to applicable law, you may have the right to:",
      },
      {
        type: "ul",
        items: [
          "Access information about your personal data and its processing.",
          "Request correction or updating of inaccurate information.",
          "Request deletion of your personal information.",
          "Withdraw consent where processing is based on consent.",
          "Raise a grievance regarding the processing of your personal information.",
          "Exercise other rights available under applicable data protection laws.",
        ],
      },
      {
        type: "p",
        text: "Withdrawal of consent may affect our ability to provide certain services.",
      },
      {
        type: "p",
        text: "To exercise your rights, contact info@mouldx.in.",
      },
    ],
  },
  {
    id: "account-and-data-deletion",
    title: "Account and Data Deletion",
    blocks: [
      {
        type: "p",
        text: "Users may request the deletion of their accounts and associated personal information by contacting us at info@mouldx.in.",
      },
      {
        type: "p",
        text: [
          "Detailed instructions are available on our ",
          { text: "User Data Deletion page", href: DELETION_PATH },
          ".",
        ],
      },
      {
        type: "p",
        text: "Certain information may be retained where necessary to comply with legal obligations, resolve disputes or prevent fraud and misuse.",
      },
    ],
  },
  {
    id: "third-party-links-and-services",
    title: "Third-Party Links and Services",
    blocks: [
      {
        type: "p",
        text: "Our platform may contain links to third-party websites and services. MouldX is not responsible for the privacy practices or content of independent third-party platforms.",
      },
      {
        type: "p",
        text: "We encourage users to review the privacy policies of any third-party services they access.",
      },
    ],
  },
  {
    id: "childrens-privacy",
    title: "Children's Privacy",
    blocks: [
      {
        type: "p",
        text: "MouldX is intended for business users and individuals aged 18 years or older. We do not knowingly collect personal information from children.",
      },
      {
        type: "p",
        text: "If we become aware that personal information has been collected from a child without appropriate authorization, we will take reasonable steps to address the matter in accordance with applicable law.",
      },
    ],
  },
  {
    id: "changes-to-this-privacy-policy",
    title: "Changes to This Privacy Policy",
    blocks: [
      {
        type: "p",
        text: "We may update this Privacy Policy from time to time to reflect changes in our services, business practices or legal requirements.",
      },
      {
        type: "p",
        text: "The updated version will be published on our website with the revised effective date. Where required, we will provide additional notice or obtain consent.",
      },
    ],
  },
  {
    id: "contact-and-grievance-redressal",
    title: "Contact and Grievance Redressal",
    blocks: [
      {
        type: "p",
        text: "For questions, concerns, grievances or requests regarding this Privacy Policy or the processing of your personal information, please contact:",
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
      {
        type: "p",
        text: "We will review and respond to privacy-related requests in accordance with applicable legal requirements.",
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

export default function PrivacyPolicy() {
  return (
    <main className={styles.page}>
      {/* Hero */}
      <section className={styles.hero}>
        <Image src={IMG.hero} alt="" fill priority className={styles.cover} aria-hidden />
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>Legal</p>
          <h1 className={styles.heroTitle}>Privacy Policy</h1>
          <p className={styles.heroText}>
            How MouldX collects, uses, stores and protects your personal information.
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
            <p className={styles.intro}>{INTRO}</p>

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
            <h2 className={styles.ctaTitle}>Questions about your privacy?</h2>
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