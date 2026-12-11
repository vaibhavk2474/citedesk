import Link from "next/link";

const wordmarkClass = "rounded-sm text-[1.625rem] leading-none font-bold tracking-tight text-brand";

export function CiteDeskWordmark({ href }: { href?: string }) {
  if (!href) return <span className={wordmarkClass}>CiteDesk</span>;

  return (
    <Link
      className={`${wordmarkClass} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand`}
      href={href}
    >
      CiteDesk
    </Link>
  );
}
