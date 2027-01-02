package com.corpkn.kinoplustv.data

import com.corpkn.kinoplustv.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Interceptor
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

data class PartnerPageResult(
    val items: List<CatalogTitle>,
    val total: Int,
    val limit: Int,
    val offset: Int,
    val hasMore: Boolean,
)

object KinoApi {
    private const val API_BASE = "https://ikino.plus/api"

    private val partnerOrigin: String by lazy {
        val raw = sanitizeHttpUrl(BuildConfig.SITE_BASE_URL) ?: "https://corpkn.com"
        raw.trimEnd('/')
    }

    private val ikinoOriginInterceptor = Interceptor { chain ->
        val original = chain.request()
        val host = original.url.host.lowercase(Locale.US)
        val isIkino = host == "ikino.plus" || host.endsWith(".ikino.plus")
        if (isIkino) {
            val req = original.newBuilder()
                .header("Origin", partnerOrigin)
                .header("Referer", "$partnerOrigin/")
                .build()
            chain.proceed(req)
        } else {
            chain.proceed(original)
        }
    }

    val httpClient: OkHttpClient = OkHttpClient.Builder()
        .addInterceptor(ikinoOriginInterceptor)
        .followRedirects(true)
        .followSslRedirects(true)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    // Dedicated client for streaming with longer read timeout
    val streamHttpClient: OkHttpClient = httpClient.newBuilder()
        .readTimeout(60, TimeUnit.SECONDS)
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

