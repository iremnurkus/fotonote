"use client";

import type { Group, Page, TextPage } from "@/lib/notes";
import Filmstrip from "./Filmstrip";
import PageHeader from "./PageHeader";

type Props = {
  page: TextPage;
  groups: Group[];
  albumName: string;
  siblings: Page[];
  labelOf: (page: Page) => string;
  onOpen: (id: string) => void;
  onChange: (page: TextPage) => void;
  onDelete: () => void;
  onClose: () => void;
  dirty: boolean;
  onSave: () => void;
};

// Fotoğraf sayfasıyla aynı iskelet: başlık satırı, ortada sayfa, altta şerit.
export default function TextPageView({
  page,
  groups,
  albumName,
  siblings,
  labelOf,
  onOpen,
  onChange,
  onDelete,
  onClose,
  dirty,
  onSave,
}: Props) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        <PageHeader
          albumName={albumName}
          title={page.title}
          placeholder="Başlıksız not"
          onTitle={(title) => onChange({ ...page, title })}
          groups={groups}
          groupId={page.groupId}
          onGroup={(groupId) => onChange({ ...page, groupId })}
          onClose={onClose}
          onDelete={onDelete}
          dirty={dirty}
          onSave={onSave}
        />
        <div className="photo-frame">
          <div className="paper-stage">
            <textarea
              autoFocus
              value={page.text}
              onChange={(e) => onChange({ ...page, text: e.target.value })}
              placeholder="Notunu buraya yaz..."
              aria-label="Not metni"
              className="paper-sheet"
            />
          </div>
        </div>
        <Filmstrip
          albumName={albumName}
          pages={siblings}
          currentId={page.id}
          labelOf={labelOf}
          onOpen={onOpen}
        />
    </div>
  );
}
