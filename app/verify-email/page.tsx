import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import styles from "./VerifyEmail.module.css";

export const metadata: Metadata = {
  title: "Email verification | MouldX",
  robots: { index: false, follow: false },
};

const results = {
  verified: {
    title: "Email verified",
    description: "Thank you for confirming your email address. You can now continue to MouldX.",
    action: "Continue to MouldX",
  },
  invalid: {
    title: "Verification link unavailable",
    description: "This link may have expired or already been used. If you’ve already verified your email, you can continue to MouldX.",
    action: "Back to MouldX",
  },
  error: {
    title: "Email verification interrupted",
    description: "Please open the original verification link from your email and try again.",
    action: "Back to MouldX",
  },
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  const result = status === "verified" ? results.verified : status === "error" ? results.error : results.invalid;
  const verified = status === "verified";
  const Icon = verified ? CircleCheck : CircleAlert;

  return (
    <section className={styles.page} aria-labelledby="verification-title">
      <div className={styles.card}>
        <div className={`${styles.icon} ${verified ? styles.iconSuccess : styles.iconNotice}`} aria-hidden="true">
          <Icon size={32} strokeWidth={1.8} />
        </div>
        <h1 id="verification-title" className={styles.title}>{result.title}</h1>
        <p className={styles.description}>{result.description}</p>
        <Link href="/" className={`btn-primary ${styles.action}`}>{result.action}</Link>
      </div>
    </section>
  );
}
