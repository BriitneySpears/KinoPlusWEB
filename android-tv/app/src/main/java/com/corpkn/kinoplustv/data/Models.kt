package com.corpkn.kinoplustv.data

import androidx.compose.ui.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

data class AltPlayerData(
    val publisherId: String? = null,
    val dataType: String? = null,
    val dataId: String? = null,
    val embedType: String? = null,
    val embedId: String? = null,
    val iframeUrl: String? = null,
    val quality: String? = null,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        publisherId?.let { put("publisher_id", it) }
        dataType?.let { put("data_type", it) }
        dataId?.let { put("data_id", it) }
        embedType?.let { put("embed_type", it) }
        embedId?.let { put("embed_id", it) }
        iframeUrl?.let { put("iframe_url", it) }
        quality?.let { put("quality", it) }
    }

    companion object {
        fun fromJson(obj: JSONObject?): AltPlayerData? {
            if (obj == null) return null
            return AltPlayerData(
                publisherId = obj.optCleanString("publisher_id"),
                dataType = obj.optCleanString("data_type"),
                dataId = obj.optCleanString("data_id"),
                embedType = obj.optCleanString("embed_type"),
                embedId = obj.optCleanString("embed_id"),
                iframeUrl = sanitizeHttpUrl(obj.optCleanString("iframe_url")),
                quality = obj.optCleanString("quality"),
            )
        }
    }
}

data class SeasonEntry(
    val season: Int,
    val episodes: List<Int>,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("season", season)
        put("episodes", JSONArray(episodes))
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
            return if (eps.isNotEmpty()) SeasonEntry(s, eps.distinct().sorted()) else null
        }
    }
}

data class CatalogTitle(
    val id: String,
    val source: String, // "vibix" | "metadata"
    val mediaType: String, // "movie" | "tv"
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
    val altPlayer: AltPlayerData? = null,
    val seasons: List<SeasonEntry> = emptyList(),
    val voiceovers: List<String> = emptyList(),
) {
    val isTv: Boolean get() = mediaType == "tv"

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("source", source)
        put("mediaType", mediaType)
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
        altPlayer?.let { put("altPlayer", it.toJson()) }
        put("seasons", JSONArray().apply { seasons.forEach { put(it.toJson()) } })
        put("voiceovers", JSONArray(voiceovers))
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
            return CatalogTitle(
                id = id,
                source = if (obj.optString("source") == "vibix") "vibix" else "metadata",
                mediaType = if (obj.optString("mediaType") == "tv") "tv" else "movie",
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
                altPlayer = AltPlayerData.fromJson(obj.optJSONObject("altPlayer")),
                seasons = seasons,
                voiceovers = obj.optJSONArray("voiceovers").toStringList(),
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
            return WatchHistoryItem(
                id = id,
                source = if (obj.optString("source") == "vibix") "vibix" else "metadata",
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
