import type { Metadata } from "next";
import DataDeletion from "@/app/components/data-deletion/DataDeletion";

export const metadata: Metadata = {
  title: "User Data Deletion | MouldX",
  description:
    "Learn how to request deletion of your MouldX account and personal information, including data processed for WhatsApp authentication.",
};

export default function DataDeletionPage() {
  return <DataDeletion />;
}