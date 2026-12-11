import Link from 'next/link';
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="HI DOC! inicio">
      <span className="grid h-[30px] w-[30px] place-items-center rounded-[9px] bg-gradient-to-br from-teal-500 to-[#0A9FE0] text-[#06182E]">
        <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>
      </span>
      <span className={`text-[19px] font-extrabold tracking-[-0.03em] ${light ? 'text-white' : 'text-brand-900'}`}>HI DOC<span className="text-teal-500">!</span></span>
    </Link>
  );
}
