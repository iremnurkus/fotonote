"use client";

import { useEffect, useRef, useState } from "react";
import type { Group, Page, PhotoPage, Pin } from "@/lib/notes";
import Icon from "./Icon";
import PageHeader from "./PageHeader";
import Filmstrip, { StripThumb } from "./Filmstrip";

type Props = {
  page: PhotoPage;
  groups: Group[];
  albumName: string;
  siblings: Page[];
  labelOf: (page: Page) => string;
  onOpen: (id: string) => void;
  focus: boolean;
  onFocusChange: (focus: boolean) => void;
  showPreviews: boolean;
  onTogglePreviews: () => void;
  onChange: (page: PhotoPage) => void;
  onDelete: () => void;
  onClose: () => void;
  dirty: boolean;
  onSave: () => void;
};

export default function PhotoPageView({
  page,
  groups,
  albumName,
  siblings,
  labelOf,
  onOpen,
  focus,
  onFocusChange,
  showPreviews,
  onTogglePreviews,
  onChange,
  onDelete,
  onClose,
  dirty,
  onSave,
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const imgRef = useRef<HTMLDivElement>(null);

  const index = siblings.findIndex((p) => p.id === page.id);
  const prev = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;

  // Odak modunda Esc çıkar, ok tuşları sayfalar arasında gezer.
  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "Escape") onFocusChange(false);
      else if (e.key === "ArrowLeft" && prev) onOpen(prev.id);
      else if (e.key === "ArrowRight" && next) onOpen(next.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus, prev, next, onOpen, onFocusChange]);

  function addPin(e: React.MouseEvent<HTMLDivElement>) {
    if (!imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    const pin: Pin = {
      id: crypto.randomUUID(),
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      text: "",
    };
    onChange({ ...page, pins: [...page.pins, pin] });
    setActiveId(pin.id);
  }

  function updatePin(id: string, text: string) {
    onChange({
      ...page,
      pins: page.pins.map((p) => (p.id === id ? { ...p, text } : p)),
    });
  }

  function removePin(id: string) {
    onChange({ ...page, pins: page.pins.filter((p) => p.id !== id) });
    setActiveId(null);
  }

  const previewToggle = (
    <button
      type="button"
      onClick={onTogglePreviews}
      aria-pressed={showPreviews}
      title={`Not önizlemeleri ${showPreviews ? "açık" : "kapalı"}`}
      className="btn"
    >
      <Icon name="eye" />
      Önizleme
    </button>
  );

  const photo = (
    <div className="photo-stage">
      <div
        ref={imgRef}
        onClick={addPin}
        className="relative w-fit cursor-crosshair select-none overflow-hidden rounded-[var(--radius)] shadow-[var(--shadow-lg)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={page.src}
          alt={page.title || "Not eklenecek fotoğraf"}
          className="block h-auto max-h-[calc(100cqh-8px)] w-auto max-w-[calc(100cqw-8px)]"
          draggable={false}
        />

        {showPreviews &&
          page.pins.map((pin) =>
            pin.text.trim() && pin.id !== activeId ? (
              <button
                key={`prev-${pin.id}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveId(pin.id);
                }}
                style={{
                  left: `${pin.x}%`,
                  top: `${pin.y}%`,
                  transform:
                    pin.x > 60
                      ? "translate(calc(-100% - 1.5rem), -50%)"
                      : "translate(1.5rem, -50%)",
                }}
                className="pin-preview"
              >
                <span className="line-clamp-2 break-words">{pin.text}</span>
              </button>
            ) : null,
          )}

        {page.pins.map((pin, i) => (
          <button
            key={pin.id}
            type="button"
            title={pin.text || "Boş not"}
            aria-label={`Not ${i + 1}`}
            aria-current={pin.id === activeId}
            onClick={(e) => {
              e.stopPropagation();
              setActiveId(pin.id);
            }}
            style={{
              left: `calc(${pin.x}% - 1rem)`,
              top: `calc(${pin.y}% - 1rem)`,
            }}
            className="pin"
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );

  const notes = (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Notlar</h2>
        <span className="text-sm text-[var(--muted)]">{page.pins.length} not</span>
      </div>
      <p className="text-sm text-[var(--muted)]">
        Fotoğrafta bir noktaya tıklayarak yeni not ekle.
      </p>
      {page.pins.length > 0 && (
        <ol className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          {page.pins.map((p, i) =>
            p.id === activeId ? (
              <li key={p.id} className="note-card note-card-active">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span className="note-num note-num-active">{i + 1}</span>
                  Not {i + 1}
                </span>
                <textarea
                  autoFocus
                  value={p.text}
                  onChange={(e) => updatePin(p.id, e.target.value)}
                  placeholder="Bu nokta hakkında..."
                  aria-label={`Not ${i + 1} metni`}
                  className="textarea min-h-24"
                />
                <span className="flex gap-2">
                  <button type="button" onClick={() => setActiveId(null)} className="btn btn-primary flex-1">
                    Tamam
                  </button>
                  <button type="button" onClick={() => removePin(p.id)} className="btn btn-danger">
                    Sil
                  </button>
                </span>
              </li>
            ) : (
              <li key={p.id}>
                <button type="button" onClick={() => setActiveId(p.id)} className="note-card w-full text-left">
                  <span className="note-num">{i + 1}</span>
                  <span className={`line-clamp-2 text-sm ${p.text ? "" : "text-[var(--muted)]"}`}>
                    {p.text || "Boş not"}
                  </span>
                </button>
              </li>
            ),
          )}
        </ol>
      )}
    </>
  );

  const thumb = (p: Page) => (
    <StripThumb key={p.id} page={p} current={p.id === page.id} label={labelOf(p)} onOpen={onOpen} />
  );

  if (focus) {
    const from = Math.max(0, Math.min(index - 3, siblings.length - 7));
    const nearby = siblings.slice(from, from + 7);
    return (
      <div role="dialog" aria-modal="true" aria-label={`${labelOf(page)}, odak modu`} className="focus-mode">
        {photo}
        <header className="focus-bar">
          <button
            type="button"
            onClick={() => onFocusChange(false)}
            className="btn"
            aria-label="Odak modundan çık"
            title="Odak modundan çık (Esc)"
          >
            <Icon name="chevron" className="h-4 w-4 rotate-90" />
          </button>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs text-[var(--muted)]">{albumName}</span>
            <span className="truncate font-display text-lg font-bold">{labelOf(page)}</span>
          </span>
          {previewToggle}
          <button type="button" onClick={onSave} disabled={!dirty} className="btn btn-primary">
            <Icon name="check" />
            {dirty ? "Kaydet" : "Kaydedildi"}
          </button>
          <button type="button" onClick={() => onFocusChange(false)} className="btn">
            <Icon name="expand" />
            Çalışma alanı
          </button>
        </header>
        <aside aria-label="Notlar" className="focus-notes">
          {notes}
        </aside>
        {siblings.length > 1 && (
          <nav aria-label="Sayfalar" className="focus-pager">
            <button
              type="button"
              onClick={() => prev && onOpen(prev.id)}
              disabled={!prev}
              aria-label="Önceki sayfa"
              className="pager-arrow"
            >
              <Icon name="chevron" className="h-5 w-5 rotate-90" />
            </button>
            {nearby.map(thumb)}
            <button
              type="button"
              onClick={() => next && onOpen(next.id)}
              disabled={!next}
              aria-label="Sonraki sayfa"
              className="pager-arrow"
            >
              <Icon name="chevron" className="h-5 w-5 -rotate-90" />
            </button>
            <span className="px-2 text-sm font-semibold text-[var(--muted)]">
              {index + 1} / {siblings.length}
            </span>
          </nav>
        )}
      </div>
    );
  }

  return (
    <div className="photo-layout">
      <div className="flex min-h-0 min-w-0 flex-col gap-4">
        <PageHeader
          albumName={albumName}
          title={page.title}
          placeholder="Başlıksız fotoğraf"
          onTitle={(title) => onChange({ ...page, title })}
          groups={groups}
          groupId={page.groupId}
          onGroup={(groupId) => onChange({ ...page, groupId })}
          onClose={onClose}
          onDelete={onDelete}
          dirty={dirty}
          onSave={onSave}
        >
          {previewToggle}
          <button type="button" onClick={() => onFocusChange(true)} className="btn" title="Odak modu">
            <Icon name="expand" />
            Odak modu
          </button>
        </PageHeader>
        <div className="photo-frame">{photo}</div>
        <Filmstrip
          albumName={albumName}
          pages={siblings}
          currentId={page.id}
          labelOf={labelOf}
          onOpen={onOpen}
        />
      </div>
      <aside aria-label="Notlar" className="notes-panel">
        {notes}
      </aside>
    </div>
  );
}
