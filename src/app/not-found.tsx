import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-bold">This page doesn&rsquo;t exist</h1>
      <p className="text-muted">The lesson or page may have moved.</p>
      <Link href="/" className="rounded-xl bg-ink px-5 py-2.5 font-semibold text-surface">
        Back to learning
      </Link>
    </main>
  );
}
