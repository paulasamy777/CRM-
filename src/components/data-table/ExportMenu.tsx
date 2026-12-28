"use client";

import { useMutation } from "@tanstack/react-query";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button, Menu, MenuItem, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { ExportFormat, ExportInput } from "@/lib/api/schemas/export";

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
  const start = (format: ExportFormat) => run.mutate({ ...input, format });
  return (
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
    </Menu>
  );
}
