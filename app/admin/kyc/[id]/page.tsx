"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminApi } from "@/app/lib/admin-api";
import { getApiErrorMessage } from "@/app/lib/api";
import { useAuth } from "@/app/lib/auth-context";
import { getPrivateFilePreviewUrl } from "@/app/lib/upload-api";
import type { MediaRef, OwnerProfileVerification, User } from "@/app/lib/types";
import styles from "./KycReviewDetail.module.css";

type DocumentItem = { label: string; file?: MediaRef };

type PreviewState = {
  label: string;
  url: string;
  mimeType: string;
  loading: boolean;
  error: string;
};

function getUser(verification: OwnerProfileVerification) {
  return typeof verification.user === "string" ? null : verification.user;
}

function getDocuments(verification: OwnerProfileVerification) {
  const documents: DocumentItem[] = [
    { label: "PAN Card", file: verification.personalDetails?.panCard },
    { label: "GST Certificate", file: verification.firmDetails?.gstCertificate },
    { label: "MSME Certificate", file: verification.firmDetails?.msmeCertificate },
    { label: "Electricity Bill", file: verification.firmDetails?.electricityBill },
  ];

  return documents.filter((doc) => doc.file?.key);
}

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getFileKind(mimeType?: string, key?: string) {
  const type = (mimeType || "").toLowerCase();
  const name = (key || "").toLowerCase();

  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(name)) {
    return "image";
  }
  if (type === "application/pdf" || name.endsWith(".pdf")) {
    return "pdf";
  }
  return "other";
}

