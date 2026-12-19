import type { SpotifyAlbumDetails, SpotifyArtistProfile } from "../../services/spotify";
import type { Track } from "../../types";
import { esc, safeUrl } from "../../utils/format";
import { renderAlbumGrid, renderTrackTable } from "../library/renderers";
import { renderLibraryPage } from "../library/page";
import { renderLibraryToolbar as renderLibraryToolbarMarkup } from "../library/controls";
import { albumGroupingKey } from "../library/albumGrouping";
import { resolveRecentTracks } from "../library/recentTracks";
import { artistLabel, artMarkup } from "../library/trackPresentation";
import { albumPlaybackStatus } from "../library/renderers";
import { icon } from "../../ui/icons";
import { readPersonalizationPreferences } from "../../services/personalization";
import { renderAlbumPage, renderEmpty, renderHomePage, renderPlaylistHeader, renderSettingsPage } from "./renderers";
import type { LibrarySortMode } from "../library/controls";

type Page = import("../../types").AppPage;
type Filter = "all" | "local" | "spotify";

interface PageRendererOptions {
  profileActivityExpanded: () => boolean;
  profileActivity: () => { items: { track: Track; playedAt: string }[]; state: "idle" | "loading" | "ready" | "error" };
  profileTopItems: () => { shortArtists: import("../../services/spotify").SpotifyTopArtist[]; shortTracks: Track[]; mediumArtists: import("../../services/spotify").SpotifyTopArtist[]; longArtists: import("../../services/spotify").SpotifyTopArtist[]; loading: boolean; error: string };
  spotifyUser: () => import("../../services/spotify").SpotifyCurrentUser | null;
  page: () => Page;
  artist: () => string;
  artistProfile: () => SpotifyArtistProfile | null;
  artistProfileLoading: () => boolean;
  artistProfileError: () => string;
  album: () => SpotifyAlbumDetails | null;
  albumQuery: () => string;
  libraryQuery: () => string;
  libraryView: () => "tracks" | "albums";
  sortMode: () => LibrarySortMode;
  sortOpen: () => boolean;
  current: () => Track | null;
  snapshot: () => { playing: boolean };
  tracks: () => Track[];
  favoriteIds: () => string[];
  recentIds: () => string[];
  folders: () => string[];
  filter: () => Filter;
  selectedPlaylistId: () => string | null;
  selectedPlaylistTracks: () => Track[];
  favoritesOnly: () => boolean;
  playlists: () => { id: string; name: string; description?: string; owner?: { display_name?: string }; images?: { url: string }[]; tracks?: { total?: number }; public?: boolean | null }[];
  sortLibraryTracks: (items: Track[], enabled: boolean) => Track[];
  activeTracks: () => Track[];
  spotifyConnected: () => boolean;
  spotifyReady: () => boolean;
  icon: (name: string) => string;
}

