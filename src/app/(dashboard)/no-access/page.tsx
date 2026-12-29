import type { Metadata } from "next";
import { NoAccess } from "@/components/feedback";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <>
      <h1 className="sr-only">No access</h1>
      <NoAccess />
    </>
  );
}
