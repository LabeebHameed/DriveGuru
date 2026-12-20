"use client";

import { IconPrinter as PrinterIcon } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Print bill" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}>
      <PrinterIcon />
      {label}
    </Button>
  );
}
