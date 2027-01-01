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
import com.corpkn.kinoplustv.data.UserSession
import com.corpkn.kinoplustv.data.WatchHistoryItem
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private sealed interface TvRoute {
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
        val returnTo: Watch,
    ) : TvRoute

    data object Auth : TvRoute
}

@Composable
fun KinoTvApp() {
    val context = LocalContext.current
    val store = remember(context) { LocalStore(context) }
    val scope = rememberCoroutineScope()

    var route by remember { mutableStateOf<TvRoute>(TvRoute.Home) }
    var session by remember { mutableStateOf<UserSession?>(store.loadSession()) }
    var savedItems by remember { mutableStateOf<List<CatalogTitle>>(store.loadFavorites()) }
    var watchHistory by remember { mutableStateOf<List<WatchHistoryItem>>(store.loadHistory()) }

    // Catalog & filters
    var trendingItems by remember { mutableStateOf<List<CatalogTitle>>(emptyList()) }
    var trendingPage by remember { mutableIntStateOf(1) }
    var trendingTotalPages by remember { mutableIntStateOf(1) }
    var searchResults by remember { mutableStateOf<List<CatalogTitle>>(emptyList()) }
    var searchQuery by remember { mutableStateOf("") }
    var mediaFilter by remember { mutableStateOf("all") } // all | movie | tv | saved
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
    }

    suspend fun loadTrending(category: String, page: Int, append: Boolean) {
        if (append) {
            loadingMore = true
        } else {
            loading = true
            error = null
            // Instant Supabase cache preview on first page
            if (page == 1 && trendingItems.isEmpty()) {
                val cached = SupabaseApi.fetchCachedTrending(category, 20)
                if (cached.isNotEmpty()) {
                    trendingItems = cached
                }
            }
        }
        try {
            val res = KinoApi.fetchTrending(category, page)
            trendingPage = res.page
            trendingTotalPages = res.totalPages
            trendingItems = if (append) {
                val seen = trendingItems.map { it.id }.toMutableSet()
                trendingItems + res.items.filter { seen.add(it.id) }
            } else {
                res.items
            }
            error = null
        } catch (err: Exception) {
            if (!append && trendingItems.isEmpty()) {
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
            val vibix = runCatching { KinoApi.searchVibix(q, 30) }.getOrDefault(emptyList())
            val meta = runCatching { KinoApi.searchMetadata(q, "all", 1) }.getOrDefault(emptyList())
            val seen = mutableSetOf<String>()
            searchResults = (vibix + meta).filter { seen.add(it.id) }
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

    // Reload trending when switching top-level category (outside search & saved)
    LaunchedEffect(mediaFilter) {
        if (mediaFilter != "saved" && searchQuery.trim().length < 2 && activeGenreId == null) {
            loadTrending(mediaFilter, page = 1, append = false)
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
    BackHandler(enabled = route != TvRoute.Home) {
        route = when (val current = route) {
            is TvRoute.Player -> current.returnTo
            is TvRoute.Watch -> TvRoute.Home
            TvRoute.Auth -> TvRoute.Home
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
    val displayedItems = when {
        mediaFilter == "saved" -> savedItems
        isSearching -> searchResults
        else -> trendingItems
    }
    val heading = when {
        mediaFilter == "saved" -> "Избранное"
        activeGenreId != null -> TV_GENRES.firstOrNull { it.id == activeGenreId }?.name ?: "Подборка"
        isSearching -> "Поиск: ${searchQuery.trim()}"
        mediaFilter == "movie" -> "Популярные фильмы"
        mediaFilter == "tv" -> "Популярные сериалы"
        else -> "Сейчас смотрят"
    }

    when (val current = route) {
        TvRoute.Home -> HomeScreen(
            searchQuery = searchQuery,
            onSearchChange = {
                searchQuery = it
                if (it.isBlank()) {
                    activeGenreId = null
                } else {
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
                    scope.launch { loadTrending("tv", page = 1, append = false) }
                } else if (activeGenreId == genreId) {
                    activeGenreId = null
                    searchQuery = ""
                    mediaFilter = "all"
                    scope.launch { loadTrending("all", page = 1, append = false) }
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
            onOpenAuth = { route = TvRoute.Auth },
            onSignOut = {
                session = null
                store.saveSession(null)
            },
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
            canLoadMore = trendingPage < trendingTotalPages && activeGenreId == null,
            error = error,
            onRetry = {
                scope.launch {
                    if (isSearching) performSearch(searchQuery)
                    else loadTrending(if (mediaFilter == "saved") "all" else mediaFilter, page = 1, append = false)
                }
            },
            onLoadMore = {
                if (trendingPage < trendingTotalPages) {
                    scope.launch {
                        loadTrending(
                            category = if (mediaFilter == "saved") "all" else mediaFilter,
                            page = trendingPage + 1,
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
                scope.launch { loadTrending("all", page = 1, append = false) }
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
            onPlay = { playItem, season, episode ->
                recordHistory(playItem, season, episode)
                route = TvRoute.Player(
                    item = playItem,
                    season = season,
                    episode = episode,
                    returnTo = current.copy(item = playItem, initialSeason = season, initialEpisode = episode),
                )
            },
            onOpenTitle = { nextItem -> route = TvRoute.Watch(item = nextItem) },
            onRecordHistory = ::recordHistory,
        )

        is TvRoute.Player -> VibixPlayerScreen(
            item = current.item,
            season = current.season,
            episode = current.episode,
            onBack = { route = current.returnTo },
        )

        TvRoute.Auth -> AuthScreen(
            onSignedIn = { newSession ->
                session = newSession
                store.saveSession(newSession)
                route = TvRoute.Home
                scope.launch { syncAccountData(newSession) }
            },
            onBack = { route = TvRoute.Home },
        )
    }
}
