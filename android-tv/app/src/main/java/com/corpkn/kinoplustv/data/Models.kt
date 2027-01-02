package com.corpkn.kinoplustv.data

import androidx.compose.ui.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

data class AudioTrack(
    val label: String,
    val url: String,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("label", label)
        put("url", url)
    }

    companion object {
        fun fromJson(obj: JSONObject?): AudioTrack? {
            if (obj == null) return null
            val url = sanitizeHttpUrl(
                obj.optCleanString("url")
                    ?: obj.optCleanString("stream_url")
                    ?: obj.optCleanString("src")
            ) ?: return null
            val label = obj.optCleanString("label")
                ?: obj.optCleanString("title")
                ?: obj.optCleanString("name")
                ?: obj.optCleanString("voiceover")
                ?: "Озвучка"
            return AudioTrack(label = label, url = url)
        }
    }
}

data class EpisodeStreamEntry(
    val episode: Int,
    val title: String? = null,
    val url: String? = null,
    val audioTracks: List<AudioTrack> = emptyList(),
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("episode", episode)
        title?.let { put("title", it) }
        url?.let { put("url", it) }
        put("audioTracks", JSONArray().apply { audioTracks.forEach { put(it.toJson()) } })
    }

    companion object {
        fun fromJson(obj: JSONObject?): EpisodeStreamEntry? {
            if (obj == null) return null
            val ep = obj.optInt("episode", 0)
            if (ep <= 0) return null
            val tracks = obj.optJSONArray("audioTracks").toAudioTrackList()
            val url = sanitizeHttpUrl(obj.optCleanString("url")) ?: tracks.firstOrNull()?.url
            if (url == null && tracks.isEmpty()) return null
            return EpisodeStreamEntry(
                episode = ep,
                title = obj.optCleanString("title"),
                url = url,
                audioTracks = tracks,
            )
        }
    }
}

data class SeasonEntry(
    val season: Int,
    val episodes: List<Int>,
    val episodeItems: List<EpisodeStreamEntry> = emptyList(),
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("season", season)
        put("episodes", JSONArray(episodes))
        if (episodeItems.isNotEmpty()) {
            put("episodeItems", JSONArray().apply { episodeItems.forEach { put(it.toJson()) } })
        }
    }

    companion object {
        fun fromJson(obj: JSONObject): SeasonEntry? {
            val s = obj.optInt("season", 0)
            if (s <= 0) return null
            val epsArr = obj.optJSONArray("episodes") ?: return null
            val eps = mutableListOf<Int>()
            for (i in 0 until epsArr.length()) {
                val n = epsArr.optInt(i, 0)
                if (n > 0) eps.add(n)
            }
            val items = mutableListOf<EpisodeStreamEntry>()
            val itemsArr = obj.optJSONArray("episodeItems")
            if (itemsArr != null) {
                for (i in 0 until itemsArr.length()) {
                    EpisodeStreamEntry.fromJson(itemsArr.optJSONObject(i))?.let(items::add)
                }
            }
            return if (eps.isNotEmpty()) {
                SeasonEntry(
                    season = s,
                    episodes = eps.distinct().sorted(),
                    episodeItems = items.sortedBy { it.episode },
                )
            } else null
        }
    }
}

