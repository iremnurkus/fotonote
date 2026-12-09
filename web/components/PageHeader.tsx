"use client";

import type { Group } from "@/lib/notes";
import Icon from "./Icon";
import Menu from "./Menu";

type Props = {
  albumName: string;
  title: string;
  placeholder: string;
  onTitle: (title: string) => void;
  groups: Group[];
  groupId: string | null;
  onGroup: (groupId: string | null) => void;
  onClose: () => void;
  onDelete: () => void;
  dirty: boolean;
  onSave: () => void;
  children?: React.ReactNode;
};

// Sayfanın üst satırı: albüm, düzenlenebilir başlık ve her zaman görünen eylemler.
export default function PageHeader({
  albumName,
  title,
  placeholder,
  onTitle,
  groups,
  groupId,
  onGroup,
  onClose,
  onDelete,
  dirty,
  onSave,
  children,
}: Props) {
  return (
    <header className="page-header">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button type="button" onClick={onClose} className="page-crumb">
          <Icon name="chevron" className="h-4 w-4 rotate-90" />
          {albumName}
        </button>
        <input
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          placeholder={placeholder}
          aria-label="Sayfa başlığı"
          className="page-title-input"
        />
      </div>
      <div className="page-actions">
        {children}
        <Menu
          value={groupId ?? ""}
          options={[{ value: "", label: "Albümsüz" }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
          onChange={(v) => onGroup(v || null)}
          icon="folder"
          ariaLabel="Albüm"
          triggerClassName="btn"
          labelClassName="max-w-32 truncate"
          placement="below"
        />
        <button type="button" onClick={onDelete} className="btn btn-danger" title="Sayfayı sil">
          <Icon name="trash" />
          Sil
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty}
          className="btn btn-primary"
          title="Kaydet (Ctrl+S)"
        >
          <Icon name="check" />
          {dirty ? "Kaydet" : "Kaydedildi"}
        </button>
        <button type="button" onClick={onClose} className="btn" aria-label="Sayfayı kapat" title="Sayfayı kapat">
          <Icon name="close" />
        </button>
      </div>
    </header>
  );
}
