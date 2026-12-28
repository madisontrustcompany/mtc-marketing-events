import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-slate-200 bg-[#112f49] text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="inline-block h-6 w-6 rounded-full border-2 border-[#16c1f3]" />
          <span>
            Madison Trust <span className="text-[#16c1f3]">Events</span>
          </span>
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/" className="hover:text-[#16c1f3]">
            Events
          </Link>
          <Link href="/admin" className="hidden hover:text-[#16c1f3] sm:inline">
            Admin
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
      <p>© {new Date().getFullYear()} Madison Trust Company. All rights reserved.</p>
    </footer>
  );
}
