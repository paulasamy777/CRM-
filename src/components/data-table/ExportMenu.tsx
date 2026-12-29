"use client";

import { useMutation } from "@tanstack/react-query";
import { Download, FileArchive, FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import { Button, ConfirmDialog, Menu, MenuItem, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { ExportFormat, ExportInput } from "@/lib/api/schemas/export";
import { useCan } from "@/lib/auth/Can";

export function useExport() {
  return useMutation({
    mutationFn: (input: ExportInput) => api.exports.create(input),
    onMutate: () => ({ note: toast.loading("Making the file. You can keep working.") }),
    onSuccess: ({ url, fileName }, _input, { note }) => {
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      toast.success(`${fileName} is ready`, { id: note });
    },
    onError: (error, _input, context) => toast.error(getErrorMessage(error), { id: context?.note }),
  });
}

/** The server builds the file from the same filters and columns, with live data (DSH-45, UX-40). */
export function ExportMenu({ input, size = "md", label = "Export" }: { input: Omit<ExportInput, "format">; size?: "sm" | "md"; label?: string }) {
  const run = useExport();
  const [asking, setAsking] = useState(false);
  // The files are ID photos, so exporting is not enough (design 10.6).
  const canOpenIds = useCan("documents.review") && input.kind === "bookings";
  const start = (format: ExportFormat) => run.mutate({ ...input, format });
  return (
    <>
      <Menu
        trigger={
          <Button size={size} icon={<Download />} loading={run.isPending}>
            <span className="max-sm:sr-only">{label}</span>
          </Button>
        }
      >
        <MenuItem onSelect={() => start("xlsx")}>
          <FileSpreadsheet />
          Excel
        </MenuItem>
        <MenuItem onSelect={() => start("pdf")}>
          <FileText />
          PDF
        </MenuItem>
        {canOpenIds ? (
          <MenuItem onSelect={() => setAsking(true)}>
            <FileArchive />
            IDs and permission slips (ZIP)
          </MenuItem>
        ) : null}
      </Menu>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Download IDs and permission slips?"
        description="The file holds private ID photos of the bookings in this list. Keep it off shared computers, and delete it when you are done. The audit log keeps who downloaded it."
        confirmLabel="Download ZIP"
        onConfirm={() => {
          setAsking(false);
          run.mutate({ ...input, kind: "documents", format: "zip", columns: undefined });
        }}
      />
    </>
  );
}
