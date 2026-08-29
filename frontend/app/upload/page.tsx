import type { Metadata } from "next";
import UploadPanel from "@/components/UploadPanel";
import { PageHead } from "@/components/ui";

export const metadata: Metadata = {
  title: "Data Upload · Setu360",
  description:
    "Submit a municipal dataset, site photo or inspection video for benchmarking review.",
};

export default function UploadPage() {
  return (
    <div>
      <PageHead
        index="Ingestion"
        title="Data Upload"
        lede="Bring municipal evidence into Setu360: indicator datasets, site photographs and inspection footage. Every submission is checked against the ingestion policy before it enters the review queue."
      />
      <UploadPanel />
    </div>
  );
}
