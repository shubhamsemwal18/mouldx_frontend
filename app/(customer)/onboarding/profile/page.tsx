"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isAxiosError } from "axios";
import Select from "react-select";
import styles from "./ProfileCreation.module.css";
import { useAuth } from "@/app/lib/auth-context";
import { getApiErrorMessage, type ApiResponse } from "@/app/lib/api";
import { INDIA_STATES } from "@/app/lib/india-states";
import { getUploadFileDetails, uploadPrivateFile } from "@/app/lib/upload-api";
import { userApi } from "@/app/lib/user-api";
import type { MediaRef } from "@/app/lib/types";

const REGEX = {
  name: /^[a-zA-Z\s.'-]{2,60}$/,
  phone: /^[6-9]\d{9}$/,
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  gst: /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}Z[A-Z\d]{1}$/,
  bankAccount: /^\d{9,18}$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  upi: /^[\w.-]{2,256}@[a-zA-Z]{2,64}$/,
};

interface FormState {
  name: string;
  phone: string;
  emailPoc: string;
  pan: string;
  firmEmail: string;
  firmName: string;
  address: string;
  state: string;
  gstNo: string;
  gstCertificate: File | null;
  msmeCertificate: File | null;
  electricityBill: File | null;
  bankAccount: string;
  ifsc: string;
  accountHolder: string;
  bankName: string;
  upiId: string;
}

type DocumentKey = "gstCertificate" | "msmeCertificate" | "electricityBill";

type ExistingDocuments = Partial<Record<DocumentKey, MediaRef>>;
type FieldErrors = Partial<Record<keyof FormState, string>>;

const formFieldsByApiPath = new Map<string, keyof FormState>([
  ["userDetails.fullName", "name"],
  ["userDetails.email", "emailPoc"],
  ["personalDetails.panNumber", "pan"],
  ["firmDetails.name", "firmName"],
  ["firmDetails.email", "firmEmail"],
  ["firmDetails.address", "address"],
  ["firmDetails.state", "state"],
  ["firmDetails.gstNumber", "gstNo"],
  ["firmDetails.gstCertificate", "gstCertificate"],
  ["firmDetails.msmeCertificate", "msmeCertificate"],
  ["firmDetails.electricityBill", "electricityBill"],
  ["payoutDetails.bankAccountNumber", "bankAccount"],
  ["payoutDetails.ifscCode", "ifsc"],
  ["payoutDetails.accountHolderName", "accountHolder"],
  ["payoutDetails.bankName", "bankName"],
  ["payoutDetails.upiId", "upiId"],
]);
const stateOptions = INDIA_STATES.map((state) => ({ label: state, value: state }));

const describeDocument = (document: File | MediaRef) =>
  document instanceof File ? getUploadFileDetails(document) : document;

const INITIAL_STATE: FormState = {
  name: "",
  phone: "",
  emailPoc: "",
  pan: "",
  firmEmail: "",
  firmName: "",
  address: "",
  state: "",
  gstNo: "",
  gstCertificate: null,
  msmeCertificate: null,
  electricityBill: null,
  bankAccount: "",
  ifsc: "",
  accountHolder: "",
  bankName: "",
  upiId: "",
};

