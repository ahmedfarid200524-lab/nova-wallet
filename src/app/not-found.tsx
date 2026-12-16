import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F3F4FA] px-6 text-center text-[#0B1030]">
      <p className="text-6xl font-bold text-indigo-700">404</p>
      <h1 className="mt-3 text-2xl font-bold">We can&apos;t find that page</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">The link may be old or mistyped. Your money is safe.</p>
      <Link href="/" className="mt-6 rounded-2xl bg-[#0F1850] px-6 py-3 text-sm font-bold text-white hover:brightness-110">Back to home</Link>
    </main>
  );
}
