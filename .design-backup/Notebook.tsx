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
  const { user, signOut } = useAuth();
  const uid = user?.uid ?? null;
  const router = useRouter();
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const skipNextSave = useRef(true);

  async function signOutAndLeave() {
    await signOut();
    router.replace("/");
  }
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleSection = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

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
    setSyncState("saving");
    setSyncError("");
    let active = true;
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        const result = await saveUserStore(uid, store);
        if (!active) return;
        setSaveFailed(!saveUserStoreCache(uid, result.store));
        setStore((current) => ({
          ...current,
          pages: current.pages.map((page) => {
            const saved = result.store.pages.find(
              (candidate) => candidate.id === page.id,
            );
            return page.kind === "photo" && saved?.kind === "photo"
              ? { ...page, storagePath: saved.storagePath }
              : page;
          }),
        }));
        setSyncState(result.cleanupPending ? "cleanup" : "saved");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSyncState("error");
        setSyncError(
          error instanceof Error ? error.message : "Bulut kaydı başarısız.",
        );
      });
    return () => {
      active = false;
    };
  }, [store, ready, uid, syncAttempt]);

  useEffect(() => {
    if (!uid || !ready) return;
    const retrySync = () => setSyncAttempt((attempt) => attempt + 1);
    window.addEventListener("online", retrySync);
    return () => window.removeEventListener("online", retrySync);
  }, [uid, ready]);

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
  const current = pages.find((p) => p.id === store.activeId);

  function open(id: string | null) {
    setStore((s) => ({ ...s, activeId: id }));
  }

  function addGroup() {
    const name = prompt("Albüm adı")?.trim();
    if (!name) return;
    setStore((s) => ({
      ...s,
      groups: [
        ...s.groups,
        { id: crypto.randomUUID(), workspaceId: workspace.id, name },
      ],
    }));
  }

  function renameGroup(id: string, currentName: string) {
    const name = prompt("Albüm adı", currentName)?.trim();
    if (!name) return;
    setStore((s) => ({
      ...s,
      groups: s.groups.map((g) => (g.id === id ? { ...g, name } : g)),
    }));
  }

  // Albüm silinince sayfalar silinmez, albümsüz kalır.
  function deleteGroup(id: string, name: string) {
    if (
      !confirm(
        `"${name}" albümü silinsin mi? İçindeki sayfalar albümsüz kalır.`,
      )
    )
      return;
    setStore((s) => ({
      ...s,
      groups: s.groups.filter((g) => g.id !== id),
      pages: s.pages.map((p) =>
        p.groupId === id ? { ...p, groupId: null } : p,
      ),
    }));
  }

  function updatePage(page: Page) {
    setStore((s) => ({
      ...s,
      pages: s.pages.map((p) => (p.id === page.id ? page : p)),
    }));
  }

  function deletePage(id: string) {
    if (!confirm("Bu sayfa ve içindeki notlar silinsin mi?")) return;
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

  function addText() {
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
  const showNav = hasPages && !!current;

  const renderItem = (p: Page) => {
    const isCurrent = p.id === current?.id;
    return (
      <li key={p.id} className="w-36 shrink-0 lg:w-auto">
        <button
          type="button"
          onClick={() => open(p.id)}
          aria-current={isCurrent ? "page" : undefined}
          title={label(p)}
          className={`block w-full overflow-hidden rounded-lg border bg-[var(--surface)] text-left transition ${
            isCurrent
              ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25"
              : "border-[var(--line)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-lg)]"
          }`}
        >
          {p.kind === "photo" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.src}
              alt=""
              className="aspect-[4/3] w-full border-b border-[var(--line)] object-cover"
              draggable={false}
            />
          ) : (
            <div className="line-clamp-4 aspect-[4/3] w-full overflow-hidden border-b border-[var(--line)] bg-[var(--subtle)] p-2 text-xs leading-tight text-[var(--muted)]">
              {p.text || "Boş not"}
            </div>
          )}
          <span
            className={`block truncate px-2 py-1.5 text-xs font-medium ${
              isCurrent ? "bg-[var(--accent-soft)] text-[var(--accent)]" : ""
            }`}
          >
            {label(p)}
          </span>
        </button>
      </li>
    );
  };

  const sections: { id: string | null; name: string; items: Page[] }[] = [
    ...groups.map((g) => ({
      id: g.id,
      name: g.name,
      items: pages.filter((p) => p.groupId === g.id),
    })),
    {
      id: null,
      name: "Albümsüz",
      items: pages.filter((p) => !groups.some((g) => g.id === p.groupId)),
    },
  ];

  return (
    <div className="flex min-h-dvh w-full flex-col gap-5 p-4 lg:h-dvh lg:p-6">
      {saveFailed && (
        <div className="box shrink-0 border-[var(--danger-line)] bg-[var(--danger-soft)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
          Defterin bu cihazdaki yerel kopyası kaydedilemedi. İnternet bağlantısı
          kesilirse değişiklikler kaybolabilir.
        </div>
      )}
      {uid && syncState !== "idle" && (
        <div
          role={syncState === "error" ? "alert" : "status"}
          className={`box shrink-0 px-3 py-2 text-sm font-medium ${
            syncState === "error" || syncState === "cleanup"
              ? "border-[var(--danger-line)] bg-[var(--danger-soft)] text-[var(--danger)]"
              : "text-[var(--muted)]"
          }`}
        >
          {syncState === "saving" && "Bulut deftere kaydediliyor..."}
          {syncState === "saved" && "Bulut deftere kaydedildi."}
          {syncState === "cleanup" &&
            "Notlar kaydedildi; bazı eski fotoğraflar temizlenemedi."}
          {syncState === "error" && `Bulut kaydı başarısız: ${syncError}`}
          {(syncState === "error" || syncState === "cleanup") && (
            <button
              type="button"
              onClick={() => setSyncAttempt((attempt) => attempt + 1)}
              className="ml-2 underline underline-offset-2"
            >
              Tekrar eşitle
            </button>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] lg:grid-rows-[minmax(0,1fr)] lg:gap-6">
        <div className={`relative z-40 lg:order-1 ${showNav ? "h-14" : ""}`}>
          {showNav && (
            <nav
              aria-label="Albüm"
              tabIndex={0}
              className="album-dock box absolute left-0 top-0 flex flex-col"
            >
              <div className="box-head">
                <Icon name="folder" className="album-icon h-4 w-4" />
                <span className="album-label">Albüm · {pages.length}</span>
              </div>
              <div className="album-body">
                <div className="album-scroll p-4">
                  <ul className="flex gap-4 overflow-x-auto lg:flex-col lg:overflow-x-hidden">
                    {pages.map(renderItem)}
                  </ul>
                </div>
              </div>
            </nav>
          )}
        </div>

        <div className="relative z-40 lg:order-3 lg:col-start-3">
          <aside
            aria-label="Araçlar"
            className="tool-rail lg:absolute lg:right-0 lg:top-0"
          >
            <div className="hidden flex-col items-end gap-2 lg:flex">
              <button
                type="button"
                onClick={() => open(null)}
                aria-label="Ana sayfa"
                title="Ana sayfa"
                className="rail-brand"
              >
                <LogoMark className="h-7 w-7" />
              </button>
              <label
                className="rail-action rail-action-primary"
                title="Fotoğraf ekle"
              >
                <Icon name="image" />
                <span className="rail-action-label">Fotoğraf ekle</span>
                {photoInput}
              </label>
              <button
                type="button"
                onClick={addText}
                className="rail-action"
                title="Yazılı not ekle"
              >
                <Icon name="text" />
                <span className="rail-action-label">Yazılı not ekle</span>
              </button>
              <ThemeToggle
                className="rail-action"
                labelClassName="rail-action-label"
              />
              {user && (
                <button
                  type="button"
                  onClick={() => void signOutAndLeave()}
                  className="rail-action"
                  title="Çıkış yap"
                >
                  <Icon name="logout" />
                  <span className="rail-action-label">Çıkış yap</span>
                </button>
              )}
            </div>

            <div className="box flex flex-col lg:hidden">
              <div className="flex items-center gap-3 border-b border-[var(--line)] p-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center">
                  <LogoMark className="h-7 w-7" />
                </span>
                <div className="leading-tight">
                  <h1 className="font-sans text-xl font-semibold lowercase tracking-tight">
                    Fotonote
                  </h1>
                  <p className="text-xs text-[var(--muted)]">
                    tam noktasına not düş
                  </p>
                </div>
              </div>
              <div className="box-head">
                <span>Araçlar</span>
              </div>
              <div className="flex flex-col gap-2 p-3">
                <label className="btn btn-primary">
                  + Fotoğraf
                  {photoInput}
                </label>
                <button type="button" onClick={addText} className="btn">
                  + Yazılı not
                </button>
                <ThemeToggle />
                {user && (
                  <button
                    type="button"
                    onClick={() => void signOutAndLeave()}
                    className="btn"
                  >
                    Çıkış yap
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>

        <section className="flex min-h-0 min-w-0 flex-col lg:order-2 lg:col-start-2">
          {!current ? (
            <div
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
              className={`flex min-h-[20rem] flex-1 flex-col gap-8 overflow-y-auto rounded-lg border border-dashed p-6 transition ${
                dragging
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--line-strong)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-4">
                <label className="btn btn-primary h-12 cursor-pointer px-5">
                  <Icon name="image" />
                  Fotoğraf ekle
                  {photoInput}
                </label>
                <button
                  type="button"
                  onClick={addText}
                  className="btn h-12 px-5"
                >
                  <Icon name="text" />
                  Yazılı not ekle
                </button>
              </div>

              <section aria-label="Albüm" className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-sans text-xs font-semibold tracking-wide text-[var(--muted)]">
                    Albüm · {pages.length}
                  </h2>
                  <button
                    type="button"
                    onClick={addGroup}
                    className="btn h-9 px-3"
                    title="Albüm ekle"
                  >
                    <Icon name="plus" />
                    Albüm
                  </button>
                </div>
                {sections.map((sec) => {
                  if (
                    sec.id === null &&
                    groups.length > 0 &&
                    sec.items.length === 0
                  )
                    return null;
                  if (sec.id === null && sec.items.length === 0) return null;
                  const key = sec.id ?? "none";
                  const isCollapsed = collapsed.has(key);
                  return (
                    <section
                      key={key}
                      data-collapsed={isCollapsed}
                      className="group-section flex flex-col"
                    >
                      {groups.length > 0 && (
                        <div className="group-heading">
                          <button
                            type="button"
                            onClick={() => toggleSection(key)}
                            aria-expanded={!isCollapsed}
                            title={isCollapsed ? "Aç" : "Kapat"}
                            className="group-toggle"
                          >
                            <Icon
                              name="chevron"
                              className="group-chevron h-4 w-4"
                            />
                            <span className="truncate">
                              {sec.name} · {sec.items.length}
                            </span>
                          </button>
                          {sec.id && (
                            <span className="group-heading-actions">
                              <button
                                type="button"
                                onClick={() => renameGroup(sec.id!, sec.name)}
                                aria-label="Albümü yeniden adlandır"
                                title="Albümü yeniden adlandır"
                                className="group-action"
                              >
                                <Icon name="edit" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteGroup(sec.id!, sec.name)}
                                aria-label="Albümü sil"
                                title="Albümü sil"
                                className="group-action group-action-danger"
                              >
                                <Icon name="trash" />
                              </button>
                            </span>
                          )}
                        </div>
                      )}
                      <div className="group-body" inert={isCollapsed}>
                        <ul className="grid grid-cols-2 gap-4 pt-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                          {sec.items.map(renderItem)}
                          {sec.items.length === 0 && (
                            <li className="col-span-full rounded-lg border border-dashed border-[var(--line-strong)] p-3 text-center text-xs text-[var(--muted)]">
                              Boş albüm. Bir sayfayı açıp alttaki albüm
                              butonundan buraya taşı.
                            </li>
                          )}
                        </ul>
                      </div>
                    </section>
                  );
                })}
              </section>
            </div>
          ) : current.kind === "photo" ? (
            <PhotoPageView
              key={current.id}
              page={current}
              groups={groups}
              showPreviews={store.showPreviews}
              onTogglePreviews={() =>
                setStore((s) => ({ ...s, showPreviews: !s.showPreviews }))
              }
              onChange={updatePage}
              onDelete={() => deletePage(current.id)}
              onClose={() => open(null)}
            />
          ) : (
            <TextPageView
              key={current.id}
              page={current}
              groups={groups}
              onChange={updatePage}
              onDelete={() => deletePage(current.id)}
              onClose={() => open(null)}
            />
          )}
        </section>
      </div>
    </div>
  );
}
