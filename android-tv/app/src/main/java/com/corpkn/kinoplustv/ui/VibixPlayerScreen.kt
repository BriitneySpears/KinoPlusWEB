package com.corpkn.kinoplustv.ui

import android.annotation.SuppressLint
import android.graphics.Color as AndroidColor
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.corpkn.kinoplustv.BuildConfig
import com.corpkn.kinoplustv.data.AltPlayerData
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.KinoApi
import com.corpkn.kinoplustv.data.sanitizeHttpUrl
import com.corpkn.kinoplustv.theme.KinoColors

private const val VIBIX_SDK_PRIMARY = "https://graphicslab.io/sdk/v2/rendex-sdk.min.js"
private const val VIBIX_SDK_FALLBACK = "https://alt.graphicslab.io/sdk/v2/rendex-sdk.min.js"

private sealed interface PlayerLoadState {
    data object Loading : PlayerLoadState
    data class Ready(val html: String, val key: String) : PlayerLoadState
    data object NotFound : PlayerLoadState
    data class Error(val message: String) : PlayerLoadState
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun VibixPlayerScreen(
    item: CatalogTitle,
    season: Int?,
    episode: Int?,
    onBack: () -> Unit,
) {
    var retryToken by remember { mutableIntStateOf(0) }
    var state by remember { mutableStateOf<PlayerLoadState>(PlayerLoadState.Loading) }
    var customView by remember { mutableStateOf<View?>(null) }
    var customViewCallback by remember { mutableStateOf<WebChromeClient.CustomViewCallback?>(null) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    val exitFullscreenIfActive: () -> Boolean = {
        val current = customView
        if (current != null) {
            customViewCallback?.onCustomViewHidden()
            customView = null
            customViewCallback = null
            true
        } else {
            false
        }
    }

    BackHandler {
        if (!exitFullscreenIfActive()) {
            onBack()
        }
    }

    LaunchedEffect(item.id, season, episode, retryToken) {
        state = PlayerLoadState.Loading
        val resolvedPlayer: AltPlayerData? = item.altPlayer
            ?.takeIf { hasUsableEmbed(it) }
            ?: if (!item.kpId.isNullOrBlank() || !item.imdbId.isNullOrBlank()) {
                try {
                    KinoApi.resolveVibixPlayer(item.kpId, item.imdbId)
                } catch (err: Exception) {
                    state = PlayerLoadState.Error(err.message ?: "Не удалось связаться с базой плеера")
                    return@LaunchedEffect
                }
            } else null

        if (resolvedPlayer == null || !hasUsableEmbed(resolvedPlayer)) {
            state = PlayerLoadState.NotFound
            return@LaunchedEffect
        }

        val html = buildVibixHtml(
            player = resolvedPlayer,
            mediaType = item.mediaType,
            season = season,
            episode = episode,
            posterUrl = item.posterUrl,
            title = item.title,
        )
        if (html == null) {
            state = PlayerLoadState.NotFound
        } else {
            state = PlayerLoadState.Ready(html, "${item.id}-${season ?: 0}-${episode ?: 0}-$retryToken")
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            runCatching {
                customViewCallback?.onCustomViewHidden()
                webViewRef?.apply {
                    stopLoading()
                    loadUrl("about:blank")
                    removeAllViews()
                    destroy()
                }
            }
            webViewRef = null
            customView = null
            customViewCallback = null
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
    ) {
        when (val current = state) {
            is PlayerLoadState.Ready -> {
                val baseOrigin = sanitizeHttpUrl(BuildConfig.SITE_BASE_URL) ?: "https://corpkn.com"
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT,
                            )
                            setBackgroundColor(AndroidColor.BLACK)
                            setLayerType(View.LAYER_TYPE_HARDWARE, null)
                            isFocusable = true
                            isFocusableInTouchMode = true

                            settings.apply {
                                javaScriptEnabled = true
                                domStorageEnabled = true
                                mediaPlaybackRequiresUserGesture = false
                                loadWithOverviewMode = true
                                useWideViewPort = true
                                setSupportZoom(false)
                                builtInZoomControls = false
                                displayZoomControls = false
                                cacheMode = WebSettings.LOAD_DEFAULT
                                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                                // Hardened security: block local file/content access and no JS bridge
                                allowFileAccess = false
                                allowContentAccess = false
                                @Suppress("DEPRECATION")
                                allowFileAccessFromFileURLs = false
                                @Suppress("DEPRECATION")
                                allowUniversalAccessFromFileURLs = false
                            }

                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                ): Boolean {
                                    val scheme = request?.url?.scheme?.lowercase().orEmpty()
                                    // Block non-http(s) schemes (intent:, file:, javascript:, etc.)
                                    return scheme != "https" && scheme != "http"
                                }
                            }

                            webChromeClient = object : WebChromeClient() {
                                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                                    if (view == null) return
                                    if (customView != null) {
                                        callback?.onCustomViewHidden()
                                        return
                                    }
                                    customView = view
                                    customViewCallback = callback
                                }

                                override fun onHideCustomView() {
                                    customView = null
                                    customViewCallback = null
                                }
                            }

                            tag = current.key
                            loadDataWithBaseURL(baseOrigin, current.html, "text/html", "UTF-8", null)
                            webViewRef = this
                        }
                    },
                    update = { view ->
                        if (view.tag != current.key) {
                            view.tag = current.key
                            view.loadDataWithBaseURL(baseOrigin, current.html, "text/html", "UTF-8", null)
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            PlayerLoadState.Loading -> {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier.align(Alignment.Center)
                ) {
                    CircularProgressIndicator(
                        color = KinoColors.Yellow,
                        modifier = Modifier.size(44.dp)
                    )
                    Text(
                        text = "Загружаем плеер...",
                        color = KinoColors.TextSecondary,
                        fontSize = 15.sp
                    )
                }
            }

            PlayerLoadState.NotFound -> {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier
                        .align(Alignment.Center)
                        .clip(RoundedCornerShape(24.dp))
                        .background(KinoColors.Surface)
                        .border(1.dp, KinoColors.Border, RoundedCornerShape(24.dp))
                        .padding(32.dp)
                ) {
                    Text(
                        text = "Видео пока недоступно",
                        color = KinoColors.TextPrimary,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Для этого тайтла источник в базе Vibix пока не найден.",
                        color = KinoColors.TextSecondary,
                        fontSize = 14.sp,
                        textAlign = TextAlign.Center
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TvButton(label = "Проверить снова", accent = true, onClick = { retryToken++ })
                        TvButton(label = "Назад", onClick = onBack)
                    }
                }
            }

