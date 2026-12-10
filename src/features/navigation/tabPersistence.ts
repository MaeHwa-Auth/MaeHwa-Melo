import type { AppPage } from "../../types";

export type LibraryFilter = "all" | "local" | "spotify";

export interface SavedTabState {
  page: "home" | "library" | "settings";
  filter: LibraryFilter;
  favoritesOnly: boolean;
  selectedPlaylistId: string | null;
  scrollTop: number;
}

const STORAGE_KEY = "maehwa.current-tab.v1";

const DEFAULT_STATE: SavedTabState = {
  page: "home",
  filter: "all",
  favoritesOnly: false,
  selectedPlaylistId: null,
  scrollTop: 0,
};

export function readSavedTabState(): SavedTabState {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<SavedTabState> | null;
    if (!value) return { ...DEFAULT_STATE };
    const page = value.page === "library" || value.page === "settings" ? value.page : "home";
    const filter = value.filter === "local" || value.filter === "spotify" ? value.filter : "all";
    return {
      page,
      filter,
      favoritesOnly: value.favoritesOnly === true,
      selectedPlaylistId: typeof value.selectedPlaylistId === "string" ? value.selectedPlaylistId : null,
      scrollTop: Number.isFinite(value.scrollTop) ? Math.max(0, Number(value.scrollTop)) : 0,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function persistTabState(state: SavedTabState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep navigation usable if storage is unavailable.
  }
}

export function restorablePage(page: AppPage, albumReturnPage: AppPage, artistReturnPage: AppPage): SavedTabState["page"] {
  const candidate = page === "album" ? albumReturnPage : page === "artist" ? artistReturnPage : page;
  return candidate === "library" || candidate === "settings" ? candidate : "home";
}