export function createPageRenderer(options: PageRendererOptions) {
  const trackOptions = (compact = false) => ({ compact, currentTrackId: options.current()?.id, playing: options.snapshot().playing, favoriteIds: options.favoriteIds(), artMarkup, artistLabel, icon: options.icon });
  const albumOptions = () => ({ current: options.current(), playing: options.snapshot().playing, albumGroupingKey, albumPlaybackStatus: (playing: boolean) => albumPlaybackStatus(playing, options.icon), artMarkup, artistLabel, icon: options.icon });
  const renderToolbar = (placeholder: string, inputId: string, showSort: boolean) => renderLibraryToolbarMarkup({ placeholder, inputId, value: inputId === "album-search" ? options.albumQuery() : "", showSort, sortMode: options.sortMode(), sortOpen: options.sortOpen(), view: options.libraryView(), icon: options.icon });
  const renderEmptyState = (message = "아직 등록된 음악이 없습니다.", showFolderAction = true, heading = "라이브러리가 비어 있습니다") => renderEmpty(message, showFolderAction, heading, options.icon);
  const renderHeader = (cover: string, eyebrow: string, title: string, metadata: string, description = "", titleHref = "") => renderPlaylistHeader(cover, eyebrow, title, metadata, description, titleHref);
  const sortTracks = (items: Track[], enabled: boolean) => options.sortLibraryTracks(items, enabled);

  function renderAlbum(album: SpotifyAlbumDetails): string {
    return renderAlbumPage({ album, currentSource: options.current()?.source, query: options.albumQuery(), view: options.libraryView(), sortTracks, renderPlaylistHeader: renderHeader, renderToolbar, renderTrackTable: (items) => renderTrackTable(items, trackOptions()), renderAlbumGrid: (items) => renderAlbumGrid(items, albumOptions()), renderEmpty: renderEmptyState });
  }

  function renderLibrary(selection?: { filter: Filter; selectedPlaylistId: string | null; favoritesOnly: boolean }): string {
    const favoriteIds = options.favoriteIds();
    const filter = selection?.filter ?? options.filter();
    const selectedPlaylistId = selection ? selection.selectedPlaylistId : options.selectedPlaylistId();
    const selectedPlaylistTracks = selectedPlaylistId ? options.selectedPlaylistTracks() : [];
    const favoritesOnly = selection?.favoritesOnly ?? options.favoritesOnly();
    const tracks = options.tracks();
    const visibleTracks = favoritesOnly ? options.activeTracks() : selectedPlaylistId ? selectedPlaylistTracks : filter === "all" ? tracks : tracks.filter((track) => track.source === filter);
    const albumCount = new Set(visibleTracks.map(albumGroupingKey)).size;
    const playlistCount = visibleTracks.length;
    let items = visibleTracks;
    const query = options.libraryQuery().trim();
    if (query) { const normalized = query.toLocaleLowerCase(); items = visibleTracks.filter((track) => `${track.title} ${track.artist} ${track.album}`.toLocaleLowerCase().includes(normalized)); }
    if (favoritesOnly) items = items.filter((track) => favoriteIds.includes(track.id));
    items = sortTracks(items, filter === "spotify");
    return renderLibraryPage({ visibleTracks, items, favoriteIds, playlistCount, albumCount, favoritesOnly, selectedPlaylistId, selectedPlaylistTracks, filter, view: options.libraryView(), current: options.current(), spotifyConnected: options.spotifyConnected(), playlists: options.playlists(), albumGroupingKey, renderPlaylistHeader: renderHeader, renderToolbar, renderTrackTable: (rows) => renderTrackTable(rows, trackOptions()), renderAlbumGrid: (rows) => renderAlbumGrid(rows, albumOptions()), renderEmpty: renderEmptyState, icon: options.icon });
  }

  function renderHome(): string {
    const list = resolveRecentTracks(options.recentIds(), options.tracks());
    return renderHomePage({ recentTracks: list, current: options.current(), playing: options.snapshot().playing, artMarkup, artistLabel, icon: options.icon, renderTrackTable: (items, compact) => renderTrackTable(items, trackOptions(compact)), renderEmpty: renderEmptyState });
  }

  function renderSettings(): string {
    const tracks = options.tracks();
    return renderSettingsPage({ spotifyReady: options.spotifyReady(), spotifyConnected: options.spotifyConnected(), folders: options.folders(), localTrackCount: tracks.filter((track) => track.source === "local").length, personalization: readPersonalizationPreferences(), icon: options.icon });
  }

  function renderArtist(): string {
    const artist = options.artist();
    const profile = options.artistProfile();
    if (options.artistProfileLoading()) return `<section class="artist-detail-page"><button class="text-button artist-page-back" data-artist-back>← 뒤로</button><div class="metadata-repair-state">Spotify 아티스트 프로필을 불러오는 중…</div></section>`;
    if (options.artistProfileError()) return `<section class="artist-detail-page"><button class="text-button artist-page-back" data-artist-back>← 뒤로</button><div class="metadata-repair-state">${esc(options.artistProfileError())}</div></section>`;
    if (!profile) return `<section class="artist-detail-page"><button class="text-button artist-page-back" data-artist-back>← 뒤로</button><div class="metadata-repair-state">Spotify 아티스트 프로필이 없습니다.</div></section>`;
    const profileLink = profile.spotifyUrl ? safeUrl(profile.spotifyUrl) : `https://open.spotify.com/artist/${encodeURIComponent(profile.id)}`;
    const image = profile.image ? `<button type="button" class="spotify-artist-image-enlarge" data-artist-image-enlarge data-cover-artwork="${esc(safeUrl(profile.image))}" data-cover-title="${esc(profile.name)}" aria-label="${esc(profile.name)} 프로필 사진 크게 보기"><img class="spotify-artist-image" src="${esc(safeUrl(profile.image))}" alt=""></button>` : `<div class="spotify-artist-image spotify-artist-image-empty">♪</div>`;
    const stats = [profile.followers === undefined ? "" : `팔로워 ${profile.followers.toLocaleString("ko-KR")}`, profile.popularity === undefined ? "" : `인기도 ${profile.popularity}`].filter(Boolean).join(" · ");
    const albumCards = profile.albums.map((album) => `<button type="button" class="spotify-artist-album" data-open-artist-album="${esc(album.id)}" aria-label="${esc(album.name)} 앨범 페이지 열기">${album.image ? `<img src="${esc(safeUrl(album.image))}" alt="">` : `<span class="spotify-artist-album-empty">♪</span>`}<b>${esc(album.name)}</b><small>${esc(album.releaseDate?.slice(0, 4) ?? "발매일 정보 없음")}${album.totalTracks ? ` · ${album.totalTracks}곡` : ""}</small></button>`).join("");
    return `<section class="artist-detail-page"><button class="text-button artist-page-back" data-artist-back>← 뒤로</button><header class="spotify-artist-header">${image}<div><span class="eyebrow">SPOTIFY 아티스트</span><h1><a class="spotify-artist-link" href="${esc(profileLink)}" target="_blank" rel="noopener noreferrer" title="Spotify에서 ${esc(profile.name || artist)} 보기">${esc(profile.name || artist)}</a></h1>${stats ? `<p>${esc(stats)}</p>` : ""}${profile.genres.length ? `<p class="spotify-artist-genres">${profile.genres.map(esc).join(" · ")}</p>` : ""}</div></header><section class="spotify-artist-releases"><div class="section-heading"><h2>앨범 및 싱글</h2><span>Spotify</span></div>${albumCards ? `<div class="spotify-artist-albums">${albumCards}</div>` : `<p class="queue-empty">표시할 발매 앨범이 없습니다.</p>`}</section></section>`;
  }

  function renderPage(): string {
    const page = options.page();
    const album = options.album();
    if (page === "profile") {
      const user = options.spotifyUser();
      const name = user?.display_name || user?.id || "사용자";
      const image = safeUrl(user?.images?.[0]?.url);
      const avatar = `${image ? `<img src="${esc(image)}" alt="">` : esc(name.slice(0, 1))}`;
      const imageControl = user ? `<button type="button" class="account-profile-image" data-open-user-spotify aria-label="Spotify 프로필 열기" title="Spotify 프로필 열기">${avatar}</button>` : `<div class="account-profile-image">${avatar}</div>`;
      const top = options.profileTopItems();
      const artistList = (items: typeof top.shortArtists) => items.map((artist, index) => `<li><button type="button" data-open-artist="${esc(artist.name)}" data-open-artist-id="${esc(artist.id)}"><span class="profile-rank">${index + 1}</span>${artist.image ? `<img src="${esc(safeUrl(artist.image))}" alt="">` : ""}<b>${esc(artist.name)}</b></button></li>`).join("");
      const trackList = top.shortTracks.map((track, index) => `<li><button type="button" data-profile-track="${index}" aria-label="${esc(track.title)} 재생"><span class="profile-rank">${index + 1}</span>${track.artwork ? `<img src="${esc(safeUrl(track.artwork))}" alt="">` : ""}<span><b>${esc(track.title)}</b><small>${esc(track.artist)}</small></span></button></li>`).join("");
      const topSection = (title: string, list: string) => `<section class="account-profile-card"><h2>${title}</h2>${list ? `<ol class="profile-top-list">${list}</ol>` : `<p>${top.loading ? "불러오는 중…" : esc(top.error || "표시할 항목이 없습니다.")}</p>`}</section>`;
      const rankings = user ? `<div class="profile-rankings">${topSection("최근 4주 인기 아티스트", artistList(top.shortArtists))}${topSection("최근 4주 인기 트랙", trackList)}${topSection("최근 6개월 인기 아티스트", artistList(top.mediumArtists))}${topSection("최근 1년 인기 아티스트", artistList(top.longArtists))}</div>` : "";
      const activity = options.profileActivity();
      const activityExpanded = options.profileActivityExpanded();
      const activityList = (activityExpanded ? activity.items : activity.items.slice(0, 5)).map(({ track, playedAt }, index) => {
        const date = new Date(playedAt);
        const time = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ko-KR");
        return `<li><button type="button" data-profile-activity="${index}">${track.artwork ? `<img src="${esc(safeUrl(track.artwork))}" alt="">` : ""}<span><b>${esc(track.title)}</b><small>${esc(track.artist)} · ${esc(time)}</small></span></button></li>`;
      }).join("");
      const activitySection = user ? `<section class="account-profile-card"><h2>최근 활동</h2>${activityList ? `<ol class="profile-top-list">${activityList}</ol>${activity.items.length > 5 ? `<button type="button" class="secondary-button profile-activity-toggle" data-profile-activity-toggle aria-expanded="${activityExpanded}">${activityExpanded ? "접기" : "더보기"}</button>` : ""}` : `<p>${activity.state === "loading" ? "불러오는 중…" : activity.state === "error" ? "최근 활동을 불러오지 못했습니다. Spotify 재연결 후 다시 시도해 주세요." : "최근 재생 기록이 없습니다."}</p>`}</section>` : "";
      return `<section class="account-profile-page"><div class="account-profile-hero">${imageControl}<div><span class="eyebrow">MAEHWA MELO · 사용자 프로필</span><h1>${esc(name)}</h1><p>${user ? "Spotify 계정 연결됨" : options.spotifyConnected() ? "Spotify 프로필을 불러올 수 없습니다." : "Spotify 계정이 연결되지 않았습니다."}</p></div></div>${activitySection}${rankings}</section>`;
    }
    if (page === "artist") return renderArtist();
    if (page === "album" && album) return renderAlbum(album);
    if (page === "settings") return renderSettings();
    if (page === "library") return renderLibrary();
    return renderHome();
  }

  return { renderPage, renderLibrary };
}
