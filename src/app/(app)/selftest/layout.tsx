import type { Metadata } from "next";

export const metadata: Metadata = { title: "Lesson self-test" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