data class CatalogTitle(
    val id: String,
    val source: String, // "partner" | "metadata"
    val mediaType: String, // "movie" | "tv"
    val isAnime: Boolean = false,
    val title: String,
    val originalTitle: String? = null,
    val year: Int? = null,
    val rating: String? = null,
    val runtime: String? = null,
    val countries: List<String> = emptyList(),
    val genres: List<String> = emptyList(),
    val cast: List<String> = emptyList(),
    val director: String? = null,
    val ageRating: String? = null,
    val description: String = "",
    val posterUrl: String? = null,
    val backdropUrl: String? = null,
    val kpId: String? = null,
    val imdbId: String? = null,
    val seasons: List<SeasonEntry> = emptyList(),
    val voiceovers: List<String> = emptyList(),
    val streamUrl: String? = null,
    val audioTracks: List<AudioTrack> = emptyList(),
) {
    val isTv: Boolean get() = mediaType == "tv"

    val hasStreamPlayer: Boolean
        get() = !streamUrl.isNullOrBlank() ||
            audioTracks.isNotEmpty() ||
            seasons.any { s -> s.episodeItems.any { !it.url.isNullOrBlank() || it.audioTracks.isNotEmpty() } }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("source", source)
        put("mediaType", mediaType)
        put("isAnime", isAnime)
        put("title", title)
        originalTitle?.let { put("originalTitle", it) }
        year?.let { put("year", it) }
        rating?.let { put("rating", it) }
        runtime?.let { put("runtime", it) }
        put("countries", JSONArray(countries))
        put("genres", JSONArray(genres))
        put("cast", JSONArray(cast))
        director?.let { put("director", it) }
        ageRating?.let { put("ageRating", it) }
        put("description", description)
        posterUrl?.let { put("posterUrl", it) }
        backdropUrl?.let { put("backdropUrl", it) }
        kpId?.let { put("kpId", it) }
        imdbId?.let { put("imdbId", it) }
        put("seasons", JSONArray().apply { seasons.forEach { put(it.toJson()) } })
        put("voiceovers", JSONArray(voiceovers))
        streamUrl?.let { put("streamUrl", it) }
        if (audioTracks.isNotEmpty()) {
            put("audioTracks", JSONArray().apply { audioTracks.forEach { put(it.toJson()) } })
        }
    }

    companion object {
        fun fromJson(obj: JSONObject): CatalogTitle? {
            val id = obj.optCleanString("id") ?: return null
            val title = obj.optCleanString("title") ?: return null
            val seasons = mutableListOf<SeasonEntry>()
            val seasonsArr = obj.optJSONArray("seasons")
            if (seasonsArr != null) {
                for (i in 0 until seasonsArr.length()) {
                    seasonsArr.optJSONObject(i)?.let { SeasonEntry.fromJson(it)?.let(seasons::add) }
                }
            }
            val rawSource = obj.optString("source")
            val normalizedSource = if (rawSource == "partner") "partner" else "metadata"
            return CatalogTitle(
                id = id,
                source = normalizedSource,
                mediaType = if (obj.optString("mediaType") == "tv") "tv" else "movie",
                isAnime = obj.optBoolean("isAnime", false),
                title = title,
                originalTitle = obj.optCleanString("originalTitle"),
                year = obj.optInt("year", 0).takeIf { it > 1890 },
                rating = obj.optCleanString("rating"),
                runtime = obj.optCleanString("runtime"),
                countries = obj.optJSONArray("countries").toStringList(),
                genres = obj.optJSONArray("genres").toStringList(),
                cast = obj.optJSONArray("cast").toStringList(),
                director = obj.optCleanString("director"),
                ageRating = obj.optCleanString("ageRating"),
                description = obj.optString("description", "").trim(),
                posterUrl = sanitizeHttpUrl(obj.optCleanString("posterUrl")),
                backdropUrl = sanitizeHttpUrl(obj.optCleanString("backdropUrl")),
                kpId = obj.optCleanString("kpId"),
                imdbId = obj.optCleanString("imdbId"),
                seasons = seasons,
                voiceovers = obj.optJSONArray("voiceovers").toStringList(),
                streamUrl = sanitizeHttpUrl(obj.optCleanString("streamUrl")),
                audioTracks = obj.optJSONArray("audioTracks").toAudioTrackList(),
            )
        }
    }
}

