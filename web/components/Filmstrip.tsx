import type { Page } from "@/lib/notes";

type ThumbProps = {
  page: Page;
  current: boolean;
  label: string;
  onOpen: (id: string) => void;
};

export function StripThumb({ page, current, label, onOpen }: ThumbProps) {
  return (
    <button
      type="button"
      onClick={() => onOpen(page.id)}
      aria-current={current ? "page" : undefined}
      title={label}
      className="strip-thumb"
    >
      {page.kind === "photo" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={page.src} alt="" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <span className="strip-thumb-text">{page.text || "Boş not"}</span>
      )}
    </button>
  );
}

type Props = {
  albumName: string;
  pages: Page[];
  currentId: string;
  labelOf: (page: Page) => string;
  onOpen: (id: string) => void;
};

// Açık sayfanın albümündeki diğer sayfalar.
export default function Filmstrip({ albumName, pages, currentId, labelOf, onOpen }: Props) {
  if (pages.length < 2) return null;
  return (
    <nav aria-label={`${albumName} sayfaları`} className="filmstrip">
      {pages.map((p) => (
        <StripThumb key={p.id} page={p} current={p.id === currentId} label={labelOf(p)} onOpen={onOpen} />
      ))}
    </nav>
  );
}