    suspend fun fetchPartnerCatalog(
        type: String = "all",
        query: String? = null,
        limit: Int = 60,
        offset: Int = 0,
    ): PartnerPageResult {
        val params = mutableListOf(
            "type=${enc(type)}",
            "limit=${limit.coerceIn(1, 100)}",
            "offset=${offset.coerceAtLeast(0)}",
        )
        val q = query?.trim().orEmpty()
        if (q.isNotEmpty()) {
            params.add("q=${enc(q)}")
        }
        val json = getJson("$API_BASE/partner/catalog?${params.joinToString("&")}")
        val arr = json.optJSONArray("items") ?: JSONArray()
        val forceAnime = type == "anime"
        val items = buildList {
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(normalizePartnerItem(it, forceAnime)) }
            }
        }
        return PartnerPageResult(
            items = items,
            total = json.optInt("total", items.size),
            limit = json.optInt("limit", limit),
            offset = json.optInt("offset", offset),
            hasMore = json.optBoolean("has_more", false),
        )
    }

    suspend fun fetchPartnerAnime(
        query: String? = null,
        limit: Int = 60,
        offset: Int = 0,
    ): PartnerPageResult {
        val params = mutableListOf(
            "limit=${limit.coerceIn(1, 100)}",
            "offset=${offset.coerceAtLeast(0)}",
        )
        val q = query?.trim().orEmpty()
        if (q.isNotEmpty()) {
            params.add("q=${enc(q)}")
        }
        val json = getJson("$API_BASE/partner/anime?${params.joinToString("&")}")
        val arr = json.optJSONArray("items") ?: JSONArray()
        val items = buildList {
            for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(normalizePartnerItem(it, forceAnime = true)) }
            }
        }
        return PartnerPageResult(
            items = items,
            total = json.optInt("total", items.size),
            limit = json.optInt("limit", limit),
            offset = json.optInt("offset", offset),
            hasMore = json.optBoolean("has_more", false),
        )
    }

    suspend fun fetchPartnerTitle(id: String): CatalogTitle? {
        val clean = id.trim()
        if (clean.isEmpty()) return null
        val json = getJson("$API_BASE/partner/title/${enc(clean)}")
        if (json.has("found") && !json.optBoolean("found", false)) return null
        return json.optJSONObject("item")?.let { normalizePartnerItem(it) }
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

    suspend fun fetchMetadataItem(id: String): CatalogTitle? {
        val json = getJson("$API_BASE/metadata/item/${enc(id)}")
        return json.optJSONObject("item")?.let(::normalizeMetadataItem)
    }

    fun mergePartnerAndMetadata(
        partnerItems: List<CatalogTitle>,
        metadataItems: List<CatalogTitle>,
    ): List<CatalogTitle> {
        val result = mutableListOf<CatalogTitle>()
        val kpSet = mutableSetOf<String>()
        val imdbSet = mutableSetOf<String>()
        val idSet = mutableSetOf<String>()

        for (item in partnerItems) {
            if (!idSet.add(item.id)) continue
            item.kpId?.let(kpSet::add)
            item.imdbId?.let(imdbSet::add)
            result.add(item)
        }
        for (item in metadataItems) {
            if (item.kpId != null && kpSet.contains(item.kpId)) continue
            if (item.imdbId != null && imdbSet.contains(item.imdbId)) continue
            if (!idSet.add(item.id)) continue
            item.kpId?.let(kpSet::add)
            item.imdbId?.let(imdbSet::add)
            result.add(item)
        }
        return result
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
                    val seasonNum = obj.optInt("season", obj.optInt("season_number", obj.optInt("number", 1)))
                    if (seasonNum <= 0) continue
                    val eps = mutableListOf<Int>()
                    val epItems = mutableListOf<EpisodeStreamEntry>()
                    when (val epRaw = obj.opt("episodes")) {
                        is JSONArray -> {
                            for (j in 0 until epRaw.length()) {
                                val ep = epRaw.opt(j)
                                when (ep) {
                                    is Number -> {
                                        val num = ep.toInt()
                                        if (num > 0) eps.add(num)
                                    }
                                    is String -> {
                                        val num = ep.toIntOrNull() ?: 0
                                        if (num > 0) eps.add(num)
                                    }
                                    is JSONObject -> {
                                        val rawNum = ep.optInt(
                                            "episode",
                                            ep.optInt(
                                                "episode_number",
                                                ep.optInt("number", ep.optInt("ep", j + 1))
                                            )
                                        )
                                        val epNum = if (rawNum > 0) rawNum else j + 1
                                        eps.add(epNum)
                                        val url = sanitizeHttpUrl(
                                            ep.optCleanString("url")
                                                ?: ep.optCleanString("stream_url")
                                                ?: ep.optCleanString("video_url")
                                        )
                                        val tracks = (ep.optJSONArray("audio_tracks")
                                            ?: ep.optJSONArray("tracks")).toAudioTrackList()
                                        if (url != null || tracks.isNotEmpty()) {
                                            epItems.add(
                                                EpisodeStreamEntry(
                                                    episode = epNum,
                                                    title = ep.optCleanString("title") ?: ep.optCleanString("name"),
                                                    url = url ?: tracks.firstOrNull()?.url,
                                                    audioTracks = tracks,
                                                )
                                            )
                                        }
                                    }
                                }
                            }
                        }
                        is Number -> {
                            val count = epRaw.toInt().coerceAtMost(300)
                            for (k in 1..count) eps.add(k)
                        }
                    }
                    if (eps.isEmpty()) {
                        val count = obj.optInt("episode_count", 0).coerceAtMost(300)
                        for (k in 1..count) eps.add(k)
                    }
                    if (eps.isNotEmpty()) {
                        val dedupedItems = epItems
                            .associateBy { it.episode }
                            .values
                            .sortedBy { it.episode }
                        result.add(
                            SeasonEntry(
                                season = seasonNum,
                                episodes = eps.distinct().sorted(),
                                episodeItems = dedupedItems,
                            )
                        )
                    }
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
                            val count = v.toInt().coerceAtMost(300)
                            for (k in 1..count) eps.add(k)
                        }
                    }
                    if (eps.isNotEmpty()) result.add(SeasonEntry(seasonNum, eps.distinct().sorted()))
                }
            }
        }
        return result.sortedBy { it.season }
    }

    private fun normalizePartnerItem(raw: JSONObject, forceAnime: Boolean = false): CatalogTitle {
        val rawType = (raw.optCleanString("media_type") ?: raw.optCleanString("type") ?: "").lowercase(Locale.US)
        val seasons = normalizeSeasons(raw.opt("seasons"))
        val totalEpisodes = seasons.sumOf { it.episodes.size }
        val isAnime = forceAnime ||
            rawType.contains("anime") ||
            rawType.contains("аниме") ||
            raw.optBoolean("is_anime", false)
        val isTv = rawType.contains("series") ||
            rawType.contains("сериал") ||
            rawType == "tv" ||
            seasons.size > 1 ||
            totalEpisodes > 1 ||
            (isAnime && seasons.isNotEmpty() && rawType != "movie" && rawType != "film")

        val kp = raw.optCleanString("kp_id")?.takeIf { it.all(Char::isDigit) }
        val imdb = raw.optCleanString("imdb_id")?.takeIf { it.startsWith("tt") }
        val id = raw.optCleanString("bot_id")
            ?: raw.optCleanString("id")
            ?: raw.optCleanString("code")
            ?: raw.optCleanString("kino_id")
            ?: (kp?.let { "kp-$it" } ?: "pt-${raw.hashCode()}")

        val rating = formatRating(raw.optDouble("rating_kp", 0.0))
            ?: formatRating(raw.optDouble("rating_imdb", 0.0))
            ?: formatRating(raw.optDouble("rating_tmdb", 0.0))
            ?: formatRating(raw.optDouble("rating", 0.0))

        val year = raw.optInt("year", 0).takeIf { it > 1890 }
            ?: raw.optCleanString("release_date")?.take(4)?.toIntOrNull()?.takeIf { it > 1890 }

        val runtimeMins = raw.optInt("runtime", raw.optInt("duration", 0))
        val age = raw.optCleanString("age_rating")?.trimEnd('+')?.let { "$it+" }
        val topStreamUrl = sanitizeHttpUrl(
            raw.optCleanString("stream_url")
                ?: raw.optCleanString("video_url")
                ?: raw.optCleanString("url")
        )
        val topAudioTracks = raw.optJSONArray("audio_tracks").toAudioTrackList()

        val voiceovers = linkedSetOf<String>()
        voiceovers.addAll(raw.optJSONArray("voiceovers").toStringList())
        if (voiceovers.isEmpty()) {
            voiceovers.addAll(raw.optJSONArray("languages").toStringList())
        }
        seasons.forEach { s ->
            s.episodeItems.forEach { ep ->
                ep.audioTracks.forEach { tr -> if (tr.label.isNotBlank()) voiceovers.add(tr.label) }
            }
        }
        topAudioTracks.forEach { tr -> if (tr.label.isNotBlank()) voiceovers.add(tr.label) }

        return CatalogTitle(
            id = id,
            source = "partner",
            mediaType = if (isTv) "tv" else "movie",
            isAnime = isAnime,
            title = raw.optCleanString("title_ru")
                ?: raw.optCleanString("title")
                ?: raw.optCleanString("name_ru")
                ?: raw.optCleanString("name")
                ?: raw.optCleanString("original_title")
                ?: "Без названия",
            originalTitle = raw.optCleanString("original_title") ?: raw.optCleanString("title_en"),
            year = year,
            rating = rating,
            runtime = formatRuntime(runtimeMins),
            countries = raw.optJSONArray("countries").toStringList(),
            genres = raw.optJSONArray("genres").toStringList(),
            cast = raw.optJSONArray("cast").toStringList().take(12),
            director = raw.optCleanString("director"),
            ageRating = age,
            description = raw.optCleanString("description") ?: raw.optCleanString("overview") ?: "",
            posterUrl = sanitizeHttpUrl(raw.optCleanString("poster_url") ?: raw.optCleanString("poster")),
            backdropUrl = sanitizeHttpUrl(raw.optCleanString("backdrop_url") ?: raw.optCleanString("backdrop")),
            kpId = kp,
            imdbId = imdb,
            seasons = seasons,
            voiceovers = voiceovers.toList(),
            streamUrl = topStreamUrl,
            audioTracks = topAudioTracks,
        )
    }

    private fun normalizeMetadataItem(raw: JSONObject): CatalogTitle {
        val typeStr = (raw.optCleanString("media_type") ?: raw.optCleanString("type") ?: "").lowercase(Locale.US)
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
            title = raw.optCleanString("title_ru")
                ?: raw.optCleanString("title")
                ?: raw.optCleanString("title_en")
                ?: raw.optCleanString("original_title")
                ?: "Без названия",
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
            seasons = normalizeSeasons(raw.opt("seasons")),
            voiceovers = raw.optJSONArray("voiceovers").toStringList(),
        )
    }
}
