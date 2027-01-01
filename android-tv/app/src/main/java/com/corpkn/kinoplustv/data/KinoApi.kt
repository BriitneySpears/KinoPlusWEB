package com.corpkn.kinoplustv.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.TimeUnit

data class TrendingResult(
    val items: List<CatalogTitle>,
    val page: Int,
    val totalPages: Int,
)

data class VibixMetaResult(
    val found: Boolean,
    val seasons: List<SeasonEntry>,
    val voiceovers: List<String>,
)

object KinoApi {
    private const val API_BASE = "https://ikino.plus/api"

    val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    private fun enc(value: String): String =
        URLEncoder.encode(value, Charsets.UTF_8.name())

    private suspend fun getJson(url: String): JSONObject = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", "Mozilla/5.0 (Linux; Android TV) KinoPlusTV/1.0")
            .header("Accept", "application/json")
            .get()
            .build()

        httpClient.newCall(req).execute().use { res ->
            val body = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                throw IllegalStateException("Ошибка загрузки (${res.code})")
            }
            if (body.isBlank()) {
                throw IllegalStateException("Пустой ответ сервера")
            }
            JSONObject(body)
        }
    }

    suspend fun fetchTrending(type: String = "all", page: Int = 1): TrendingResult {
        val json = getJson("$API_BASE/metadata/trending?type=${enc(type)}&page=$page")
        val arr = json.optJSONArray("items") ?: JSONArray()
        val items = buildList {
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(normalizeMetadataItem(it)) }
            }
        }
        return TrendingResult(
            items = items,
            page = json.optInt("page", page),
            totalPages = json.optInt("total_pages", 1).coerceAtLeast(1),
        )
    }

    suspend fun searchVibix(query: String, limit: Int = 30): List<CatalogTitle> {
        val q = query.trim()
        if (q.length < 2) return emptyList()
        val json = getJson("$API_BASE/ext/search?q=${enc(q)}&limit=${limit.coerceIn(1, 60)}")
        val arr = json.optJSONArray("items") ?: return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(normalizeVibixItem(it)) }
            }
        }
    }

    suspend fun searchMetadata(query: String, type: String = "all", page: Int = 1): List<CatalogTitle> {
        val q = query.trim()
        if (q.length < 2) return emptyList()
        val json = getJson("$API_BASE/metadata/search?q=${enc(q)}&type=${enc(type)}&page=$page")
        val arr = json.optJSONArray("items") ?: return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(normalizeMetadataItem(it)) }
            }
        }
    }

    suspend fun fetchVibixItem(id: String): CatalogTitle? {
        val json = getJson("$API_BASE/ext/item/${enc(id)}")
        return json.optJSONObject("item")?.let(::normalizeVibixItem)
    }

    suspend fun fetchMetadataItem(id: String): CatalogTitle? {
        val json = getJson("$API_BASE/metadata/item/${enc(id)}")
        return json.optJSONObject("item")?.let(::normalizeMetadataItem)
    }

    suspend fun resolveVibixPlayer(kpId: String?, imdbId: String?): AltPlayerData? {
        val params = buildList {
            if (!kpId.isNullOrBlank() && kpId.all(Char::isDigit)) add("kp_id=${enc(kpId)}")
            if (!imdbId.isNullOrBlank() && imdbId.startsWith("tt")) add("imdb_id=${enc(imdbId)}")
        }
        if (params.isEmpty()) return null
        val json = getJson("$API_BASE/ext/resolve?${params.joinToString("&")}")
        if (!json.optBoolean("found", false)) return null
        return AltPlayerData.fromJson(json.optJSONObject("alt_player"))
    }

    suspend fun fetchVibixMeta(kpId: String?, imdbId: String?, mediaType: String): VibixMetaResult {
        val params = buildList {
            add("media_type=${enc(mediaType)}")
            if (!kpId.isNullOrBlank() && kpId.all(Char::isDigit)) add("kp_id=${enc(kpId)}")
            if (!imdbId.isNullOrBlank() && imdbId.startsWith("tt")) add("imdb_id=${enc(imdbId)}")
        }
        if (params.size < 2) return VibixMetaResult(false, emptyList(), emptyList())
        val json = getJson("$API_BASE/ext/meta?${params.joinToString("&")}")
        return VibixMetaResult(
            found = json.optBoolean("found", false),
            seasons = normalizeSeasons(json.opt("seasons")),
            voiceovers = json.optJSONArray("voiceovers").toStringList()
                .ifEmpty { json.optJSONArray("languages").toStringList() },
        )
    }

    private fun formatRating(value: Double): String? =
        if (!value.isNaN() && value > 0.0) String.format(Locale.US, "%.1f", value) else null

    private fun formatRuntime(mins: Int): String? {
        if (mins <= 0) return null
        val h = mins / 60
        val m = mins % 60
        return if (h > 0) "$h ч $m мин" else "$m мин"
    }

    private fun normalizeSeasons(raw: Any?): List<SeasonEntry> {
        val result = mutableListOf<SeasonEntry>()
        when (raw) {
            is JSONArray -> {
                for (i in 0 until raw.length()) {
                    val obj = raw.optJSONObject(i) ?: continue
                    val seasonNum = obj.optInt("season", obj.optInt("season_number", obj.optInt("number", 0)))
                    if (seasonNum <= 0) continue
                    val eps = mutableListOf<Int>()
                    when (val epRaw = obj.opt("episodes")) {
                        is JSONArray -> {
                            for (j in 0 until epRaw.length()) {
                                val ep = epRaw.opt(j)
                                val num = when (ep) {
                                    is Number -> ep.toInt()
                                    is String -> ep.toIntOrNull() ?: 0
                                    is JSONObject -> ep.optInt("episode", ep.optInt("episode_number", ep.optInt("number", 0)))
                                    else -> 0
                                }
                                if (num > 0) eps.add(num)
                            }
                        }
                        is Number -> {
                            val count = epRaw.toInt().coerceAtMost(200)
                            for (k in 1..count) eps.add(k)
                        }
                    }
                    if (eps.isEmpty()) {
                        val count = obj.optInt("episode_count", 0).coerceAtMost(200)
                        for (k in 1..count) eps.add(k)
                    }
                    if (eps.isNotEmpty()) result.add(SeasonEntry(seasonNum, eps.distinct().sorted()))
                }
            }
            is JSONObject -> {
                val keys = raw.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    val seasonNum = key.toIntOrNull() ?: continue
                    if (seasonNum <= 0) continue
                    val eps = mutableListOf<Int>()
                    when (val v = raw.opt(key)) {
                        is JSONArray -> {
                            for (j in 0 until v.length()) {
                                val n = v.optInt(j, 0)
                                if (n > 0) eps.add(n)
                            }
                        }
                        is Number -> {
                            val count = v.toInt().coerceAtMost(200)
                            for (k in 1..count) eps.add(k)
                        }
                    }
                    if (eps.isNotEmpty()) result.add(SeasonEntry(seasonNum, eps.distinct().sorted()))
                }
            }
        }
        return result.sortedBy { it.season }
    }

    private fun normalizeVibixItem(raw: JSONObject): CatalogTitle {
        val typeStr = (raw.optCleanString("type") ?: raw.optCleanString("tmdb_type") ?: "").lowercase()
        val hasSeasons = (raw.optJSONArray("seasons")?.length() ?: 0) > 0
        val isTv = typeStr.contains("сериал") || typeStr.contains("tv") || typeStr.contains("series") ||
            (typeStr.contains("аниме") && hasSeasons)
        val kp = raw.optCleanString("kp_id")?.takeIf { it.all(Char::isDigit) }
        val imdb = raw.optCleanString("imdb_id")?.takeIf { it.startsWith("tt") }
        val id = raw.optCleanString("bot_id") ?: raw.optCleanString("code") ?: raw.optCleanString("id") ?: "vx-${kp ?: raw.hashCode()}"
        val rating = formatRating(raw.optDouble("rating_kp", 0.0))
            ?: formatRating(raw.optDouble("rating_imdb", 0.0))
            ?: formatRating(raw.optDouble("rating_tmdb", 0.0))
        val year = raw.optInt("year", 0).takeIf { it > 1890 }
        val age = raw.optCleanString("age_rating")?.trimEnd('+')?.let { "$it+" }

        return CatalogTitle(
            id = id,
            source = "vibix",
            mediaType = if (isTv) "tv" else "movie",
            title = raw.optCleanString("title") ?: raw.optCleanString("title_ru") ?: raw.optCleanString("original_title") ?: "Без названия",
            originalTitle = raw.optCleanString("original_title"),
            year = year,
            rating = rating,
            runtime = formatRuntime(raw.optInt("runtime", 0)),
            countries = raw.optJSONArray("countries").toStringList(),
            genres = raw.optJSONArray("genres").toStringList(),
            cast = raw.optJSONArray("cast").toStringList().take(12),
            director = raw.optCleanString("director"),
            ageRating = age,
            description = raw.optCleanString("description") ?: raw.optCleanString("overview") ?: "",
            posterUrl = sanitizeHttpUrl(raw.optCleanString("poster") ?: raw.optCleanString("poster_url")),
            backdropUrl = sanitizeHttpUrl(raw.optCleanString("backdrop") ?: raw.optCleanString("backdrop_url")),
            kpId = kp,
            imdbId = imdb,
            altPlayer = AltPlayerData.fromJson(raw.optJSONObject("alt_player")),
            seasons = normalizeSeasons(raw.opt("seasons")),
            voiceovers = raw.optJSONArray("voiceovers").toStringList()
                .ifEmpty { raw.optJSONArray("languages").toStringList() },
        )
    }

    private fun normalizeMetadataItem(raw: JSONObject): CatalogTitle {
        val typeStr = (raw.optCleanString("media_type") ?: raw.optCleanString("type") ?: "").lowercase()
        val isTv = typeStr == "tv" || typeStr.contains("series") || typeStr.contains("сериал")
        val kp = raw.optCleanString("kp_id")?.takeIf { it.all(Char::isDigit) }
        val imdb = raw.optCleanString("imdb_id")?.takeIf { it.startsWith("tt") }
        val id = raw.optCleanString("kino_id") ?: raw.optCleanString("id") ?: "md-${kp ?: raw.optCleanString("tmdb_id") ?: raw.hashCode()}"
        val year = raw.optInt("year", 0).takeIf { it > 1890 }
            ?: raw.optCleanString("release_date")?.take(4)?.toIntOrNull()?.takeIf { it > 1890 }
        val rating = formatRating(raw.optDouble("rating_kp", 0.0))
            ?: formatRating(raw.optDouble("rating_tmdb", 0.0))
            ?: formatRating(raw.optDouble("rating_imdb", 0.0))
        val age = raw.optCleanString("age_rating")?.trimEnd('+')?.let { "$it+" }

        return CatalogTitle(
            id = id,
            source = "metadata",
            mediaType = if (isTv) "tv" else "movie",
            title = raw.optCleanString("title_ru") ?: raw.optCleanString("title") ?: raw.optCleanString("title_en") ?: raw.optCleanString("original_title") ?: "Без названия",
            originalTitle = raw.optCleanString("original_title") ?: raw.optCleanString("title_en"),
            year = year,
            rating = rating,
            runtime = formatRuntime(raw.optInt("runtime", 0)),
            countries = raw.optJSONArray("countries").toStringList(),
            genres = raw.optJSONArray("genres").toStringList(),
            cast = raw.optJSONArray("cast").toStringList().take(12),
            director = raw.optCleanString("director"),
            ageRating = age,
            description = raw.optCleanString("overview") ?: raw.optCleanString("description") ?: "",
            posterUrl = sanitizeHttpUrl(raw.optCleanString("poster_url") ?: raw.optCleanString("poster")),
            backdropUrl = sanitizeHttpUrl(raw.optCleanString("backdrop_url") ?: raw.optCleanString("backdrop")),
            kpId = kp,
            imdbId = imdb,
            altPlayer = AltPlayerData.fromJson(raw.optJSONObject("alt_player")),
            seasons = normalizeSeasons(raw.opt("seasons")),
            voiceovers = raw.optJSONArray("voiceovers").toStringList(),
        )
    }
}
