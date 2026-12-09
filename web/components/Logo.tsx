import Link from "next/link";
import LogoMark from "./LogoMark";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="Fotonote ana sayfa">
      <LogoMark className="h-9 w-9" />
      <span className="text-[1.375rem] font-semibold lowercase tracking-tight">Fotonote</span>
    </Link>
  );
}