data class WatchHistoryItem(
    val id: String,
    val source: String,
    val mediaType: String,
    val title: String,
    val year: Int?,
    val posterUrl: String?,
    val kpId: String?,
    val imdbId: String?,
    val season: Int? = null,
    val episode: Int? = null,
    val watchedAt: Long = System.currentTimeMillis(),
) {
    fun toCatalogTitle(): CatalogTitle = CatalogTitle(
        id = id,
        source = source,
        mediaType = mediaType,
        title = title,
        year = year,
        posterUrl = posterUrl,
        kpId = kpId,
        imdbId = imdbId,
    )

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("source", source)
        put("mediaType", mediaType)
        put("title", title)
        year?.let { put("year", it) }
        posterUrl?.let { put("posterUrl", it) }
        kpId?.let { put("kpId", it) }
        imdbId?.let { put("imdbId", it) }
        season?.let { put("season", it) }
        episode?.let { put("episode", it) }
        put("watchedAt", watchedAt)
    }

    companion object {
        fun fromJson(obj: JSONObject): WatchHistoryItem? {
            val id = obj.optCleanString("id") ?: return null
            val title = obj.optCleanString("title") ?: return null
            val rawSource = obj.optString("source")
            return WatchHistoryItem(
                id = id,
                source = if (rawSource == "partner") "partner" else "metadata",
                mediaType = if (obj.optString("mediaType") == "tv") "tv" else "movie",
                title = title,
                year = obj.optInt("year", 0).takeIf { it > 1890 },
                posterUrl = sanitizeHttpUrl(obj.optCleanString("posterUrl")),
                kpId = obj.optCleanString("kpId"),
                imdbId = obj.optCleanString("imdbId"),
                season = obj.optInt("season", 0).takeIf { it > 0 },
                episode = obj.optInt("episode", 0).takeIf { it > 0 },
                watchedAt = obj.optLong("watchedAt", System.currentTimeMillis()),
            )
        }
    }
}

data class UserSession(
    val userId: String,
    val email: String,
    val displayName: String,
    val accessToken: String,
    val refreshToken: String,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("userId", userId)
        put("email", email)
        put("displayName", displayName)
        put("accessToken", accessToken)
        put("refreshToken", refreshToken)
    }

    companion object {
        fun fromJson(obj: JSONObject): UserSession? {
            val userId = obj.optCleanString("userId") ?: return null
            val email = obj.optCleanString("email") ?: return null
            val accessToken = obj.optCleanString("accessToken") ?: return null
            return UserSession(
                userId = userId,
                email = email,
                displayName = obj.optCleanString("displayName") ?: email.substringBefore("@"),
                accessToken = accessToken,
                refreshToken = obj.optString("refreshToken", ""),
            )
        }
    }
}

data class GenreItem(
    val id: String,
    val name: String,
    val subtitle: String,
    val bgColor: Color,
    val textColor: Color,
    val shapeColor: Color,
)

// Exact 1:1 genre palette from website src/data/catalog.ts
val TV_GENRES = listOf(
    GenreItem("scifi", "Фантастика", "Экспедиции и будущее", Color(0xFF19A7D6), Color(0xFF0E171C), Color(0x38FFFFFF)),
    GenreItem("thriller", "Триллеры", "Напряжённые истории", Color(0xFFF06A2E), Color(0xFF1D110A), Color(0x33FFFFFF)),
    GenreItem("drama", "Драмы", "Авторское и сильное", Color(0xFFD457C7), Color(0xFF1A0D19), Color(0x38FFFFFF)),
    GenreItem("comedy", "Комедии", "Лёгкий вечерний выбор", Color(0xFFFFE01B), Color(0xFF0F0F0F), Color(0x180F0F0F)),
    GenreItem("series", "Сериалы", "Сезоны целиком", Color(0xFF4BC47C), Color(0xFF0C1A12), Color(0x33FFFFFF)),
    GenreItem("detective", "Детективы", "Тайны и расследования", Color(0xFF8B7AE8), Color(0xFF131024), Color(0x33FFFFFF)),
)

enum class TvProfileMode {
    GUEST,
    KIDS,
    ACCOUNT,
}

val PROFILE_AVATAR_HEX_COLORS = listOf(
    "#FFE01B",
    "#19A7D6",
    "#4BC47C",
    "#F06A2E",
    "#D457C7",
    "#8B7AE8",
)

private val HEX_COLOR_REGEX = Regex("^#[0-9A-Fa-f]{6}$")

fun sanitizeProfileColorHex(raw: String?): String {
    val trimmed = raw?.trim().orEmpty()
    return if (HEX_COLOR_REGEX.matches(trimmed)) trimmed.uppercase() else PROFILE_AVATAR_HEX_COLORS.first()
}

fun parseHexColor(hex: String?): Color {
    val safe = sanitizeProfileColorHex(hex)
    return runCatching {
        Color(android.graphics.Color.parseColor(safe))
    }.getOrDefault(Color(0xFFFFE01B))
}

