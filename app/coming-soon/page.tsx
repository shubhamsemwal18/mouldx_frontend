import type { Metadata } from "next";
import ComingSoon from "@/app/components/coming-soon/ComingSoon";

export const metadata: Metadata = {
  title: "Coming Soon | MouldX",
  description: "MouldX connects manufacturers with verified moulds across India. Launching soon.",
};

export default function ComingSoonPage() {
  return <ComingSoon />;
}