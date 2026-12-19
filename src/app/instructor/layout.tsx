import type { Viewport } from "next";
import { DrivingApp } from "@/components/shell/driving-app";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#151515",
};

export default function InstructorLayout({ children }: { children: React.ReactNode }) {
  return <DrivingApp>{children}</DrivingApp>;
}
