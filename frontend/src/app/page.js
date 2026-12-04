// src/app/page.js
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
  useAuth,
  useUser,
} from "@clerk/nextjs";
import { MEDIA_ITEMS } from "@/data/mediaData";
import Navbar from "@/components/Navbar";
import HeroSpotlight from "@/components/HeroSpotlight";
import MediaCatalog from "@/components/MediaCatalog";
import ContinueWatching from "@/components/ContinueWatching";
import EpisodeTracker from "@/components/EpisodeTracker";
import WatchlistVault from "@/components/WatchlistVault";
import DetailTrailerModal from "@/components/DetailTrailerModal";
import CustomMediaModal from "@/components/CustomMediaModal";
import { useTranslation } from "@/components/LanguageProvider";
import { localizeMediaItem } from "@/data/mediaTranslations";
import { requestLibrary, getCustomMedia } from "@/lib/libraryApi";

// ============================================================================
// 1. ТУСЛАХ ФУНКЦҮҮД (Анхны өгөгдөл бэлдэх ба LocalStorage удирдах)
// ============================================================================

const getInitialProgress = () =>
  Object.fromEntries(
    MEDIA_ITEMS.map((item) => [item.id, item.defaultProgress || 0])
  );

const getInitialEpisodes = () =>
  Object.fromEntries(
    MEDIA_ITEMS.filter((item) => item.type === "TV Show" && item.defaultEpisode)
      .map((item) => [
        item.id,
        {
          season: item.defaultEpisode.season,
          episode: item.defaultEpisode.episode,
        },
      ])
  );

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Хөтөч санах ой руу бичих боломжгүй үед алдааг алгасна
  }
}

function getCachedLibrary(storageKeys, isSignedIn) {
  const savedWatchlist = readStorage(storageKeys.watchlist, null);
  const savedProgress = readStorage(storageKeys.progress, null);
  const savedEpisodes = readStorage(storageKeys.episodes, null);

  return {
    watchlistIds: Array.isArray(savedWatchlist)
      ? savedWatchlist
      : isSignedIn
        ? []
        : ["cnm-01", "cnm-02"],
    progressMap:
      savedProgress && typeof savedProgress === "object"
        ? { ...getInitialProgress(), ...savedProgress }
        : getInitialProgress(),
    episodeMap:
      savedEpisodes && typeof savedEpisodes === "object"
        ? { ...getInitialEpisodes(), ...savedEpisodes }
        : getInitialEpisodes(),
  };
}

function applyLibraryMutation(library, mutation) {
  if (mutation.kind === "watchlist") {
    return {
      ...library,
      watchlistIds: mutation.saved
        ? [...new Set([...library.watchlistIds, mutation.mediaId])]
        : library.watchlistIds.filter((id) => id !== mutation.mediaId),
    };
  }
  if (mutation.kind === "clearWatchlist") {
    return { ...library, watchlistIds: [] };
  }
  if (mutation.kind === "progress") {
    return {
      ...library,
      progressMap: {
        ...library.progressMap,
        [mutation.mediaId]: mutation.progress,
      },
    };
  }
  return {
    ...library,
    episodeMap: {
      ...library.episodeMap,
      [mutation.mediaId]: {
        season: mutation.season,
        episode: mutation.episode,
      },
    },
  };
}

// ============================================================================
// 2. ҮНДСЭН ХУУДАС
// ============================================================================

