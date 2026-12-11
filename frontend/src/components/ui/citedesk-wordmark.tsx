import Link from "next/link";

export function CiteDeskWordmark({ href }: { href: string }) {
  return (
    <Link
      className="rounded-sm text-[1.625rem] leading-none font-bold tracking-tight text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      href={href}
    >
      CiteDesk
    </Link>
  );
}
