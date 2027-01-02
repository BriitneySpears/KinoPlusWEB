package com.corpkn.kinoplustv.ui

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.KinoApi
import com.corpkn.kinoplustv.data.LocalStore
import com.corpkn.kinoplustv.data.SupabaseApi
import com.corpkn.kinoplustv.data.TV_GENRES
import com.corpkn.kinoplustv.data.TvProfileMode
import com.corpkn.kinoplustv.data.UserSession
import com.corpkn.kinoplustv.data.UserSubProfile
import com.corpkn.kinoplustv.data.WatchHistoryItem
import com.corpkn.kinoplustv.data.isKidsSafe
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private sealed interface TvRoute {
    data object Intro : TvRoute
    data object ProfilePicker : TvRoute
    data object Home : TvRoute
    data class Watch(
        val item: CatalogTitle,
        val initialSeason: Int? = null,
        val initialEpisode: Int? = null,
    ) : TvRoute

    data class Player(
        val item: CatalogTitle,
        val season: Int? = null,
        val episode: Int? = null,
        val trackLabel: String? = null,
        val returnTo: Watch,
    ) : TvRoute

    data object Auth : TvRoute
}

@Composable
fun KinoTvApp() {
    val context = LocalContext.current
    val store = remember(context) { LocalStore(context) }
    val scope = rememberCoroutineScope()

    var route by remember { mutableStateOf<TvRoute>(TvRoute.Intro) }
    var session by remember { mutableStateOf<UserSession?>(store.loadSession()) }
    var profileMode by remember {
        mutableStateOf(
            store.loadLastProfile().let { saved ->
                if (saved == TvProfileMode.ACCOUNT && store.loadSession() == null) {
                    TvProfileMode.GUEST
                } else saved
            }
        )
    }
    var savedItems by remember { mutableStateOf<List<CatalogTitle>>(store.loadFavorites()) }
    var watchHistory by remember { mutableStateOf<List<WatchHistoryItem>>(store.loadHistory()) }
    var subProfiles by remember { mutableStateOf<List<UserSubProfile>>(store.loadSubProfiles()) }
    var activeSubProfileId by remember { mutableStateOf<String?>(store.loadActiveSubProfileId()) }

    // Catalog & filters
    var catalogItems by remember { mutableStateOf<List<CatalogTitle>>(emptyList()) }
    var trendingPage by remember { mutableIntStateOf(1) }
    var trendingTotalPages by remember { mutableIntStateOf(1) }
    var partnerOffset by remember { mutableIntStateOf(0) }
    var partnerHasMore by remember { mutableStateOf(false) }
    var searchResults by remember { mutableStateOf<List<CatalogTitle>>(emptyList()) }
    var searchQuery by remember { mutableStateOf("") }
    var mediaFilter by remember { mutableStateOf("all") } // all | movie | tv | partner | anime | saved
    var activeGenreId by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(true) }
    var loadingMore by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val savedIdSet = remember(savedItems) { savedItems.map { it.id }.toSet() }

    fun mergeFavorites(local: List<CatalogTitle>, remote: List<CatalogTitle>): List<CatalogTitle> {
        val map = LinkedHashMap<String, CatalogTitle>()
        remote.forEach { map[it.id] = it }
        local.forEach { if (!map.containsKey(it.id)) map[it.id] = it }
        return map.values.toList()
    }

    fun mergeHistory(local: List<WatchHistoryItem>, remote: List<WatchHistoryItem>): List<WatchHistoryItem> {
        val map = LinkedHashMap<String, WatchHistoryItem>()
        (local + remote)
            .sortedByDescending { it.watchedAt }
            .forEach { if (!map.containsKey(it.id)) map[it.id] = it }
        return map.values.take(20).toList()
    }

    suspend fun syncAccountData(activeSession: UserSession) {
        val remoteFavs = SupabaseApi.loadFavorites(activeSession)
        val mergedFavs = mergeFavorites(savedItems, remoteFavs)
        savedItems = mergedFavs
        store.saveFavorites(mergedFavs)

        val remoteFavIds = remoteFavs.map { it.id }.toSet()
        mergedFavs.filter { it.id !in remoteFavIds }.forEach {
            SupabaseApi.upsertFavorite(activeSession, it)
        }

        val remoteHist = SupabaseApi.loadHistory(activeSession)
        val mergedHist = mergeHistory(watchHistory, remoteHist)
        watchHistory = mergedHist
        store.saveHistory(mergedHist)

        val remoteSubProfiles = SupabaseApi.loadUserProfiles(activeSession)
        subProfiles = remoteSubProfiles
        store.saveSubProfiles(remoteSubProfiles)
        if (activeSubProfileId != null && remoteSubProfiles.none { it.id == activeSubProfileId }) {
            activeSubProfileId = null
            store.saveActiveSubProfileId(null)
        }
    }

    suspend fun loadCatalog(category: String, page: Int, append: Boolean) {
        val isPartnerMode = category == "partner" || category == "anime"
        if (append) {
            loadingMore = true
        } else {
            loading = true
            error = null
            if (!isPartnerMode && page == 1 && catalogItems.isEmpty()) {
                val cached = SupabaseApi.fetchCachedTrending(category, 20)
                if (cached.isNotEmpty()) {
                    catalogItems = cached
                }
            }
        }
        try {
            if (isPartnerMode) {
                val nextOffset = if (append) partnerOffset else 0
                val res = if (category == "anime") {
                    KinoApi.fetchPartnerAnime(limit = 40, offset = nextOffset)
                } else {
                    KinoApi.fetchPartnerCatalog(type = "all", limit = 40, offset = nextOffset)
                }
                partnerOffset = res.offset + res.items.size
                partnerHasMore = res.hasMore
                catalogItems = if (append) {
                    val seen = catalogItems.map { it.id }.toMutableSet()
                    catalogItems + res.items.filter { seen.add(it.id) }
                } else {
                    res.items
                }
            } else {
                val res = KinoApi.fetchTrending(category, page)
                trendingPage = res.page
                trendingTotalPages = res.totalPages
                catalogItems = if (append) {
                    val seen = catalogItems.map { it.id }.toMutableSet()
                    catalogItems + res.items.filter { seen.add(it.id) }
                } else {
                    res.items
                }
            }
            error = null
        } catch (err: Exception) {
            if (!append && catalogItems.isEmpty()) {
                error = err.message ?: "Проверьте подключение к интернету"
            }
        } finally {
            loading = false
            loadingMore = false
        }
    }

    suspend fun performSearch(query: String) {
        val q = query.trim()
        if (q.length < 2) {
            searchResults = emptyList()
            return
        }
        loading = true
        error = null
        try {
            if (mediaFilter == "anime") {
                searchResults = KinoApi.fetchPartnerAnime(query = q, limit = 40).items
            } else {
                coroutineScope {
                    val partnerDeferred = async {
                        runCatching { KinoApi.fetchPartnerCatalog(type = "all", query = q, limit = 40).items }
                            .getOrDefault(emptyList())
                    }
                    val metaDeferred = async {
                        runCatching { KinoApi.searchMetadata(q, "all", 1) }
                            .getOrDefault(emptyList())
                    }
                    searchResults = KinoApi.mergePartnerAndMetadata(
                        partnerDeferred.await(),
                        metaDeferred.await(),
                    )
                }
            }
        } catch (err: Exception) {
            error = err.message ?: "Ошибка поиска"
        } finally {
            loading = false
        }
    }

    // Initial account sync if session stored
    LaunchedEffect(session?.userId) {
        val current = session ?: return@LaunchedEffect
        syncAccountData(current)
    }

    // Reload catalog when switching top-level category (outside search & saved)
    LaunchedEffect(mediaFilter) {
        if (mediaFilter != "saved" && searchQuery.trim().length < 2 && activeGenreId == null) {
            partnerOffset = 0
            partnerHasMore = false
            loadCatalog(mediaFilter, page = 1, append = false)
        }
    }

    // Debounced live search (matches web 300ms debounce)
    LaunchedEffect(searchQuery) {
        val q = searchQuery.trim()
        if (q.length < 2) {
            searchResults = emptyList()
            return@LaunchedEffect
        }
        delay(300)
        performSearch(q)
    }

    // Hardware Back button routing
    BackHandler(enabled = route != TvRoute.Intro && route != TvRoute.ProfilePicker && route != TvRoute.Home) {
        route = when (val current = route) {
            is TvRoute.Player -> current.returnTo
            is TvRoute.Watch -> TvRoute.Home
            TvRoute.Auth -> TvRoute.ProfilePicker
            TvRoute.Intro -> TvRoute.ProfilePicker
            TvRoute.ProfilePicker -> TvRoute.ProfilePicker
            TvRoute.Home -> TvRoute.Home
        }
    }

    fun toggleSave(item: CatalogTitle) {
        val exists = savedIdSet.contains(item.id)
        val next = if (exists) savedItems.filterNot { it.id == item.id } else listOf(item) + savedItems
        savedItems = next
        store.saveFavorites(next)
        session?.let { activeSession ->
            scope.launch {
                if (exists) SupabaseApi.deleteFavorite(activeSession, item.id)
                else SupabaseApi.upsertFavorite(activeSession, item)
            }
        }
    }

    fun recordHistory(item: CatalogTitle, season: Int?, episode: Int?) {
        val entry = WatchHistoryItem(
            id = item.id,
            source = item.source,
            mediaType = item.mediaType,
            title = item.title,
            year = item.year,
            posterUrl = item.posterUrl,
            kpId = item.kpId,
            imdbId = item.imdbId,
            season = season,
            episode = episode,
            watchedAt = System.currentTimeMillis(),
        )
        val next = (listOf(entry) + watchHistory.filterNot { it.id == item.id }).take(20)
        watchHistory = next
        store.saveHistory(next)
        session?.let { activeSession ->
            scope.launch { SupabaseApi.upsertHistory(activeSession, entry) }
        }
    }

    val isSearching = searchQuery.trim().length >= 2
    val isPartnerMode = mediaFilter == "partner" || mediaFilter == "anime"
    val rawDisplayedItems = when {
        mediaFilter == "saved" -> savedItems
        isSearching -> searchResults
        else -> catalogItems
    }
    val activeSubProfile = if (session != null && activeSubProfileId != null) {
        subProfiles.firstOrNull { it.id == activeSubProfileId }
    } else null
    val isKidsActive = profileMode == TvProfileMode.KIDS || activeSubProfile?.isKids == true

    val displayedItems = if (isKidsActive && mediaFilter != "saved") {
        rawDisplayedItems.filter { it.isKidsSafe() }
    } else {
        rawDisplayedItems
    }
    val baseHeading = when {
        mediaFilter == "saved" -> "Избранное"
        activeGenreId != null -> TV_GENRES.firstOrNull { it.id == activeGenreId }?.name ?: "Подборка"
        isSearching -> "Поиск: ${searchQuery.trim()}"
        mediaFilter == "movie" -> "Популярные фильмы"
        mediaFilter == "tv" -> "Популярные сериалы"
        mediaFilter == "partner" -> "Наши релизы"
        mediaFilter == "anime" -> "Аниме"
        else -> "Сейчас смотрят"
    }
    val heading = if (isKidsActive && mediaFilter != "saved") {
        "$baseHeading · Kids 0–12+"
    } else baseHeading
    val canLoadMore = if (isPartnerMode) {
        partnerHasMore && activeGenreId == null
    } else {
        trendingPage < trendingTotalPages && activeGenreId == null
    }

    when (val current = route) {
        TvRoute.Intro -> IntroScreen(
            onFinished = { route = TvRoute.ProfilePicker }
        )

        TvRoute.ProfilePicker -> ProfilePickerScreen(
            session = session,
            lastProfile = profileMode,
            subProfiles = subProfiles,
            activeSubProfileId = activeSubProfileId,
            onSelectProfile = { mode, subProfile ->
                profileMode = mode
                store.saveLastProfile(mode)
                activeSubProfileId = subProfile?.id
                store.saveActiveSubProfileId(subProfile?.id)
                if (mode == TvProfileMode.KIDS || subProfile?.isKids == true) {
                    activeGenreId = null
                    searchQuery = ""
                    mediaFilter = "all"
                }
                route = TvRoute.Home
            },
            onCreateProfile = { name, colorHex, isKids ->
                val activeSession = session
                    ?: return@ProfilePickerScreen Result.failure(IllegalStateException("Войдите в аккаунт"))
                val nextOrder = (subProfiles.maxOfOrNull { it.sortOrder } ?: -1) + 1
                SupabaseApi.createUserProfile(activeSession, name, colorHex, isKids, nextOrder)
                    .onSuccess { created ->
                        val nextList = subProfiles + created
                        subProfiles = nextList
                        store.saveSubProfiles(nextList)
                        activeSubProfileId = created.id
                        store.saveActiveSubProfileId(created.id)
                    }
            },
            onDeleteProfile = { profileId ->
                val activeSession = session
                    ?: return@ProfilePickerScreen Result.failure(IllegalStateException("Войдите в аккаунт"))
                SupabaseApi.deleteUserProfile(activeSession, profileId)
                    .onSuccess {
                        val nextList = subProfiles.filterNot { it.id == profileId }
                        subProfiles = nextList
                        store.saveSubProfiles(nextList)
                        if (activeSubProfileId == profileId) {
                            activeSubProfileId = null
                            store.saveActiveSubProfileId(null)
                        }
                    }
            },
            onOpenAuth = { route = TvRoute.Auth },
            onSignOut = {
                session = null
                store.saveSession(null)
                subProfiles = emptyList()
                store.saveSubProfiles(emptyList())
                activeSubProfileId = null
                store.saveActiveSubProfileId(null)
                profileMode = TvProfileMode.GUEST
                store.saveLastProfile(TvProfileMode.GUEST)
            },
        )

        TvRoute.Home -> HomeScreen(
            searchQuery = searchQuery,
            onSearchChange = {
                searchQuery = it
                if (it.isBlank()) {
                    activeGenreId = null
                } else if (mediaFilter == "saved") {
                    mediaFilter = "all"
                }
            },
            onSearchSubmit = {
                scope.launch { performSearch(searchQuery) }
            },
            activeGenreId = activeGenreId,
            onGenreClick = { genreId ->
                if (genreId == "series") {
                    activeGenreId = null
                    searchQuery = ""
                    mediaFilter = "tv"
                    scope.launch { loadCatalog("tv", page = 1, append = false) }
                } else if (activeGenreId == genreId) {
                    activeGenreId = null
                    searchQuery = ""
                    mediaFilter = "all"
                    scope.launch { loadCatalog("all", page = 1, append = false) }
                } else {
                    val genreName = TV_GENRES.firstOrNull { it.id == genreId }?.name
                    if (genreName != null) {
                        activeGenreId = genreId
                        mediaFilter = "all"
                        searchQuery = genreName
                    }
                }
            },
            mediaFilter = mediaFilter,
            onFilterChange = { nextFilter ->
                activeGenreId = null
                searchQuery = ""
                mediaFilter = nextFilter
            },
            session = session,
            profileMode = profileMode,
            activeSubProfile = activeSubProfile,
            onOpenProfiles = { route = TvRoute.ProfilePicker },
            watchHistory = watchHistory,
            onResumeHistory = { entry ->
                route = TvRoute.Watch(
                    item = entry.toCatalogTitle(),
                    initialSeason = entry.season,
                    initialEpisode = entry.episode,
                )
            },
            displayedItems = displayedItems,
            savedIdSet = savedIdSet,
            heading = heading,
            loading = loading,
            loadingMore = loadingMore,
            canLoadMore = canLoadMore,
            error = error,
            onRetry = {
                scope.launch {
                    if (isSearching) performSearch(searchQuery)
                    else loadCatalog(if (mediaFilter == "saved") "all" else mediaFilter, page = 1, append = false)
                }
            },
            onLoadMore = {
                if (canLoadMore) {
                    scope.launch {
                        loadCatalog(
                            category = if (mediaFilter == "saved") "all" else mediaFilter,
                            page = if (isPartnerMode) 1 else trendingPage + 1,
                            append = true,
                        )
                    }
                }
            },
            onOpenTitle = { item -> route = TvRoute.Watch(item = item) },
            onResetHome = {
                searchQuery = ""
                activeGenreId = null
                mediaFilter = "all"
                scope.launch { loadCatalog("all", page = 1, append = false) }
            },
        )

        is TvRoute.Watch -> WatchScreen(
            initialItem = current.item,
            isSaved = savedIdSet.contains(current.item.id),
            savedIdSet = savedIdSet,
            initialSeason = current.initialSeason,
            initialEpisode = current.initialEpisode,
            onBack = { route = TvRoute.Home },
            onToggleSave = ::toggleSave,
            onPlay = { playItem, season, episode, trackLabel ->
                recordHistory(playItem, season, episode)
                route = TvRoute.Player(
                    item = playItem,
                    season = season,
                    episode = episode,
                    trackLabel = trackLabel,
                    returnTo = current.copy(item = playItem, initialSeason = season, initialEpisode = episode),
                )
            },
            onOpenTitle = { nextItem -> route = TvRoute.Watch(item = nextItem) },
            onRecordHistory = ::recordHistory,
        )

        is TvRoute.Player -> StreamPlayerScreen(
            initialItem = current.item,
            initialSeason = current.season,
            initialEpisode = current.episode,
            initialTrackLabel = current.trackLabel,
            onEpisodeChanged = { season, episode ->
                recordHistory(current.item, season, episode)
            },
            onBack = { route = current.returnTo },
        )

        TvRoute.Auth -> AuthScreen(
            onSignedIn = { newSession ->
                session = newSession
                store.saveSession(newSession)
                profileMode = TvProfileMode.ACCOUNT
                store.saveLastProfile(TvProfileMode.ACCOUNT)
                route = TvRoute.Home
                scope.launch { syncAccountData(newSession) }
            },
            onBack = { route = TvRoute.ProfilePicker },
        )
    }
}
