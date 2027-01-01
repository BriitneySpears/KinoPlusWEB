package com.corpkn.kinoplustv.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class LocalStore(context: Context) {
    private val prefs = context.getSharedPreferences("kino_plus_tv_store", Context.MODE_PRIVATE)

    fun loadSession(): UserSession? {
        val raw = prefs.getString(KEY_SESSION, null) ?: return null
        return runCatching { UserSession.fromJson(JSONObject(raw)) }.getOrNull()
    }

    fun saveSession(session: UserSession?) {
        prefs.edit().apply {
            if (session == null) remove(KEY_SESSION)
            else putString(KEY_SESSION, session.toJson().toString())
        }.apply()
    }

    fun loadFavorites(): List<CatalogTitle> {
        val raw = prefs.getString(KEY_FAVORITES, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { CatalogTitle.fromJson(it)?.let(::add) }
                }
            }
        }.getOrDefault(emptyList())
    }

    fun saveFavorites(items: List<CatalogTitle>) {
        val arr = JSONArray().apply { items.forEach { put(it.toJson()) } }
        prefs.edit().putString(KEY_FAVORITES, arr.toString()).apply()
    }

    fun loadHistory(): List<WatchHistoryItem> {
        val raw = prefs.getString(KEY_HISTORY, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    arr.optJSONObject(i)?.let { WatchHistoryItem.fromJson(it)?.let(::add) }
                }
            }
        }.getOrDefault(emptyList())
    }

    fun saveHistory(items: List<WatchHistoryItem>) {
        val arr = JSONArray().apply { items.take(20).forEach { put(it.toJson()) } }
        prefs.edit().putString(KEY_HISTORY, arr.toString()).apply()
    }

    companion object {
        private const val KEY_SESSION = "session_v1"
        private const val KEY_FAVORITES = "favorites_v1"
        private const val KEY_HISTORY = "history_v1"
    }
}
