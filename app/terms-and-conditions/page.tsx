import type { Metadata } from "next";
import TermsAndConditions from "@/app/components/terms/TermsAndConditions";

export const metadata: Metadata = {
  title: "Terms and Conditions | MouldX",
  description:
    "Read the terms and conditions governing your access to and use of the MouldX platform.",
};

export default function TermsAndConditionsPage() {
  return <TermsAndConditions />;
}