export default function ProfileCreationPage() {
  const router = useRouter();
  const {
    user,
    ownerProfileVerification,
    loading: authLoading,
    refreshCurrentUser,
    setOwnerProfileVerificationState,
  } = useAuth();
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [existingDocuments, setExistingDocuments] = useState<ExistingDocuments>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submissionStage, setSubmissionStage] = useState<"validating" | "submitting" | null>(null);
  const [serverError, setServerError] = useState("");
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({});
  const prefilledVerificationId = useRef<string | null>(null);
  const uploadedDocuments = useRef(new WeakMap<File, MediaRef>());
  const stateId = useId();

  const effectiveName = form.name || user?.fullName || "";
  const effectivePhone = user?.phone || form.phone;
  const effectiveEmailPoc = form.emailPoc || user?.email || "";
  const status = ownerProfileVerification?.status || user?.profileVerificationStatus;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent("/onboarding/profile")}`);
      return;
    }
    if (status === "in_review") {
      router.replace("/onboarding/review");
    }
    if (status === "approved") {
      router.replace("/onboarding/approved");
    }
  }, [authLoading, status, router, user]);

  useEffect(() => {
    if (
      !ownerProfileVerification ||
      ownerProfileVerification.status !== "rejected" ||
      prefilledVerificationId.current === ownerProfileVerification._id
    ) {
      return;
    }

    const personal = ownerProfileVerification.personalDetails;
    const firm = ownerProfileVerification.firmDetails;
    const payout = ownerProfileVerification.payoutDetails;

    setForm({
      name: user?.fullName || "",
      phone: user?.phone || "",
      emailPoc: user?.email || "",
      pan: personal?.panNumber || "",
      firmEmail: firm?.email || "",
      firmName: firm?.name || "",
      address: firm?.address || "",
      state: firm?.state || "",
      gstNo: firm?.gstNumber || "",
      gstCertificate: null,
      msmeCertificate: null,
      electricityBill: null,
      bankAccount: payout?.bankAccountNumber || "",
      ifsc: payout?.ifscCode || "",
      accountHolder: payout?.accountHolderName || "",
      bankName: payout?.bankName || "",
      upiId: payout?.upiId || "",
    });
    setExistingDocuments({
      gstCertificate: firm?.gstCertificate,
      msmeCertificate: firm?.msmeCertificate,
      electricityBill: firm?.electricityBill,
    });
    prefilledVerificationId.current = ownerProfileVerification._id;
  }, [ownerProfileVerification, user]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerFieldErrors((prev) => ({
      ...prev,
      [key]: undefined,
      bankAccount: key === "ifsc" || key === "bankAccount" ? undefined : prev.bankAccount,
    }));
    setServerError("");
  };

  const markTouched = (key: string) =>
    setTouched((prev) => ({ ...prev, [key]: true }));

  const selectedState = stateOptions.find((option) => option.value === form.state) ?? null;
  const errors: FieldErrors = {
    name:
      effectiveName.trim() === ""
        ? "Name is required"
        : !REGEX.name.test(effectiveName.trim())
          ? "Enter a valid name"
          : "",
    emailPoc:
      effectiveEmailPoc.trim() !== "" && !REGEX.email.test(effectiveEmailPoc.trim())
        ? "Enter a valid email"
        : "",
    pan:
      form.pan.trim() === ""
        ? "PAN is required"
        : !REGEX.pan.test(form.pan.trim().toUpperCase())
          ? "Format: ABCDE1234F"
          : "",
    firmEmail:
      form.firmEmail.trim() === ""
        ? "Email is required"
        : !REGEX.email.test(form.firmEmail.trim())
          ? "Enter a valid email"
          : "",
    firmName: form.firmName.trim() === "" ? "Firm name is required" : "",
    address: form.address.trim().length < 8 ? "Enter at least 8 characters for the address" : "",
    state: selectedState ? "" : "Select a state or union territory",
    gstNo:
      form.gstNo.trim() === ""
        ? "GST number is required"
        : !REGEX.gst.test(form.gstNo.trim().toUpperCase())
          ? "Format: 22ABCDE1234F1Z5"
          : "",
    gstCertificate: !form.gstCertificate && !existingDocuments.gstCertificate ? "GST certificate is required" : "",
    msmeCertificate: !form.msmeCertificate && !existingDocuments.msmeCertificate ? "MSME certificate is required" : "",
    electricityBill: !form.electricityBill && !existingDocuments.electricityBill
      ? "Last month's electricity bill is required"
      : "",
    bankAccount:
      form.bankAccount.trim() === ""
        ? "Bank A/C No. is required"
        : !REGEX.bankAccount.test(form.bankAccount.trim())
          ? "Enter a valid account number"
          : "",
    ifsc:
      form.ifsc.trim() === ""
        ? "IFSC code is required"
        : !REGEX.ifsc.test(form.ifsc.trim().toUpperCase())
          ? "Format: SBIN0001234"
          : "",
    accountHolder:
      form.accountHolder.trim() === "" ? "Account holder name is required" : "",
    bankName: form.bankName.trim() === "" ? "Bank name is required" : "",
    upiId:
      form.upiId.trim() !== "" && !REGEX.upi.test(form.upiId.trim())
        ? "Enter a valid UPI ID"
        : "",
  };

  const fieldError = (key: keyof FormState) => serverFieldErrors[key] || (touched[key] ? errors[key] : "");
  const stateError = fieldError("state");

  const handleFile = (key: DocumentKey, file: File | null) => {
    update(key, file);
    if (file) {
      setExistingDocuments((prev) => ({ ...prev, [key]: undefined }));
    }
    markTouched(key);
  };

  const getDocument = (key: DocumentKey) => {
    const file = form[key];
    const document = file ? uploadedDocuments.current.get(file) ?? file : existingDocuments[key];
    if (document) return document;
    throw new Error("Required document is missing");
  };

  const resolveDocument = async (document: File | MediaRef) => {
    if (!(document instanceof File)) return document;
    const uploaded = await uploadPrivateFile(document, "kyc");
    uploadedDocuments.current.set(document, uploaded);
    return uploaded;
  };

  const handleSubmit = async () => {
    if (submissionStage) return;
    setTouched(Object.fromEntries(Object.keys(errors).map((field) => [field, true])));
    setServerError("");
    setServerFieldErrors({});
    if (Object.values(errors).some(Boolean)) return;

    try {
      setSubmissionStage("validating");
      const gstDocument = getDocument("gstCertificate");
      const msmeDocument = getDocument("msmeCertificate");
      const billDocument = getDocument("electricityBill");
      const details = {
        userDetails: {
          fullName: effectiveName.trim(),
          email: effectiveEmailPoc.trim() || undefined,
        },
        personalDetails: {
          panNumber: form.pan.trim().toUpperCase(),
        },
        firmDetails: {
          name: form.firmName.trim(),
          email: form.firmEmail.trim().toLowerCase(),
          address: form.address.trim(),
          state: form.state,
          country: "India" as const,
          gstNumber: form.gstNo.trim().toUpperCase(),
        },
        payoutDetails: {
          bankAccountNumber: form.bankAccount.trim(),
          ifscCode: form.ifsc.trim().toUpperCase(),
          accountHolderName: form.accountHolder.trim(),
          bankName: form.bankName.trim(),
          upiId: form.upiId.trim() || undefined,
        },
      };

      await userApi.validateProfileVerification({
        ...details,
        firmDetails: {
          ...details.firmDetails,
          gstCertificate: describeDocument(gstDocument),
          msmeCertificate: describeDocument(msmeDocument),
          electricityBill: describeDocument(billDocument),
        },
      });

      setSubmissionStage("submitting");
      const uploads = [resolveDocument(gstDocument), resolveDocument(msmeDocument), resolveDocument(billDocument)];
      const [gstCertificate, msmeCertificate, electricityBill] = await Promise.all(uploads).catch(async (error) => {
        // Let successful uploads reach the cache before enabling another attempt.
        await Promise.allSettled(uploads);
        throw error;
      });

      const result = await userApi.submitProfileVerification({
        ...details,
        firmDetails: { ...details.firmDetails, gstCertificate, msmeCertificate, electricityBill },
      });

      setOwnerProfileVerificationState(
        result.profileVerification || result.ownerProfileVerification,
        result.user
      );
      router.replace("/onboarding/review");
      void refreshCurrentUser().catch(() => undefined);
    } catch (error) {
      if (isAxiosError<ApiResponse<unknown>>(error) && Array.isArray(error.response?.data?.details)) {
        const fieldErrors: FieldErrors = {};
        for (const { path, message } of error.response.data.details) {
          const field = formFieldsByApiPath.get(path.split(".", 2).join("."));
          if (field) fieldErrors[field] ??= message;
        }
        setServerFieldErrors(fieldErrors);
      }
      setServerError(getApiErrorMessage(error, "Could not submit profile for approval"));
    } finally {
      setSubmissionStage(null);
    }
  };

  if (authLoading || !user || status === "in_review" || status === "approved") return null;

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <h1 className="text-[26px] font-extrabold text-gray-900">Profile Creation</h1>
        <p className="mt-1 text-sm text-black">Your personal, firm and verification details.</p>
        {/* ---------- Personal Details ---------- */}
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Personal Details</h2>

          <Field
            label="Name"
            required
            value={effectiveName}
            onChange={(v) => update("name", v)}
            onBlur={() => markTouched("name")}
            error={fieldError("name")}
            placeholder="Rohit Sharma"
          />

          <Field
            label="Phone No."
            value={effectivePhone}
            onChange={() => {}}
            placeholder="+91 98XXXXXX10"
            disabled
          />

          <Field
            label="Email ID – POC"
            value={effectiveEmailPoc}
            onChange={(v) => update("emailPoc", v)}
            onBlur={() => markTouched("emailPoc")}
            error={fieldError("emailPoc")}
            placeholder="poc@company.com"
          />
        </div>

        {/* ---------- Firm Details ---------- */}
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Firm Details</h2>

          <Field
            label="PAN Card"
            required
            value={form.pan}
            onChange={(v) => update("pan", v.toUpperCase().slice(0, 10))}
            onBlur={() => markTouched("pan")}
            error={fieldError("pan")}
            placeholder="ABCDE1234F"
          />

          <Field
            label="Email ID"
            required
            value={form.firmEmail}
            onChange={(v) => update("firmEmail", v)}
            onBlur={() => markTouched("firmEmail")}
            error={fieldError("firmEmail")}
            placeholder="firm@company.com"
          />

          <Field
            label="Firm Name"
            required
            value={form.firmName}
            onChange={(v) => update("firmName", v)}
            onBlur={() => markTouched("firmName")}
            error={fieldError("firmName")}
            placeholder="Sharma Industries"
          />

          <TextAreaField
            label="Address"
            required
            hint="Address will remain same for mould pickup/drop."
            value={form.address}
            onChange={(v) => update("address", v)}
            onBlur={() => markTouched("address")}
            error={fieldError("address")}
            placeholder="Plot no., street, city, PIN code"
          />

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={stateId}>
              State / Union Territory <span className={styles.required}>*</span>
            </label>
            <Select
              inputId={stateId}
              instanceId={stateId}
              options={stateOptions}
              value={selectedState}
              onChange={(option) => update("state", option?.value || "")}
              onBlur={() => markTouched("state")}
              isSearchable
              required
              aria-invalid={Boolean(stateError)}
              aria-errormessage={stateError ? `${stateId}-error` : undefined}
              placeholder="Select or search"
              styles={{
                control: (base, { isFocused }) => ({
                  ...base,
                  minHeight: 44,
                  background: isFocused ? "#ffffff" : "#eef0f3",
                  border: `1.5px solid ${stateError ? "#ef4444" : isFocused ? "#2563eb" : "transparent"}`,
                  borderRadius: 10,
                  boxShadow: "none",
                  fontSize: 13,
                  "&:hover": { borderColor: "#2563eb" },
                }),
                valueContainer: (base) => ({ ...base, paddingLeft: 12 }),
                placeholder: (base) => ({ ...base, color: "#9ca3af" }),
                menu: (base) => ({ ...base, fontSize: 13, zIndex: 5 }),
              }}
            />
            {stateError && <p id={`${stateId}-error`} className={styles.errorText}>{stateError}</p>}
          </div>

          <Field label="Country" value="India" readOnly />

          <Field
            label="GST No."
            required
            value={form.gstNo}
            onChange={(v) => update("gstNo", v.toUpperCase().slice(0, 15))}
            onBlur={() => markTouched("gstNo")}
            error={fieldError("gstNo")}
            placeholder="27ABCDE1234F1Z5"
          />

          <FileField
            label="GST Certificate"
            required
            file={form.gstCertificate}
            existingFile={existingDocuments.gstCertificate}
            onChange={(f) => handleFile("gstCertificate", f)}
            error={fieldError("gstCertificate")}
          />

          <FileField
            label="MSME Certificate"
            required
            file={form.msmeCertificate}
            existingFile={existingDocuments.msmeCertificate}
            onChange={(f) => handleFile("msmeCertificate", f)}
            error={fieldError("msmeCertificate")}
          />

          <FileField
            label="Electricity Bill – last month"
            required
            file={form.electricityBill}
            existingFile={existingDocuments.electricityBill}
            onChange={(f) => handleFile("electricityBill", f)}
            error={fieldError("electricityBill")}
          />
        </div>

        {/* ---------- Payout Details ---------- */}
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Payout Details</h2>

          <Field
            label="Bank A/C No."
            required
            value={form.bankAccount}
            onChange={(v) =>
              update("bankAccount", v.replace(/\D/g, "").slice(0, 18))
            }
            onBlur={() => markTouched("bankAccount")}
            error={fieldError("bankAccount")}
            placeholder="XXXXXXXXXXXX"
          />

          <Field
            label="IFSC Code"
            required
            value={form.ifsc}
            onChange={(v) => update("ifsc", v.toUpperCase().slice(0, 11))}
            onBlur={() => markTouched("ifsc")}
            error={fieldError("ifsc")}
            placeholder="SBIN0001234"
          />

          <Field
            label="Account Holder Name"
            required
            value={form.accountHolder}
            onChange={(v) => update("accountHolder", v)}
            onBlur={() => markTouched("accountHolder")}
            error={fieldError("accountHolder")}
            placeholder="As per bank records"
          />

          <Field
            label="Bank Name"
            required
            value={form.bankName}
            onChange={(v) => update("bankName", v)}
            onBlur={() => markTouched("bankName")}
            error={fieldError("bankName")}
            placeholder="State Bank of India"
          />

          <Field
            label="UPI ID"
            value={form.upiId}
            onChange={(v) => update("upiId", v)}
            onBlur={() => markTouched("upiId")}
            error={fieldError("upiId")}
            placeholder="name@upi (optional)"
          />
        </div>
      </div>

      {/* ---------- Sticky submit ---------- */}
      <div className={styles.ctaBar} data-bottom-bar>
        {serverError && <p className={styles.errorText}>{serverError}</p>}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={Boolean(submissionStage)}
          className={`${styles.ctaBtn} btn-primary`}
        >
          {submissionStage === "validating" && "Validating..."}
          {submissionStage === "submitting" && "Uploading & Submitting..."}
          {!submissionStage && "Submit for Approval"}
        </button>
      </div>
    </div>
  );
}

/* ---------- Reusable field components ---------- */

function Field({
  label,
  required,
  value,
  onChange,
  onBlur,
  error,
  placeholder,
  disabled,
  readOnly,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange?: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label} {required && <span className={styles.required}>*</span>}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        onBlur={onBlur}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={Boolean(error)}
        className={`${styles.input} ${error ? styles.inputError : ""} ${disabled ? styles.inputDisabled : ""}`}
      />
      {error && <p className={styles.errorText}>{error}</p>}
    </div>
  );
}

function TextAreaField({
  label,
  required,
  hint,
  value,
  onChange,
  onBlur,
  error,
  placeholder,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label} {required && <span className={styles.required}>*</span>}
      </label>
      {hint && <p className={styles.fieldHint}>{hint}</p>}
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        rows={3}
        className={`${styles.textarea} ${error ? styles.inputError : ""}`}
      />
      {error && <p className={styles.errorText}>{error}</p>}
    </div>
  );
}

function FileField({
  label,
  required,
  file,
  existingFile,
  onChange,
  error,
}: {
  label: string;
  required?: boolean;
  file: File | null;
  existingFile?: MediaRef;
  onChange: (f: File | null) => void;
  error?: string;
}) {
  const existingFileName = existingFile?.key.split("/").pop();

  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel}>
        {label} {required && <span className={styles.required}>*</span>}
      </label>
      <label
        className={`${styles.uploadBox} ${error ? styles.uploadBoxError : ""}`}
      >
        {file ? (
          <span className={styles.uploadFileName}>📎 {file.name}</span>
        ) : existingFile ? (
          <span className={styles.uploadFileName}>
            Existing file kept{existingFileName ? `: ${existingFileName}` : ""}
          </span>
        ) : (
          <span className={styles.uploadPlaceholder}>
            + Upload {label} · PDF/Image
          </span>
        )}
        <input
          type="file"
          accept=".pdf,image/*"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
          className={styles.uploadInput}
        />
      </label>
      {error && <p className={styles.errorText}>{error}</p>}
    </div>
  );
}
