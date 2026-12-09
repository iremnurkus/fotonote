"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { loadUserStore, saveUserStore } from "@/lib/cloudNotes";
import {
  compressImage,
  emptyStore,
  loadStore,
  loadUserStoreCache,
  saveStore,
  saveUserStoreCache,
  type Page,
  type Store,
} from "@/lib/notes";
import Icon from "./Icon";
import LogoMark from "./LogoMark";
import ThemeToggle from "./ThemeToggle";
import { useDialog } from "./Dialog";
import PhotoPageView from "./PhotoPageView";
import TextPageView from "./TextPageView";

export default function Notebook() {
  const [store, setStore] = useState<Store>(emptyStore);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "error" | "cleanup">("idle");
  const [syncError, setSyncError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const [dragging, setDragging] = useState(false);
  const { user, configured, signOut } = useAuth();
  const uid = user?.uid ?? null;
  const router = useRouter();
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const skipNextSave = useRef(true);
  const uploadedPaths = useRef(new Map<string, string>());

  async function signOutAndLeave() {
    await signOut();
    router.replace("/");
  }
  // "all": tüm sayfalar, "none": albümsüz, diğerleri albüm kimliği.
  const [filter, setFilter] = useState<string>("all");
  const [focus, setFocus] = useState(false);
  // Açık sayfadaki kaydedilmemiş değişiklikler; "Kaydet" ile deftere yazılır.
  const [draft, setDraft] = useState<Page | null>(null);
  const dialog = useDialog();

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const cloudStore = uid ? await loadUserStore(uid) : null;
        const initialStore = cloudStore ?? (uid ? emptyStore : loadStore());
        if (!active) return;
        if (uid && cloudStore) {
          setSaveFailed(!saveUserStoreCache(uid, cloudStore));
        }
        skipNextSave.current = true;
        setStore(initialStore);
        setReady(true);
      } catch (error) {
        if (!active) return;
        const cachedStore = uid ? loadUserStoreCache(uid) : null;
        if (cachedStore) {
          skipNextSave.current = true;
          setStore(cachedStore);
          setReady(true);
          setSyncState("error");
          setSyncError("Çevrimdışısın. Yerel defter gösteriliyor.");
          return;
        }
        setLoadError(
          uid
            ? "Bulut defterine bağlanılamadı ve bu hesap için kayıtlı bir yerel kopya bulunamadı. İnternet bağlantını kontrol edip tekrar dene."
            : error instanceof Error
              ? error.message
              : "Defter yüklenemedi.",
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [uid, loadAttempt]);

  useEffect(() => {
    if (!ready) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    if (!uid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSaveFailed(!saveStore(store));
      return;
    }

    setSaveFailed(!saveUserStoreCache(uid, store));
    let active = true;
    // Yazarken her tuşta değil, kısa bir duraksamadan sonra buluta yazılır.
    const timer = window.setTimeout(() => {
      setSyncState("saving");
      setSyncError("");
      saveQueue.current = saveQueue.current
        .catch(() => undefined)
        .then(async () => {
          const toSave: Store = {
            ...store,
            pages: store.pages.map((page) =>
              page.kind === "photo" && !page.storagePath && uploadedPaths.current.has(page.id)
                ? { ...page, storagePath: uploadedPaths.current.get(page.id) }
                : page,
            ),
          };
          const result = await saveUserStore(uid, toSave);
          // Yüklenen fotoğrafların yolu state'e yazılmaz (yazılırsa her kayıt
          // yeni bir kaydı tetikler ve sonsuz döngü oluşur); bir sonraki kayıtta
          // yeniden yüklenmemeleri için burada hatırlanır.
          for (const page of result.store.pages) {
            if (page.kind === "photo" && page.storagePath) {
              uploadedPaths.current.set(page.id, page.storagePath);
            }
          }
          if (!active) return;
          setSaveFailed(!saveUserStoreCache(uid, result.store));
          setSyncState(result.cleanupPending ? "cleanup" : "saved");
        })
        .catch((error: unknown) => {
          if (!active) return;
          setSyncState("error");
          setSyncError(
            error instanceof Error ? error.message : "Bulut kaydı başarısız.",
          );
        });
    }, 800);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [store, ready, uid, syncAttempt]);

  useEffect(() => {
    if (!uid || !ready) return;
    const retrySync = () => setSyncAttempt((attempt) => attempt + 1);
    window.addEventListener("online", retrySync);
    return () => window.removeEventListener("online", retrySync);
  }, [uid, ready]);

  const dirty = draft !== null && draft.id === store.activeId;

  function saveDraft() {
    if (!draft) return;
    const saved = draft;
    setStore((s) => ({
      ...s,
      pages: s.pages.map((p) => (p.id === saved.id ? saved : p)),
    }));
    setDraft(null);
  }

  // Kaydedilmemiş değişiklik varken sekme kapatılırsa tarayıcı uyarır; Ctrl+S kaydeder.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveDraft();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("keydown", onKey);
    };
  });

  if (!ready) {
    return (
      <main className="flex flex-1 items-center justify-center p-6">
        {loadError ? (
          <div className="box flex max-w-md flex-col gap-3 p-5">
            <p role="alert" className="text-sm text-[var(--danger)]">
              Defter yüklenemedi: {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadError("");
                setLoadAttempt((attempt) => attempt + 1);
              }}
              className="btn"
            >
              Tekrar dene
            </button>
          </div>
        ) : (
          <p role="status" className="text-sm text-[var(--muted)]">
            Defter yükleniyor...
          </p>
        )}
      </main>
    );
  }

  // activeId boşsa hiçbir sayfa açık değildir (kapatılmış).
  const wsId = store.activeWorkspaceId;
  const workspace =
    store.workspaces.find((w) => w.id === wsId) ?? store.workspaces[0];
  const pages = store.pages.filter((p) => p.workspaceId === workspace.id);
  const groups = store.groups.filter((g) => g.workspaceId === workspace.id);
  const saved = pages.find((p) => p.id === store.activeId);
  const current = saved && dirty && draft?.kind === saved.kind ? draft : saved;

  // Sayfadan ayrılmadan önce kaydedilmemiş değişiklik varsa sorar.
  async function confirmLeave(): Promise<boolean> {
    if (!dirty) return true;
    const choice = await dialog.choose({
      title: "Kaydedilmemiş değişiklikler var",
      message: "Bu sayfada yaptığın değişiklikler henüz kaydedilmedi.",
      options: [
        { value: "discard", label: "Kaydetmeden çık", variant: "danger" },
        { value: "save", label: "Kaydet ve çık", variant: "primary" },
      ],
    });
    if (choice === "save") saveDraft();
    else if (choice === "discard") setDraft(null);
    return choice !== null;
  }

  async function open(id: string | null) {
    if (id === store.activeId) return true;
    if (!(await confirmLeave())) return false;
    if (id === null) setFocus(false);
    setStore((s) => ({ ...s, activeId: id }));
    return true;
  }

  async function addGroup() {
    const name = await dialog.ask({
      title: "Yeni albüm",
      label: "Albüm adı",
      confirmLabel: "Oluştur",
    });
    if (!name) return;
    setStore((s) => ({
      ...s,
      groups: [
        ...s.groups,
        { id: crypto.randomUUID(), workspaceId: workspace.id, name },
      ],
    }));
  }

  async function renameGroup(id: string, currentName: string) {
    const name = await dialog.ask({
      title: "Albümü yeniden adlandır",
      label: "Albüm adı",
      value: currentName,
      confirmLabel: "Kaydet",
    });
    if (!name) return;
    setStore((s) => ({
      ...s,
      groups: s.groups.map((g) => (g.id === id ? { ...g, name } : g)),
    }));
  }

  // Albüm silinince sayfalar silinmez, albümsüz kalır.
  async function deleteGroup(id: string, name: string) {
    const ok = await dialog.confirm({
      title: `"${name}" albümü silinsin mi?`,
      message: "İçindeki sayfalar silinmez, albümsüz kalır.",
      confirmLabel: "Albümü sil",
      danger: true,
    });
    if (!ok) return;
    setStore((s) => ({
      ...s,
      groups: s.groups.filter((g) => g.id !== id),
      pages: s.pages.map((p) =>
        p.groupId === id ? { ...p, groupId: null } : p,
      ),
    }));
  }

  function updatePage(page: Page) {
    setDraft(page);
  }

  async function deletePage(id: string) {
    const ok = await dialog.confirm({
      title: "Sayfa silinsin mi?",
      message: "Bu sayfa ve içindeki tüm notlar kalıcı olarak silinir.",
      confirmLabel: "Sayfayı sil",
      danger: true,
    });
    if (!ok) return;
    setFocus(false);
    setDraft(null);
    setStore((s) => ({
      ...s,
      pages: s.pages.filter((p) => p.id !== id),
      activeId: null,
    }));
  }

  // Yeni sayfa, açık sayfanın albümüne eklenir.
  const base = { workspaceId: workspace.id, groupId: current?.groupId ?? null };

  async function addPhotos(files: FileList | File[] | null | undefined) {
    const images = Array.from(files ?? []).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (!images.length) return;
    if (!(await confirmLeave())) return;
    const added: Page[] = [];
    for (const file of images) {
      try {
        added.push({
          id: crypto.randomUUID(),
          kind: "photo",
          title: "",
          src: await compressImage(file),
          pins: [],
          ...base,
        });
      } catch {
        // okunamayan dosyayı atla
      }
    }
    if (!added.length) return;
    setStore((s) => ({
      ...s,
      pages: [...s.pages, ...added],
      activeId: added.at(-1)!.id,
    }));
  }

  async function addText() {
    if (!(await confirmLeave())) return;
    const page: Page = {
      id: crypto.randomUUID(),
      kind: "text",
      title: "",
      text: "",
      ...base,
    };
    setStore((s) => ({ ...s, pages: [...s.pages, page], activeId: page.id }));
  }

  const photoInput = (
    <input
      type="file"
      accept="image/*"
      multiple
      className="hidden"
      onChange={(e) => {
        void addPhotos(e.target.files);
        e.target.value = "";
      }}
    />
  );

  const label = (p: Page) =>
    p.title.trim() ||
    `${p.kind === "photo" ? "Fotoğraf" : "Not"} ${pages.indexOf(p) + 1}`;
  const hasPages = pages.length > 0;

  const inGroup = (p: Page, key: string) =>
    key === "all"
      ? true
      : key === "none"
        ? !groups.some((g) => g.id === p.groupId)
        : p.groupId === key;
  const filterKey =
    filter === "all" || filter === "none" || groups.some((g) => g.id === filter)
      ? filter
      : "all";
  const visible = pages.filter((p) => inGroup(p, filterKey));
  const currentGroup = groups.find((g) => g.id === current?.groupId);
  const siblings = current
    ? pages.filter((p) => inGroup(p, currentGroup ? currentGroup.id : "none"))
    : [];
  const albumName = currentGroup?.name ?? "Albümsüz";
  const filterName =
    filterKey === "all"
      ? "Tüm sayfalar"
      : filterKey === "none"
        ? "Albümsüz"
        : (groups.find((g) => g.id === filterKey)?.name ?? "");
  const looseCount = pages.filter((p) => inGroup(p, "none")).length;

  function closePage() {
    void open(null);
  }

  const renderItem = (p: Page) => (
    <li key={p.id}>
      <button
        type="button"
        onClick={() => void open(p.id)}
        title={label(p)}
        className="page-card"
      >
        {p.kind === "photo" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.src} alt="" className="page-card-media object-cover" draggable={false} />
        ) : (
          <span className="page-card-media page-card-text">{p.text || "Boş not"}</span>
        )}
        <span className="page-card-body">
          <span className="page-card-title">{label(p)}</span>
          <span className="page-card-meta">
            {p.kind === "photo"
              ? `${p.pins.length} not`
              : "Yazılı not"}
          </span>
        </span>
      </button>
    </li>
  );

  const albumLink = (key: string, name: string, count: number, group?: { id: string; name: string }) => (
    <li key={key} className="side-album">
      <button
        type="button"
        onClick={async () => {
          if (await open(null)) setFilter(key);
        }}
        aria-current={!current && filterKey === key ? "page" : undefined}
        className="side-link"
      >
        <Icon name="folder" />
        <span className="flex-1 truncate">{name}</span>
        <span className="side-count">{count}</span>
      </button>
      {group && (
        <span className="side-album-actions">
          <button
            type="button"
            onClick={() => void renameGroup(group.id, group.name)}
            aria-label={`${group.name} albümünü yeniden adlandır`}
            title="Yeniden adlandır"
            className="group-action"
          >
            <Icon name="edit" />
          </button>
          <button
            type="button"
            onClick={() => void deleteGroup(group.id, group.name)}
            aria-label={`${group.name} albümünü sil`}
            title="Albümü sil"
            className="group-action group-action-danger"
          >
            <Icon name="trash" />
          </button>
        </span>
      )}
    </li>
  );

  return (
    <div className="notebook">
      <aside aria-label="Defter menüsü" className="side">
        <button
          type="button"
          onClick={async () => {
            if (await open(null)) setFilter("all");
          }}
          className="side-brand"
          aria-label="Tüm sayfalar"
        >
          <LogoMark className="h-8 w-8" />
          <span>fotonote</span>
        </button>

        <div className="flex flex-col gap-2">
          <label className="btn btn-primary w-full cursor-pointer">
            <Icon name="image" />
            Fotoğraf ekle
            {photoInput}
          </label>
          <button type="button" onClick={() => void addText()} className="btn w-full">
            <Icon name="text" />
            Yazılı not
          </button>
        </div>

        <nav aria-label="Albümler" className="side-nav">
          <div className="side-heading">
            <span>Albümler</span>
            <button
              type="button"
              onClick={() => void addGroup()}
              className="group-action"
              aria-label="Albüm ekle"
              title="Albüm ekle"
            >
              <Icon name="plus" />
            </button>
          </div>
          <ul className="flex flex-col gap-0.5">
            {albumLink("all", "Tüm sayfalar", pages.length)}
            {groups.map((g) =>
              albumLink(g.id, g.name, pages.filter((p) => p.groupId === g.id).length, g),
            )}
            {groups.length > 0 && looseCount > 0 && albumLink("none", "Albümsüz", looseCount)}
          </ul>
        </nav>

        <div className="side-foot">
          {uid && (syncState === "saving" || syncState === "saved") && (
            <p role="status" className="sync-status">
              <span className={`sync-dot ${syncState === "saving" ? "sync-dot-busy" : ""}`} aria-hidden="true" />
              {syncState === "saving" ? "Kaydediliyor…" : "Buluta kaydedildi"}
            </p>
          )}
          <ThemeToggle className="side-link" />
          {user ? (
            <>
              <div className="side-account" title={user.email ?? undefined}>
                <span className="side-avatar" aria-hidden="true">
                  {(user.displayName || user.email || "?").trim().charAt(0).toLocaleUpperCase("tr")}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{user.displayName || "Hesabım"}</span>
                  <span className="truncate text-xs text-[var(--muted)]">{user.email}</span>
                </span>
              </div>
              <button type="button" onClick={() => void signOutAndLeave()} className="side-link">
                <Icon name="logout" />
                <span>Çıkış yap</span>
              </button>
            </>
          ) : (
            <p className="px-2.5 py-2 text-xs leading-relaxed text-[var(--muted)]">
              {configured
                ? "Misafir olarak kullanıyorsun."
                : "Hesap sistemi kapalı: Firebase ayarları (.env.local) bulunamadı. Defter yalnızca bu tarayıcıda saklanıyor."}
            </p>
          )}
        </div>
      </aside>

      <main className="workspace">
        {saveFailed && (
          <div role="alert" className="notice notice-danger">
            Defterin bu cihazdaki yerel kopyası kaydedilemedi. İnternet bağlantısı
            kesilirse değişiklikler kaybolabilir.
          </div>
        )}
        {uid && (syncState === "error" || syncState === "cleanup") && (
          <div role="alert" className="notice notice-danger">
            {syncState === "cleanup"
              ? "Notlar kaydedildi; bazı eski fotoğraflar temizlenemedi."
              : `Bulut kaydı başarısız: ${syncError}`}
            <button
              type="button"
              onClick={() => setSyncAttempt((attempt) => attempt + 1)}
              className="ml-2 underline underline-offset-2"
            >
              Tekrar eşitle
            </button>
          </div>
        )}

        {!current ? (
          <section
            aria-label={filterName}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void addPhotos(e.dataTransfer.files);
            }}
            className={`gallery ${dragging ? "gallery-drop" : ""}`}
          >
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold">{filterName}</h1>
                <p className="text-sm text-[var(--muted)]">
                  {visible.length} sayfa · fotoğrafları buraya sürükleyip bırakabilirsin
                </p>
              </div>
            </header>
            {visible.length === 0 ? (
              <div className="gallery-empty">
                <LogoMark className="h-12 w-12" />
                <p className="text-[var(--muted)]">
                  {hasPages
                    ? "Bu albümde henüz sayfa yok. Bir sayfayı açıp albüm menüsünden buraya taşıyabilirsin."
                    : "Henüz sayfa yok. Bir fotoğraf ekle ya da yazılı not aç."}
                </p>
              </div>
            ) : (
              <ul className="gallery-grid">{visible.map(renderItem)}</ul>
            )}
          </section>
        ) : current.kind === "photo" ? (
          <PhotoPageView
            key={current.id}
            page={current}
            groups={groups}
            albumName={albumName}
            siblings={siblings}
            labelOf={label}
            onOpen={(id) => void open(id)}
            dirty={dirty}
            onSave={saveDraft}
            focus={focus}
            onFocusChange={setFocus}
            showPreviews={store.showPreviews}
            onTogglePreviews={() =>
              setStore((s) => ({ ...s, showPreviews: !s.showPreviews }))
            }
            onChange={updatePage}
            onDelete={() => void deletePage(current.id)}
            onClose={closePage}
          />
        ) : (
          <TextPageView
            key={current.id}
            page={current}
            groups={groups}
            albumName={albumName}
            siblings={siblings}
            labelOf={label}
            onOpen={(id) => void open(id)}
            dirty={dirty}
            onSave={saveDraft}
            onChange={updatePage}
            onDelete={() => void deletePage(current.id)}
            onClose={closePage}
          />
        )}
      </main>
      {dialog.element}
    </div>
  );
}
