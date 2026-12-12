import type { Metadata } from "next";
import PrivacyPolicy from "@/app/components/privacy/PrivacyPolicy";

export const metadata: Metadata = {
  title: "Privacy Policy | MouldX",
  description:
    "Read how MouldX collects, uses, stores, discloses and protects your personal information.",
};

export default function PrivacyPolicyPage() {
  return <PrivacyPolicy />;
}