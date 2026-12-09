import Link from 'next/link';
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="HI DOC! inicio">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" className="h-8 w-8" />
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-brand-900'}`}>HI DOC<span className="text-teal-500">!</span></span>
    </Link>
  );
}