export default function CinemoraHomePage() {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const { language, t } = useTranslation();

  // Хайлт болон шүүлтүүрийн төлөвүүд
  const [searchQuery, setSearchQuery] = useState("");
  const [activeType, setActiveType] = useState("All");
  const [activeGenre, setActiveGenre] = useState("All");
  const [sortBy, setSortBy] = useState("rating");
  const [heroIndex, setHeroIndex] = useState(0);

  // Хэрэглэгчийн хадгалсан өгөгдлүүд
  const [watchlistIds, setWatchlistIds] = useState(["cnm-01", "cnm-02"]);
  const [progressMap, setProgressMap] = useState(getInitialProgress);
  const [episodeMap, setEpisodeMap] = useState(getInitialEpisodes);

  // Цонх (Modal) болон ачааллын төлөв
  const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
  const [isCustomMediaOpen, setIsCustomMediaOpen] = useState(false);
  const [modalState, setModalState] = useState({ item: null, showTrailer: false });
  const [isHydrated, setIsHydrated] = useState(false);
  const [libraryStatus, setLibraryStatus] = useState("idle");
  const [hasLibraryError, setHasLibraryError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [customMediaItems, setCustomMediaItems] = useState([]);
  const remoteReadyRef = useRef(false);
  const pendingMutationsRef = useRef([]);
  const writeQueueRef = useRef(Promise.resolve());
  const activeUserIdRef = useRef(user?.id);
  const libraryOwnerRef = useRef(user?.id ?? null);
  activeUserIdRef.current = user?.id;

  // Нэвтэрсэн хэрэглэгч бүрт тусдаа, зочинд "guest_v1" түлхүүр үүсгэнэ
  const storageKeys = useMemo(() => {
    const suffix = user?.id ? `user_${user.id}` : "guest_v1";
    return {
      watchlist: `cinemora_watchlist_${suffix}`,
      progress: `cinemora_progress_${suffix}`,
      episodes: `cinemora_episodes_${suffix}`,
    };
  }, [user?.id]);

  // Load the signed-in user's library from MongoDB; guests keep their local library.
  useEffect(() => {
    if (!isLoaded) return;
    const currentOwnerId = user?.id ?? null;
    if (libraryOwnerRef.current !== currentOwnerId) {
      pendingMutationsRef.current = [];
      remoteReadyRef.current = false;
      libraryOwnerRef.current = currentOwnerId;
    }
    setIsHydrated(false);
    let cancelled = false;
    const cachedLibrary = getCachedLibrary(storageKeys, Boolean(user?.id));

    function applyCachedLibrary(library = cachedLibrary) {
      setWatchlistIds(library.watchlistIds);
      setProgressMap(library.progressMap);
      setEpisodeMap(library.episodeMap);
      setIsHydrated(true);
    }

    if (!user?.id) {
      remoteReadyRef.current = false;
      pendingMutationsRef.current = [];
      setLibraryStatus("local");
      setHasLibraryError(false);
      applyCachedLibrary();
      return () => {
        cancelled = true;
      };
    }

    remoteReadyRef.current = false;
    setLibraryStatus("loading");

    async function loadLibrary() {
      try {
        const remoteLibrary = await requestLibrary("", () => getTokenRef.current());
        if (cancelled) return;

        const remoteData = remoteLibrary.exists
          ? {
              watchlistIds: remoteLibrary.watchlistIds,
              progressMap: {
                ...getInitialProgress(),
                ...remoteLibrary.progressMap,
              },
              episodeMap: {
                ...getInitialEpisodes(),
                ...remoteLibrary.episodeMap,
              },
            }
          : cachedLibrary;
        const pending = pendingMutationsRef.current;
        const mergedLibrary = pending.reduce(applyLibraryMutation, remoteData);

        setWatchlistIds(mergedLibrary.watchlistIds);
        setProgressMap(mergedLibrary.progressMap);
        setEpisodeMap(mergedLibrary.episodeMap);
        setIsHydrated(true);
        setLibraryStatus("ready");
        setHasLibraryError(false);
        remoteReadyRef.current = true;
        pendingMutationsRef.current = [];
        pending.forEach(sendRemoteMutation);
      } catch (error) {
        if (cancelled) return;
        console.error("Unable to load the signed-in user's library.", error);
        remoteReadyRef.current = false;
        setLibraryStatus("error");
        setHasLibraryError(true);
        applyCachedLibrary(
          pendingMutationsRef.current.reduce(applyLibraryMutation, cachedLibrary)
        );
      }
    }

    void loadLibrary();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, loadAttempt, storageKeys, user?.id]);

  // --- Өөрчлөлт гарах бүрт LocalStorage руу автоматаар хадгалах ---
  useEffect(() => {
    if (isHydrated) writeStorage(storageKeys.watchlist, watchlistIds);
  }, [watchlistIds, isHydrated, storageKeys.watchlist]);

  useEffect(() => {
    if (isHydrated) writeStorage(storageKeys.progress, progressMap);
  }, [progressMap, isHydrated, storageKeys.progress]);

  useEffect(() => {
    if (isHydrated) writeStorage(storageKeys.episodes, episodeMap);
  }, [episodeMap, isHydrated, storageKeys.episodes]);

  function sendRemoteMutation(mutation) {
    const ownerId = user?.id;
    const paths = {
      watchlist: {
        path: "/watchlist",
        method: "PATCH",
        body: { mediaId: mutation.mediaId, saved: mutation.saved },
      },
      clearWatchlist: { path: "/watchlist", method: "DELETE" },
      progress: {
        path: `/progress/${encodeURIComponent(mutation.mediaId)}`,
        method: "PATCH",
        body: { progress: mutation.progress },
      },
      episode: {
        path: `/episodes/${encodeURIComponent(mutation.mediaId)}`,
        method: "PATCH",
        body: { season: mutation.season, episode: mutation.episode },
      },
    };
    const request = paths[mutation.kind];

    writeQueueRef.current = writeQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (activeUserIdRef.current !== ownerId) return;
        if (!remoteReadyRef.current) {
          pendingMutationsRef.current.push(mutation);
          return;
        }
        await requestLibrary(request.path, () => getTokenRef.current(), {
          method: request.method,
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
        });
        setHasLibraryError(false);
      })
      .catch((error) => {
        console.error("Unable to save a library change.", error);
        remoteReadyRef.current = false;
        pendingMutationsRef.current.push(mutation);
        setHasLibraryError(true);
      });
  }

  function queueLibraryMutation(mutation) {
    if (!user?.id) return;
    if (remoteReadyRef.current) {
      sendRemoteMutation(mutation);
    } else {
      pendingMutationsRef.current.push(mutation);
    }
  }

  // Load custom media items for signed-in users
  const loadCustomMedia = async () => {
    if (!user?.id) return;
    try {
      const data = await getCustomMedia(() => getTokenRef.current());
      setCustomMediaItems(data || []);
    } catch (error) {
      console.error("Failed to load custom media:", error);
    }
  };

  const handleLibraryChange = () => {
    loadCustomMedia();
  };

  // Load custom media when user signs in
  useEffect(() => {
    if (user?.id) {
      loadCustomMedia();
    } else {
      setCustomMediaItems([]);
    }
  }, [user?.id]);

  // --- Харуулах жагсаалтуудыг бэлдэх ---
  const featuredItems = useMemo(() => {
    const localized = MEDIA_ITEMS.map((item) => localizeMediaItem(item, language));
    const picked = localized.filter((item) => item.featured);
    return picked.length > 0 ? picked : localized.slice(0, 2);
  }, [language]);

  const localizedItems = useMemo(
    () => MEDIA_ITEMS.map((item) => localizeMediaItem(item, language)),
    [language]
  );

  // Combine default items with custom media items for catalog
  const allItems = useMemo(() => {
    const customLocalized = customMediaItems.map((item) => ({
      ...item,
      id: `custom-${item.id}`,
      // Ensure all required fields exist
      poster: item.poster || item.backdrop || "https://images.alphacoders.com/135/1354199.jpeg",
      backdrop: item.backdrop || item.poster || "https://images.alphacoders.com/135/1354199.jpeg",
      genres: item.genres || [],
      featured: false,
      accentGradient: "from-zinc-700/35 via-zinc-900/75 to-obsidian",
      badge: "CUSTOM",
      tagline: item.tagline || "",
      synopsis: item.synopsis || "",
      cast: item.cast || [],
      trailerEmbedUrl: "",
      trailerWatchUrl: "https://www.youtube.com",
      duration: item.duration || "",
      defaultProgress: 0,
      defaultEpisode: null,
    }));
    return [...localizedItems, ...customLocalized];
  }, [localizedItems, customMediaItems]);

  const tvShows = useMemo(
    () => allItems.filter((item) => item.type === "TV Show"),
    [allItems]
  );

  const savedItems = useMemo(
    () => allItems.filter((item) => watchlistIds.includes(item.id)),
    [allItems, watchlistIds]
  );

  // Хайлт, төрөл, жанраар шүүж эрэмбэлнэ
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return allItems.filter((item) => {
      const matchesType = activeType === "All" || item.type === activeType;
      const matchesGenre = activeGenre === "All" || item.genres.includes(activeGenre);
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.tagline?.toLowerCase().includes(q) ||
        item.genres.some((g) =>
          `${g} ${t(`genre.${g.toLowerCase().replace(/[^a-z]+/g, "-")}`)}`
            .toLowerCase()
            .includes(q)
        ) ||
        item.cast.some((c) => c.toLowerCase().includes(q));

      return matchesType && matchesGenre && matchesSearch;
    }).sort((a, b) => {
      if (sortBy === "year") return b.year - a.year;
      if (sortBy === "title") {
        return a.title.localeCompare(b.title, language === "mn" ? "mn" : "en");
      }
      return b.rating - a.rating;
    });
  }, [allItems, searchQuery, activeType, activeGenre, sortBy, language, t]);

  // --- Үйлдэл удирдах функцүүд ---
  const openModal = (item, showTrailer = false) =>
    setModalState({ item, showTrailer });
  const closeModal = () => setModalState({ item: null, showTrailer: false });

  function handleToggleWatchlist(id) {
    const saved = !watchlistIds.includes(id);
    setWatchlistIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
    queueLibraryMutation({ kind: "watchlist", mediaId: id, saved });
  }

  function handleUpdateProgress(id, nextProgress) {
    const clamped = Math.min(100, Math.max(0, Number(nextProgress) || 0));
    setProgressMap((prev) => ({ ...prev, [id]: clamped }));
    queueLibraryMutation({ kind: "progress", mediaId: id, progress: clamped });
  }

  function handleQuickStartWatch(item) {
    if (!progressMap[item.id]) handleUpdateProgress(item.id, 15);
    openModal(item, true);
  }

  // Сонгосон ангиар үзэлтийн хувийг тооцоолж шинэчилнэ
  function handleChangeEpisode(showId, season, episode, meta) {
    setEpisodeMap((prev) => ({ ...prev, [showId]: { season, episode } }));
    queueLibraryMutation({
      kind: "episode",
      mediaId: showId,
      season,
      episode,
    });

    const total = meta.totalSeasons * meta.episodesPerSeason;
    const done = Math.min(total, (season - 1) * meta.episodesPerSeason + episode);
    const percent = Math.min(100, Math.max(10, Math.round((done / total) * 100)));
    handleUpdateProgress(showId, percent);
  }

  // Улирлын сүүлийн анги дуусвал дараагийн улирлын 1-р анги руу шилжинэ
  function handleMarkNextEpisode(showId, meta) {
    const current = episodeMap[showId] || {
      season: meta.season || 1,
      episode: meta.episode || 1,
    };

    let nextSeason = current.season;
    let nextEpisode = current.episode + 1;

    if (nextEpisode > meta.episodesPerSeason) {
      if (nextSeason < meta.totalSeasons) {
        nextSeason += 1;
        nextEpisode = 1;
      } else {
        nextEpisode = meta.episodesPerSeason;
      }
    }

    handleChangeEpisode(showId, nextSeason, nextEpisode, meta);
  }

  function handleResetFilters() {
    setActiveType("All");
    setActiveGenre("All");
    setSortBy("rating");
    setSearchQuery("");
  }

  function handleClearWatchlist() {
    setWatchlistIds([]);
    queueLibraryMutation({ kind: "clearWatchlist" });
  }

  const activeModalItem = modalState.item
    ? allItems.find((m) => m.id === modalState.item.id) || modalState.item
    : null;

  // --- Дэлгэцийн харагдац ---
  return (
    <div className="app-shell min-h-screen bg-bg-dark text-slate-100 transition-colors duration-300">
      <AuthBar
        user={user}
        libraryStatus={libraryStatus}
        hasLibraryError={hasLibraryError}
        onRetryLibrary={() => setLoadAttempt((attempt) => attempt + 1)}
      />

      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeType={activeType}
        onTypeChange={setActiveType}
        watchlistCount={watchlistIds.length}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenCustomMedia={() => setIsCustomMediaOpen(true)}
      />

      <main>
        <HeroSpotlight
          featuredItems={featuredItems}
          activeIndex={heroIndex}
          onSelectIndex={setHeroIndex}
          watchlistIds={watchlistIds}
          onToggleWatchlist={handleToggleWatchlist}
          onOpenDetail={openModal}
        />

        <MediaCatalog
          items={filteredItems}
          totalCount={allItems.length}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeType={activeType}
          onTypeChange={setActiveType}
          activeGenre={activeGenre}
          onGenreChange={setActiveGenre}
          sortBy={sortBy}
          onSortChange={setSortBy}
          progressMap={progressMap}
          watchlistIds={watchlistIds}
          onToggleWatchlist={handleToggleWatchlist}
          onOpenDetail={openModal}
          onQuickStartWatch={handleQuickStartWatch}
          onResetFilters={handleResetFilters}
        />

        <ContinueWatching
          items={MEDIA_ITEMS}
          progressMap={progressMap}
          onUpdateProgress={handleUpdateProgress}
          onOpenDetail={openModal}
        />

        <EpisodeTracker
          shows={tvShows}
          episodeMap={episodeMap}
          onChangeEpisode={handleChangeEpisode}
          onMarkNextEpisode={handleMarkNextEpisode}
        />
      </main>

      <Footer />

      {/* Миний жагсаалт болон Дэлгэрэнгүй/Трейлер цонх */}
      <WatchlistVault
        isOpen={isWatchlistOpen}
        onClose={() => setIsWatchlistOpen(false)}
        savedItems={savedItems}
        onRemoveFromWatchlist={handleToggleWatchlist}
        onClearWatchlist={handleClearWatchlist}
        onOpenDetail={openModal}
      />

      <DetailTrailerModal
        key={
          activeModalItem
            ? `${activeModalItem.id}-${modalState.showTrailer}`
            : "closed"
        }
        item={activeModalItem}
        initialShowTrailer={modalState.showTrailer}
        progress={activeModalItem ? progressMap[activeModalItem.id] || 0 : 0}
        isInWatchlist={
          activeModalItem ? watchlistIds.includes(activeModalItem.id) : false
        }
        onClose={closeModal}
        onToggleWatchlist={handleToggleWatchlist}
        onUpdateProgress={handleUpdateProgress}
      />

      {/* Custom Media Modal */}
      <CustomMediaModal
        isOpen={isCustomMediaOpen}
        onClose={() => setIsCustomMediaOpen(false)}
        getToken={() => getTokenRef.current()}
        onLibraryChange={handleLibraryChange}
      />
    </div>
  );
}

