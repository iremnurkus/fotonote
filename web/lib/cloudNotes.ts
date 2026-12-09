import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { emptyStore, fitDataUrl, type Page, type PhotoPage, type Store, type TextPage } from "./notes";

// Fotoğraflar Firebase Storage yerine Firestore'da, her biri ayrı bir belgede
// (users/{uid}/notebook/data/photos/{pageId}) data URL olarak saklanır.
// Firestore belgeleri en fazla 1 MiB olabildiği için fotoğraf gerekirse küçültülür.
const MAX_PHOTO_CHARS = 900_000;

type StoredPhotoPage = Omit<PhotoPage, "src"> & { storagePath: string };
type StoredPage = StoredPhotoPage | TextPage;
type NotebookMetadata = Omit<Store, "pages">;

function getDb(uid: string) {
  if (!db || auth?.currentUser?.uid !== uid) {
    throw new Error("Hesap doğrulanamadı veya Firebase yapılandırması eksik.");
  }
  return db;
}

function photoPath(uid: string, pageId: string): string {
  return `users/${uid}/notebook/data/photos/${pageId}`;
}

function metadataFor(store: Store): NotebookMetadata {
  return {
    workspaces: store.workspaces,
    activeWorkspaceId: store.activeWorkspaceId,
    groups: store.groups,
    activeId: store.activeId,
    showPreviews: store.showPreviews,
  };
}

export async function loadUserStore(uid: string): Promise<Store | null> {
  const db = getDb(uid);
  const metadataRef = doc(db, "users", uid, "notebook", "data");
  const pagesRef = collection(db, "users", uid, "notebook", "data", "pages");
  const [metadataSnapshot, pagesSnapshot] = await Promise.all([
    getDoc(metadataRef),
    getDocs(pagesRef),
  ]);

  if (!metadataSnapshot.exists() && pagesSnapshot.empty) return null;

  const metadata = metadataSnapshot.data() as Partial<NotebookMetadata> | undefined;
  const pages = await Promise.all(
    pagesSnapshot.docs.map(async (snapshot): Promise<Page | null> => {
      const page = snapshot.data() as StoredPage;
      if (page.id !== snapshot.id || (page.kind !== "photo" && page.kind !== "text")) {
        throw new Error("Bulut defterinde geçersiz bir sayfa bulundu.");
      }
      if (page.kind === "text") return page;

      const path = photoPath(uid, page.id);
      const photo = await getDoc(doc(db, path));
      const src = photo.data()?.src;
      // Fotoğrafı eksik sayfa (ör. eski Storage denemesinden kalan) atlanır.
      if (typeof src !== "string" || !src.startsWith("data:image/")) return null;
      return { ...page, storagePath: path, src };
    }),
  );

  return {
    ...emptyStore,
    ...metadata,
    pages: pages.filter((page): page is Page => page !== null),
  };
}

export async function saveUserStore(
  uid: string,
  store: Store,
): Promise<{ store: Store; cleanupPending: boolean }> {
  const db = getDb(uid);
  const metadataRef = doc(db, "users", uid, "notebook", "data");
  const pagesRef = collection(db, "users", uid, "notebook", "data", "pages");
  const photosRef = collection(db, "users", uid, "notebook", "data", "photos");
  const previousPages = await getDocs(pagesRef);
  const pageIds = new Set(store.pages.map((page) => page.id));

  const savedPages = await Promise.all(
    store.pages.map(async (page): Promise<StoredPage> => {
      if (page.kind === "text") return page;

      const path = photoPath(uid, page.id);
      if (page.storagePath !== path) {
        const src = await fitDataUrl(page.src, MAX_PHOTO_CHARS);
        await setDoc(doc(photosRef, page.id), { src });
      }
      return {
        id: page.id,
        workspaceId: page.workspaceId,
        groupId: page.groupId,
        kind: "photo",
        title: page.title,
        pins: page.pins,
        storagePath: path,
      };
    }),
  );

  const removed = previousPages.docs.filter((snapshot) => !pageIds.has(snapshot.id));
  await Promise.all([
    setDoc(metadataRef, metadataFor(store)),
    ...savedPages.map((page) => setDoc(doc(pagesRef, page.id), page)),
    ...removed.map((snapshot) => deleteDoc(snapshot.ref)),
  ]);

  // Silinen sayfaların fotoğraf belgeleri; başarısız olursa sonraki kayıtta yeniden denenir.
  const cleanup = await Promise.allSettled(
    removed.map((snapshot) => deleteDoc(doc(photosRef, snapshot.id))),
  );

  const savedStore: Store = {
    ...store,
    pages: store.pages.map((page) =>
      page.kind === "photo" ? { ...page, storagePath: photoPath(uid, page.id) } : page,
    ),
  };

  return {
    store: savedStore,
    cleanupPending: cleanup.some((result) => result.status === "rejected"),
  };
}