            is PlayerLoadState.Error -> {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier
                        .align(Alignment.Center)
                        .clip(RoundedCornerShape(24.dp))
                        .background(KinoColors.Surface)
                        .border(1.dp, KinoColors.Border, RoundedCornerShape(24.dp))
                        .padding(32.dp)
                ) {
                    Text(
                        text = "Ошибка загрузки плеера",
                        color = KinoColors.TextPrimary,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = current.message,
                        color = KinoColors.TextSecondary,
                        fontSize = 14.sp,
                        textAlign = TextAlign.Center
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TvButton(label = "Повторить", accent = true, onClick = { retryToken++ })
                        TvButton(label = "Назад", onClick = onBack)
                    }
                }
            }
        }

        // Fullscreen custom view overlay if WebView requests fullscreen video
        val fullscreenView = customView
        if (fullscreenView != null) {
            AndroidView(
                factory = { ctx ->
                    FrameLayout(ctx).apply {
                        setBackgroundColor(AndroidColor.BLACK)
                        (fullscreenView.parent as? ViewGroup)?.removeView(fullscreenView)
                        addView(
                            fullscreenView,
                            FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT,
                            )
                        )
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        // Subtle floating back control (also works via TV remote Back button)
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(20.dp)
        ) {
            TvButton(
                label = "← Назад",
                onClick = {
                    if (!exitFullscreenIfActive()) {
                        onBack()
                    }
                }
            )
        }
    }
}

private fun hasUsableEmbed(player: AltPlayerData): Boolean {
    val pubId = player.publisherId?.filter(Char::isDigit).orEmpty()
    val dataType = (player.embedType ?: player.dataType).orEmpty().trim()
    val dataId = (player.embedId ?: player.dataId).orEmpty().trim()
    val iframe = sanitizeHttpUrl(player.iframeUrl)
    return (pubId.isNotEmpty() && dataType.isNotEmpty() && dataId.isNotEmpty()) || iframe != null
}

private fun htmlEscape(raw: String): String = raw
    .replace("&", "&amp;")
    .replace("<", "&lt;")
    .replace(">", "&gt;")
    .replace("\"", "&quot;")
    .replace("'", "&#39;")

private fun buildVibixHtml(
    player: AltPlayerData,
    mediaType: String,
    season: Int?,
    episode: Int?,
    posterUrl: String?,
    title: String,
): String? {
    val pubId = player.publisherId?.filter(Char::isDigit).orEmpty()
    val dataType = (player.embedType ?: player.dataType).orEmpty()
        .filter { it.isLetterOrDigit() || it == '_' || it == '-' }
    val dataId = (player.embedId ?: player.dataId).orEmpty()
        .filter { it.isLetterOrDigit() || it == '_' || it == '-' }
    val safeIframe = sanitizeHttpUrl(player.iframeUrl)
    val safePoster = sanitizeHttpUrl(posterUrl)

    val bodyHtml = if (pubId.isNotEmpty() && dataType.isNotEmpty() && dataId.isNotEmpty()) {
        val attrs = buildString {
            append("""data-publisher-id="${htmlEscape(pubId)}" """)
            append("""data-type="${htmlEscape(dataType)}" """)
            append("""data-id="${htmlEscape(dataId)}" """)
            append("""data-design="5" data-width="100%" data-height="100%" """)
            if (mediaType == "tv" && season != null && season > 0) {
                append("""data-season="$season" """)
            }
            if (mediaType == "tv" && episode != null && episode > 0) {
                append("""data-episodes="$episode" """)
            }
            if (safePoster != null) {
                append("""data-poster="${htmlEscape(safePoster)}" """)
            }
        }
        """
        <div id="player"><ins $attrs></ins></div>
        <script>
          (function () {
            function initSdk() {
              try {
                var sdk = window.RendexSDK || window.rendexSDK;
                if (sdk && typeof sdk.init === 'function') { sdk.init(); }
              } catch (e) {}
            }
            function loadScript(src, onFail) {
              var s = document.createElement('script');
              s.src = src;
              s.async = true;
              s.referrerPolicy = 'strict-origin-when-cross-origin';
              s.onload = initSdk;
              s.onerror = onFail || function () {};
              document.head.appendChild(s);
            }
            loadScript('${VIBIX_SDK_PRIMARY}', function () {
              loadScript('${VIBIX_SDK_FALLBACK}');
            });
          })();
        </script>
        """.trimIndent()
    } else if (safeIframe != null) {
        """
        <iframe
          src="${htmlEscape(safeIframe)}"
          title="${htmlEscape(title)}"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin">
        </iframe>
        """.trimIndent()
    } else {
        return null
    }

    return """
    <!DOCTYPE html>
    <html lang="ru">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
      <style>
        html, body, #player, iframe {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
          background: #000;
          overflow: hidden;
          border: 0;
        }
      </style>
    </head>
    <body>
      $bodyHtml
    </body>
    </html>
    """.trimIndent()
}