export default function KycReviewDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { user: authUser, loading: authLoading } = useAuth();
  const [kyc, setKyc] = useState<OwnerProfileVerification | null>(null);
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const isAdmin = Boolean(authUser?.approvedRoles.includes("admin"));

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) return;

    let cancelled = false;

    adminApi
      .getProfileVerification(id)
      .then((data) => {
        if (!cancelled) {
          setKyc(data);
          setRemarks(data.rejectionReason || "");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "Could not load KYC request"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, id, isAdmin]);

  const closePreview = useCallback(() => setPreview(null), []);

  // Close on Escape and lock background scroll while the preview is open
  useEffect(() => {
    if (!preview) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePreview();
    };
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [preview, closePreview]);

  const documents = useMemo(() => (kyc ? getDocuments(kyc) : []), [kyc]);
  const ownerUser = kyc ? (getUser(kyc) as User | null) : null;
  const isFinal = kyc?.status === "approved" || kyc?.status === "rejected";

  // Mobile browsers block window.open() when it runs after an await,
  // so the document is shown in an in-page modal instead of a new tab.
  const openDocument = async (doc: DocumentItem) => {
    const file = doc.file;
    if (!file?.key) return;

    setPreview({
      label: doc.label,
      url: "",
      mimeType: file.mimeType || "",
      loading: true,
      error: "",
    });

    try {
      const url = await getPrivateFilePreviewUrl(file.key);
      setPreview((prev) =>
        prev && prev.label === doc.label ? { ...prev, url, loading: false } : prev
      );
    } catch (err) {
      setPreview((prev) =>
        prev && prev.label === doc.label
          ? {
              ...prev,
              loading: false,
              error: getApiErrorMessage(err, "Could not open document"),
            }
          : prev
      );
    }
  };

  const handleApprove = async () => {
    if (!kyc || submitting || isFinal) return;

    try {
      setSubmitting(true);
      await adminApi.reviewProfileVerification(kyc._id, { status: "approved" });
      router.push("/admin/kyc");
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not approve KYC"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!kyc || submitting || isFinal) return;
    if (!remarks.trim()) {
      setError("Please add remarks explaining the rejection.");
      return;
    }

    try {
      setSubmitting(true);
      await adminApi.reviewProfileVerification(kyc._id, {
        status: "rejected",
        reason: remarks.trim(),
      });
      router.push("/admin/kyc");
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not reject KYC"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!authLoading && !isAdmin) {
    return (
      <div className={styles.notFound}>
        <p className={styles.notFoundText}>Admin login is required to view this KYC request.</p>
        <Link href="/login" className={styles.notFoundLink}>
          Login
        </Link>
      </div>
    );
  }

  if (loading) {
    return <p className={styles.notFoundText}>Loading KYC request...</p>;
  }

  if (!kyc) {
    return (
      <div className={styles.notFound}>
        <p className={styles.notFoundText}>{error || "KYC request not found."}</p>
        <Link href="/admin/kyc" className={styles.notFoundLink}>
          ← Back to KYC Approvals
        </Link>
      </div>
    );
  }

  const previewKind = preview
    ? getFileKind(preview.mimeType, preview.url.split("?")[0])
    : "other";

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div className="min-w-0">
          <h1 className={styles.title}>
            {ownerUser?.fullName || "User"} · {kyc.firmDetails?.name || "Firm"}
          </h1>
        </div>
        <div className={styles.headerPills}>
          <span className={styles.statusPill}>
            {kyc.status === "in_review" ? "PENDING REVIEW" : kyc.status.toUpperCase()}
          </span>
        </div>
      </div>

      {error && <p className={styles.notFoundText}>{error}</p>}

      <div className={styles.layout}>
        <div className={`${styles.card} ${styles.docsArea}`}>
          <h2 className={styles.cardTitle}>Submitted Documents</h2>
          <div className={styles.docsGrid}>
            {documents.map((doc) => (
              <button
                key={doc.label}
                type="button"
                className={styles.docThumb}
                onClick={() => openDocument(doc)}
              >
                <span className={styles.docIcon} aria-hidden>
                  📄
                </span>
                <span className={styles.docLabel}>{doc.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.decisionArea}>
          <div className={styles.decisionCard}>
            <h2 className={styles.cardTitle}>Decision</h2>

            <label className={styles.fieldLabel}>Remarks sent to user</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add remarks if rejecting..."
              rows={4}
              className={styles.textarea}
              disabled={isFinal}
            />

            <button
              type="button"
              onClick={handleApprove}
              disabled={submitting || isFinal}
              className={`${styles.approveBtn} btn-primary`}
            >
              ✓ Approve KYC
            </button>
            <button
              type="button"
              onClick={handleReject}
              disabled={submitting || isFinal}
              className={styles.rejectBtn}
            >
              ✕ Reject with Remarks
            </button>
          </div>
        </div>

        <div className={styles.detailsArea}>
          <div className={styles.detailsGrid}>
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Personal Details</h2>
              <Row label="Name" value={ownerUser?.fullName || "-"} />
              <Row label="Phone No." value={ownerUser?.phone || "-"} />
              <Row label="Email ID – POC" value={ownerUser?.email || "-"} isLast />
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Firm Details</h2>
              <Row label="Email ID" value={kyc.firmDetails?.email || "-"} />
              <Row label="PAN" value={kyc.personalDetails?.panNumber || "-"} />
              <Row label="Firm Name" value={kyc.firmDetails?.name || "-"} />
              <Row
                label="Address"
                value={
                  [kyc.firmDetails?.address, kyc.firmDetails?.state, kyc.firmDetails?.country]
                    .filter(Boolean)
                    .join(", ") || "-"
                }
              />
              <Row label="GST No." value={kyc.firmDetails?.gstNumber || "-"} isLast />
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Payout Details</h2>
              <Row label="Bank A/C No." value={kyc.payoutDetails?.bankAccountNumber || "Hidden"} />
              <Row label="IFSC Code" value={kyc.payoutDetails?.ifscCode || "-"} />
              <Row label="Account Holder" value={kyc.payoutDetails?.accountHolderName || "-"} />
              <Row label="Bank Name" value={kyc.payoutDetails?.bankName || "-"} />
              <Row label="UPI ID" value={kyc.payoutDetails?.upiId || "-"} isLast />
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Submission</h2>
              <Row label="Submitted At" value={formatDate(kyc.submittedAt)} />
              <Row label="Reviewed At" value={formatDate(kyc.reviewedAt)} />
              <Row label="Rejection Reason" value={kyc.rejectionReason || "-"} isLast />
            </div>
          </div>
        </div>
      </div>

      {preview && (
        <div
          className={styles.modalOverlay}
          onClick={closePreview}
          role="dialog"
          aria-modal="true"
          aria-label={preview.label}
        >
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{preview.label}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={closePreview}
                aria-label="Close preview"
              >
                ✕
              </button>
            </div>

            <div className={styles.modalBody}>
              {preview.loading && <p className={styles.notFoundText}>Loading document...</p>}

              {!preview.loading && preview.error && (
                <p className={styles.notFoundText}>{preview.error}</p>
              )}

              {!preview.loading && !preview.error && preview.url && previewKind === "image" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={preview.label} className={styles.modalImage} />
              )}

              {!preview.loading && !preview.error && preview.url && previewKind === "pdf" && (
                <iframe src={preview.url} title={preview.label} className={styles.modalFrame} />
              )}

              {!preview.loading && !preview.error && preview.url && previewKind === "other" && (
                <p className={styles.notFoundText}>
                  Preview is not available for this file type.
                </p>
              )}
            </div>

            {!preview.loading && !preview.error && preview.url && (
              <div className={styles.modalFooter}>
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.modalLink}
                >
                  Open in new tab ↗
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, isLast = false }: { label: string; value: string; isLast?: boolean }) {
  return (
    <div className={`${styles.detailRow} ${isLast ? styles.detailRowLast : ""}`}>
      <span className={styles.detailLabel}>{label}</span>
      <span className={styles.detailValue}>{value}</span>
    </div>
  );
}