// ============================================================================
// 3. ЖИЖИГ ТУСЛАХ КОМПОНЕНТУУД (Гол кодыг цэвэрхэн байлгах зорилготой)
// ============================================================================

function AuthBar({ user, libraryStatus, hasLibraryError, onRetryLibrary }) {
  const { t } = useTranslation();
  const userName =
    user?.fullName ||
    user?.firstName ||
    user?.primaryEmailAddress?.emailAddress ||
    t("auth.account");

  return (
    <div className="border-b border-white/10 bg-surface-dark">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <p className="text-xs text-slate-300">
          <Show when="signed-in">
            {t("auth.signedIn")}{" "}
            <span className="font-semibold text-white">{userName}</span>
          </Show>
          <Show when="signed-out">
            {t("auth.signedOut")}
          </Show>
          <Show when="signed-in">
            {libraryStatus === "loading" && (
              <span className="ml-2 text-slate-400" role="status">
                {t("api.syncing")}
              </span>
            )}
            {hasLibraryError && (
              <span className="ml-2 inline-flex items-center gap-1.5 text-rose-300" role="alert">
                {t("api.error")}
                <button
                  type="button"
                  onClick={onRetryLibrary}
                  className="font-semibold underline underline-offset-2 hover:text-rose-200"
                >
                  {t("api.retry")}
                </button>
              </span>
            )}
          </Show>
        </p>

        <div className="flex items-center gap-2.5">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button
                type="button"
                className="btn-secondary-dark rounded-lg px-3.5 py-1.5 text-xs transition"
              >
                {t("auth.signIn")}
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button
                type="button"
                className="btn-primary-rose rounded-lg px-3.5 py-1.5 text-xs transition"
              >
                {t("auth.signUp")}
              </button>
            </SignUpButton>
          </Show>

          <Show when="signed-in">
            <UserButton afterSignOutUrl="/" />
          </Show>
        </div>
      </div>
    </div>
  );
}

function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-white/8 bg-surface-dark py-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-300 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="font-extrabold tracking-[0.2em] text-white">
            CINEMORA
          </span>
          <span>•</span>
          <span>{t("footer.tagline")}</span>
        </div>
        <p>{t("footer.storage")}</p>
      </div>
    </footer>
  );
}
