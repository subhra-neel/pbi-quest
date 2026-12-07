import type { Metadata } from "next";

export const metadata: Metadata = { title: "Analyst's playbook" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
