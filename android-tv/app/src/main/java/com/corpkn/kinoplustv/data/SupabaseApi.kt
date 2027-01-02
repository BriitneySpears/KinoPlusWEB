package com.corpkn.kinoplustv.data

import com.corpkn.kinoplustv.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object SupabaseApi {
    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()
    private val supabaseUrl = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val publishableKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY.trim()
    private val siteBaseUrl = BuildConfig.SITE_BASE_URL.trimEnd('/')

    val isConfigured: Boolean
        get() = supabaseUrl.isNotBlank() && publishableKey.isNotBlank()

    private fun enc(value: String): String =
        URLEncoder.encode(value, Charsets.UTF_8.name())

    private fun isoNow(millis: Long = System.currentTimeMillis()): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(millis))
    }

    // Request 6-digit login code directly through corpkn.com Resend endpoint
    suspend fun sendOtpCode(email: String, name: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("email", email.trim().lowercase())
                if (name.isNotBlank()) put("name", name.trim())
            }
            val req = Request.Builder()
                .url("$siteBaseUrl/api/auth/send-code")
                .post(payload.toString().toRequestBody(JSON_TYPE))
                .build()

            KinoApi.httpClient.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                val json = runCatching { JSONObject(text) }.getOrNull()
                if (!res.isSuccessful || json?.optBoolean("ok", false) != true) {
                    val msg = json?.optCleanString("error") ?: "Не удалось отправить код (${res.code})"
                    throw IllegalStateException(msg)
                }
            }
        }
    }

    // Verify 6-digit email OTP directly with Supabase Auth
    suspend fun verifyOtpCode(email: String, token: String): Result<UserSession> = withContext(Dispatchers.IO) {
        runCatching {
            if (!isConfigured) throw IllegalStateException("Supabase не настроен в этой сборке")
            val payload = JSONObject().apply {
                put("email", email.trim().lowercase())
                put("token", token.trim())
                put("type", "email")
            }
            val req = Request.Builder()
                .url("$supabaseUrl/auth/v1/verify")
                .header("apikey", publishableKey)
                .header("Content-Type", "application/json")
                .post(payload.toString().toRequestBody(JSON_TYPE))
                .build()

            KinoApi.httpClient.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                val json = runCatching { JSONObject(text) }.getOrNull()
                if (!res.isSuccessful || json == null) {
                    throw IllegalStateException("Неверный или устаревший код")
                }
                val accessToken = json.optCleanString("access_token")
                    ?: throw IllegalStateException("Не удалось получить сессию")
                val refreshToken = json.optString("refresh_token", "")
                val userObj = json.optJSONObject("user")
                    ?: throw IllegalStateException("Не удалось получить данные профиля")
                val userId = userObj.optCleanString("id") ?: throw IllegalStateException("Нет ID пользователя")
                val userEmail = userObj.optCleanString("email") ?: email.trim().lowercase()
                val metaName = userObj.optJSONObject("user_metadata")?.optCleanString("display_name")
                val displayName = loadDisplayName(userId, accessToken)
                    ?: metaName
                    ?: userEmail.substringBefore("@")
                UserSession(userId, userEmail, displayName, accessToken, refreshToken)
            }
        }
    }

    private fun loadDisplayName(userId: String, accessToken: String): String? {
        if (!isConfigured) return null
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/profiles?id=eq.${enc(userId)}&select=display_name")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer $accessToken")
            .get()
            .build()
        return runCatching {
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use null
                val arr = JSONArray(res.body?.string().orEmpty())
                arr.optJSONObject(0)?.optCleanString("display_name")
            }
        }.getOrNull()
    }

    suspend fun fetchCachedTrending(category: String, limit: Int = 20): List<CatalogTitle> = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext emptyList()
        val filter = if (category == "all") {
            "is_trending=eq.true&trending_category=eq.all"
        } else {
            "is_trending=eq.true&media_type=eq.${enc(category)}"
        }
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/catalog_cache?$filter&select=payload&order=trending_rank.asc.nullslast,updated_at.desc&limit=$limit")
            .header("apikey", publishableKey)
            .get()
            .build()
        runCatching {
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use emptyList()
                val arr = JSONArray(res.body?.string().orEmpty())
                buildList {
                    for (i in 0 until arr.length()) {
                        arr.optJSONObject(i)?.optJSONObject("payload")?.let {
                            CatalogTitle.fromJson(it)?.let(::add)
                        }
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun loadFavorites(session: UserSession): List<CatalogTitle> = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext emptyList()
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/favorites?user_id=eq.${enc(session.userId)}&select=payload&order=created_at.desc&limit=200")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .get()
            .build()
        runCatching {
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use emptyList()
                val arr = JSONArray(res.body?.string().orEmpty())
                buildList {
                    for (i in 0 until arr.length()) {
                        arr.optJSONObject(i)?.optJSONObject("payload")?.let {
                            CatalogTitle.fromJson(it)?.let(::add)
                        }
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun upsertFavorite(session: UserSession, item: CatalogTitle) = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext
        val body = JSONObject().apply {
            put("user_id", session.userId)
            put("title_id", item.id)
            put("source", item.source)
            put("payload", item.toJson())
        }
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/favorites?on_conflict=user_id,title_id")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .header("Prefer", "resolution=merge-duplicates")
            .post(body.toString().toRequestBody(JSON_TYPE))
            .build()
        runCatching { KinoApi.httpClient.newCall(req).execute().close() }
    }

    suspend fun deleteFavorite(session: UserSession, titleId: String) = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/favorites?user_id=eq.${enc(session.userId)}&title_id=eq.${enc(titleId)}")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .delete()
            .build()
        runCatching { KinoApi.httpClient.newCall(req).execute().close() }
    }

    suspend fun loadHistory(session: UserSession): List<WatchHistoryItem> = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext emptyList()
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/watch_history?user_id=eq.${enc(session.userId)}&select=title_id,source,media_type,title,year,poster_url,kp_id,imdb_id,season,episode,watched_at&order=watched_at.desc&limit=20")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .get()
            .build()
        runCatching {
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use emptyList()
                val arr = JSONArray(res.body?.string().orEmpty())
                buildList {
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        val id = obj.optCleanString("title_id") ?: continue
                        val title = obj.optCleanString("title") ?: continue
                        add(
                            WatchHistoryItem(
                                id = id,
                                source = if (obj.optString("source") == "partner") "partner" else "metadata",
                                mediaType = if (obj.optString("media_type") == "tv") "tv" else "movie",
                                title = title,
                                year = obj.optInt("year", 0).takeIf { it > 1890 },
                                posterUrl = sanitizeHttpUrl(obj.optCleanString("poster_url")),
                                kpId = obj.optCleanString("kp_id"),
                                imdbId = obj.optCleanString("imdb_id"),
                                season = obj.optInt("season", 0).takeIf { it > 0 },
                                episode = obj.optInt("episode", 0).takeIf { it > 0 },
                                watchedAt = System.currentTimeMillis() - i,
                            )
                        )
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun upsertHistory(session: UserSession, entry: WatchHistoryItem) = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext
        val body = JSONObject().apply {
            put("user_id", session.userId)
            put("title_id", entry.id)
            put("source", entry.source)
            put("media_type", entry.mediaType)
            put("title", entry.title)
            if (entry.year != null) put("year", entry.year) else put("year", JSONObject.NULL)
            if (entry.posterUrl != null) put("poster_url", entry.posterUrl) else put("poster_url", JSONObject.NULL)
            if (entry.kpId != null) put("kp_id", entry.kpId) else put("kp_id", JSONObject.NULL)
            if (entry.imdbId != null) put("imdb_id", entry.imdbId) else put("imdb_id", JSONObject.NULL)
            if (entry.season != null) put("season", entry.season) else put("season", JSONObject.NULL)
            if (entry.episode != null) put("episode", entry.episode) else put("episode", JSONObject.NULL)
            put("watched_at", isoNow(entry.watchedAt))
        }
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/watch_history?on_conflict=user_id,title_id")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .header("Prefer", "resolution=merge-duplicates")
            .post(body.toString().toRequestBody(JSON_TYPE))
            .build()
        runCatching { KinoApi.httpClient.newCall(req).execute().close() }
    }

    // --- Multi-Profile ("Кто смотрит?") CRUD ---

    suspend fun loadUserProfiles(session: UserSession): List<UserSubProfile> = withContext(Dispatchers.IO) {
        if (!isConfigured) return@withContext emptyList()
        val req = Request.Builder()
            .url("$supabaseUrl/rest/v1/user_profiles?user_id=eq.${enc(session.userId)}&select=id,user_id,name,avatar_color,is_kids,sort_order&order=sort_order.asc,created_at.asc&limit=6")
            .header("apikey", publishableKey)
            .header("Authorization", "Bearer ${session.accessToken}")
            .get()
            .build()
        runCatching {
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@use emptyList()
                val arr = JSONArray(res.body?.string().orEmpty())
                buildList {
                    for (i in 0 until arr.length()) {
                        UserSubProfile.fromJson(arr.optJSONObject(i))?.let(::add)
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun createUserProfile(
        session: UserSession,
        name: String,
        avatarColor: String,
        isKids: Boolean,
        sortOrder: Int,
    ): Result<UserSubProfile> = withContext(Dispatchers.IO) {
        runCatching {
            if (!isConfigured) throw IllegalStateException("Supabase не настроен в этой сборке")
            val cleanName = name.trim().take(24)
            if (cleanName.isEmpty()) throw IllegalStateException("Введите имя профиля")
            val body = JSONObject().apply {
                put("user_id", session.userId)
                put("name", cleanName)
                put("avatar_color", sanitizeProfileColorHex(avatarColor))
                put("is_kids", isKids)
                put("sort_order", sortOrder.coerceAtLeast(0))
                put("updated_at", isoNow())
            }
            val req = Request.Builder()
                .url("$supabaseUrl/rest/v1/user_profiles?select=id,user_id,name,avatar_color,is_kids,sort_order")
                .header("apikey", publishableKey)
                .header("Authorization", "Bearer ${session.accessToken}")
                .header("Prefer", "return=representation")
                .post(body.toString().toRequestBody(JSON_TYPE))
                .build()
            KinoApi.httpClient.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = if (text.contains("Максимум 6")) {
                        "Можно создать не более 6 профилей"
                    } else {
                        "Не удалось сохранить профиль (${res.code})"
                    }
                    throw IllegalStateException(msg)
                }
                val arr = JSONArray(text)
                UserSubProfile.fromJson(arr.optJSONObject(0))
                    ?: throw IllegalStateException("Не удалось прочитать созданный профиль")
            }
        }
    }

    suspend fun deleteUserProfile(session: UserSession, profileId: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            if (!isConfigured) throw IllegalStateException("Supabase не настроен в этой сборке")
            val req = Request.Builder()
                .url("$supabaseUrl/rest/v1/user_profiles?id=eq.${enc(profileId)}&user_id=eq.${enc(session.userId)}")
                .header("apikey", publishableKey)
                .header("Authorization", "Bearer ${session.accessToken}")
                .delete()
                .build()
            KinoApi.httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    throw IllegalStateException("Не удалось удалить профиль (${res.code})")
                }
            }
        }
    }
}