fun onColorForHex(hex: String?): Color {
    return when (sanitizeProfileColorHex(hex)) {
        "#FFE01B", "#4BC47C" -> Color(0xFF0F0F0F)
        else -> Color(0xFFFFFFFF)
    }
}

data class UserSubProfile(
    val id: String,
    val userId: String,
    val name: String,
    val avatarColor: String = "#FFE01B",
    val isKids: Boolean = false,
    val sortOrder: Int = 0,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("userId", userId)
        put("name", name)
        put("avatarColor", sanitizeProfileColorHex(avatarColor))
        put("isKids", isKids)
        put("sortOrder", sortOrder)
    }

    companion object {
        fun fromJson(obj: JSONObject?): UserSubProfile? {
            if (obj == null) return null
            val id = obj.optCleanString("id") ?: return null
            val userId = obj.optCleanString("userId")
                ?: obj.optCleanString("user_id")
                ?: return null
            val name = obj.optCleanString("name")?.take(24) ?: return null
            val color = sanitizeProfileColorHex(
                obj.optCleanString("avatarColor") ?: obj.optCleanString("avatar_color")
            )
            val isKids = obj.optBoolean("isKids", obj.optBoolean("is_kids", false))
            val sortOrder = obj.optInt("sortOrder", obj.optInt("sort_order", 0))
            return UserSubProfile(
                id = id,
                userId = userId,
                name = name,
                avatarColor = color,
                isKids = isKids,
                sortOrder = sortOrder,
            )
        }
    }
}

private val BLOCKED_KIDS_RATINGS = setOf("16+", "17+", "18+", "21+", "R", "NC-17", "TV-MA")
private val BLOCKED_KIDS_GENRES = setOf("ужасы", "horror", "эротика", "триллер", "thriller", "криминал", "crime")

fun CatalogTitle.isKidsSafe(): Boolean {
    val age = ageRating?.trim()?.uppercase().orEmpty()
    if (age.isNotEmpty() && age in BLOCKED_KIDS_RATINGS) return false
    val ageNum = age.trimEnd('+').toIntOrNull()
    if (ageNum != null && ageNum > 12) return false
    val lowerGenres = genres.map { it.lowercase() }
    if (lowerGenres.any { g -> BLOCKED_KIDS_GENRES.any { b -> g.contains(b) } }) return false
    return true
}

fun sanitizeHttpUrl(raw: String?): String? {
    if (raw.isNullOrBlank()) return null
    val trimmed = raw.trim()
    return if (trimmed.startsWith("https://", ignoreCase = true) ||
        trimmed.startsWith("http://", ignoreCase = true)
    ) {
        trimmed
    } else {
        null
    }
}

fun JSONObject.optCleanString(key: String): String? {
    if (!has(key) || isNull(key)) return null
    val value = opt(key)?.toString()?.trim().orEmpty()
    return if (value.isEmpty() || value == "null") null else value
}

fun JSONArray?.toStringList(): List<String> {
    if (this == null) return emptyList()
    val out = mutableListOf<String>()
    for (i in 0 until length()) {
        val item = opt(i)
        val text = when (item) {
            is String -> item.trim()
            is JSONObject -> item.optCleanString("name").orEmpty()
            else -> ""
        }
        if (text.isNotEmpty()) out.add(text)
    }
    return out
}

fun JSONArray?.toAudioTrackList(): List<AudioTrack> {
    if (this == null) return emptyList()
    val out = mutableListOf<AudioTrack>()
    for (i in 0 until length()) {
        val obj = optJSONObject(i) ?: continue
        val url = sanitizeHttpUrl(
            obj.optCleanString("url")
                ?: obj.optCleanString("stream_url")
                ?: obj.optCleanString("src")
        ) ?: continue
        val label = obj.optCleanString("label")
            ?: obj.optCleanString("title")
            ?: obj.optCleanString("name")
            ?: obj.optCleanString("voiceover")
            ?: "Озвучка ${i + 1}"
        out.add(AudioTrack(label = label, url = url))
    }
    return out.distinctBy { "${it.label}|${it.url}" }
}
