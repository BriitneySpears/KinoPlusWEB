package com.corpkn.kinoplustv.ui

import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.corpkn.kinoplustv.data.AudioTrack
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.EpisodeStreamEntry
import com.corpkn.kinoplustv.data.KinoApi
import com.corpkn.kinoplustv.data.sanitizeHttpUrl
import com.corpkn.kinoplustv.theme.KinoColors
import kotlinx.coroutines.delay
import java.util.Locale

private sealed interface StreamLoadState {
    data object Resolving : StreamLoadState
    data class Ready(
        val streamUrl: String,
        val tracks: List<AudioTrack>,
        val selectedTrackLabel: String?,
        val episodeTitle: String?,
    ) : StreamLoadState

    data object NotFound : StreamLoadState
    data class Error(val message: String) : StreamLoadState
}

@OptIn(UnstableApi::class)
@Composable
fun StreamPlayerScreen(
    initialItem: CatalogTitle,
    initialSeason: Int?,
    initialEpisode: Int?,
    initialTrackLabel: String?,
    onEpisodeChanged: (season: Int, episode: Int) -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    var item by remember(initialItem.id) { mutableStateOf(initialItem) }
    var currentSeason by remember(initialItem.id, initialSeason) {
        mutableIntStateOf(initialSeason ?: initialItem.seasons.firstOrNull()?.season ?: 1)
    }
    var currentEpisode by remember(initialItem.id, initialEpisode) {
        mutableIntStateOf(initialEpisode ?: initialItem.seasons.firstOrNull()?.episodes?.firstOrNull() ?: 1)
    }
    var selectedTrackLabel by remember(initialItem.id, initialTrackLabel) {
        mutableStateOf(initialTrackLabel)
    }
    var retryToken by remember { mutableIntStateOf(0) }
    var loadState by remember { mutableStateOf<StreamLoadState>(StreamLoadState.Resolving) }

    var isPlaying by remember { mutableStateOf(false) }
    var isBuffering by remember { mutableStateOf(true) }
    var playbackError by remember { mutableStateOf<String?>(null) }
    var positionMs by remember { mutableLongStateOf(0L) }
    var durationMs by remember { mutableLongStateOf(0L) }
    var controlsVisible by remember { mutableStateOf(true) }
    var interactionTick by remember { mutableIntStateOf(0) }
    val rootFocusRequester = remember { FocusRequester() }

    val exoPlayer = remember(context) {
        val dataSourceFactory = OkHttpDataSource.Factory(KinoApi.streamHttpClient)
            .setUserAgent("Mozilla/5.0 (Linux; Android TV) KinoPlusTV/1.0")
        ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .build()
            .apply {
                playWhenReady = true
            }
    }

    DisposableEffect(exoPlayer) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(playing: Boolean) {
                isPlaying = playing
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                isBuffering = playbackState == Player.STATE_BUFFERING
                if (playbackState == Player.STATE_READY) {
                    playbackError = null
                    durationMs = exoPlayer.duration.coerceAtLeast(0L)
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                isBuffering = false
                playbackError = "Не удалось воспроизвести видеопоток. Попробуйте сменить озвучку или повторить попытку."
                controlsVisible = true
            }
        }
        exoPlayer.addListener(listener)
        onDispose {
            exoPlayer.removeListener(listener)
            exoPlayer.release()
        }
    }

    // Resolve stream URL (enrich from partner API if missing)
    LaunchedEffect(initialItem.id, currentSeason, currentEpisode, selectedTrackLabel, retryToken) {
        playbackError = null
        loadState = StreamLoadState.Resolving

        var activeItem = item
        if (!activeItem.hasStreamPlayer) {
            val lookupKeys = listOfNotNull(
                activeItem.id.takeIf { activeItem.source == "partner" },
                activeItem.kpId,
                activeItem.imdbId,
                activeItem.id,
            ).distinct()

            var resolved: CatalogTitle? = null
            for (key in lookupKeys) {
                val found = runCatching { KinoApi.fetchPartnerTitle(key) }.getOrNull()
                if (found != null && found.hasStreamPlayer) {
                    resolved = found
                    break
                }
            }
            if (resolved != null) {
                activeItem = activeItem.copy(
                    source = "partner",
                    isAnime = resolved.isAnime || activeItem.isAnime,
                    seasons = resolved.seasons.ifEmpty { activeItem.seasons },
                    voiceovers = resolved.voiceovers.ifEmpty { activeItem.voiceovers },
                    streamUrl = resolved.streamUrl ?: activeItem.streamUrl,
                    audioTracks = resolved.audioTracks.ifEmpty { activeItem.audioTracks },
                )
                item = activeItem
                if (activeItem.seasons.isNotEmpty() &&
                    activeItem.seasons.none { it.season == currentSeason }
                ) {
                    currentSeason = activeItem.seasons.first().season
                    currentEpisode = activeItem.seasons.first().episodes.firstOrNull() ?: 1
                }
            }
        }

        val seasonObj = activeItem.seasons.firstOrNull { it.season == currentSeason }
            ?: activeItem.seasons.firstOrNull()
        val epEntry: EpisodeStreamEntry? = seasonObj?.episodeItems
            ?.firstOrNull { it.episode == currentEpisode }
            ?: seasonObj?.episodeItems?.firstOrNull()

        val tracks: List<AudioTrack> = when {
            epEntry != null && epEntry.audioTracks.isNotEmpty() -> epEntry.audioTracks
            activeItem.audioTracks.isNotEmpty() -> activeItem.audioTracks
            else -> emptyList()
        }
        val activeTrack = tracks.firstOrNull { it.label == selectedTrackLabel }
            ?: tracks.firstOrNull()
        val streamUrl = sanitizeHttpUrl(
            activeTrack?.url ?: epEntry?.url ?: activeItem.streamUrl
        )

        if (streamUrl == null) {
            exoPlayer.stop()
            loadState = StreamLoadState.NotFound
            return@LaunchedEffect
        }

        loadState = StreamLoadState.Ready(
            streamUrl = streamUrl,
            tracks = tracks,
            selectedTrackLabel = activeTrack?.label,
            episodeTitle = epEntry?.title,
        )
    }

    // Load MediaItem into ExoPlayer whenever streamUrl changes
    val currentStreamUrl = (loadState as? StreamLoadState.Ready)?.streamUrl
    LaunchedEffect(currentStreamUrl, retryToken) {
        val url = currentStreamUrl ?: return@LaunchedEffect
        playbackError = null
        isBuffering = true
        val lower = url.lowercase(Locale.US)
        val mediaItemBuilder = MediaItem.Builder().setUri(url)
        if (lower.contains(".m3u8") || lower.contains("m3u8")) {
            mediaItemBuilder.setMimeType(MimeTypes.APPLICATION_M3U8)
        }
        exoPlayer.setMediaItem(mediaItemBuilder.build())
        exoPlayer.prepare()
        exoPlayer.playWhenReady = true
    }

    // Track playback position while playing
    LaunchedEffect(exoPlayer) {
        while (true) {
            positionMs = exoPlayer.currentPosition.coerceAtLeast(0L)
            val d = exoPlayer.duration
            if (d > 0L) durationMs = d
            delay(500L)
        }
    }

    // Auto-hide controls after 4.5s while playing
    LaunchedEffect(controlsVisible, isPlaying, interactionTick, playbackError, loadState) {
        if (controlsVisible && isPlaying && playbackError == null && loadState is StreamLoadState.Ready) {
            delay(4500L)
            controlsVisible = false
        }
    }

    // Focus player container when controls hide so D-pad events keep arriving
    LaunchedEffect(controlsVisible) {
        if (!controlsVisible) {
            runCatching { rootFocusRequester.requestFocus() }
        }
    }

    BackHandler {
        if (controlsVisible && loadState is StreamLoadState.Ready && playbackError == null) {
            controlsVisible = false
        } else {
            onBack()
        }
    }

    // Compute next episode for series/anime
    val nextEpisodeTarget: Pair<Int, Int>? = remember(item.seasons, currentSeason, currentEpisode) {
        val seasonIdx = item.seasons.indexOfFirst { it.season == currentSeason }
        if (seasonIdx == -1) return@remember null
        val seasonEntry = item.seasons[seasonIdx]
        val epIdx = seasonEntry.episodes.indexOf(currentEpisode)
        if (epIdx >= 0 && epIdx + 1 < seasonEntry.episodes.size) {
            seasonEntry.season to seasonEntry.episodes[epIdx + 1]
        } else if (seasonIdx + 1 < item.seasons.size) {
            val nextSeason = item.seasons[seasonIdx + 1]
            nextSeason.episodes.firstOrNull()?.let { nextSeason.season to it }
        } else null
    }

    val bumpControls: () -> Unit = {
        controlsVisible = true
        interactionTick++
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .focusRequester(rootFocusRequester)
            .focusable()
            .onPreviewKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (event.key) {
                    Key.MediaPlayPause, Key.Spacebar -> {
                        if (exoPlayer.isPlaying) exoPlayer.pause() else exoPlayer.play()
                        bumpControls()
                        true
                    }
                    Key.MediaPlay -> {
                        exoPlayer.play()
                        bumpControls()
                        true
                    }
                    Key.MediaPause -> {
                        exoPlayer.pause()
                        bumpControls()
                        true
                    }
                    Key.DirectionCenter, Key.Enter -> {
                        if (!controlsVisible && loadState is StreamLoadState.Ready && playbackError == null) {
                            if (exoPlayer.isPlaying) exoPlayer.pause() else exoPlayer.play()
                            bumpControls()
                            true
                        } else {
                            bumpControls()
                            false
                        }
                    }
                    Key.DirectionLeft -> {
                        if (!controlsVisible && loadState is StreamLoadState.Ready) {
                            exoPlayer.seekTo((exoPlayer.currentPosition - 10_000L).coerceAtLeast(0L))
                            bumpControls()
                            true
                        } else {
                            bumpControls()
                            false
                        }
                    }
                    Key.DirectionRight -> {
                        if (!controlsVisible && loadState is StreamLoadState.Ready) {
                            val maxPos = if (durationMs > 0L) durationMs else Long.MAX_VALUE
                            exoPlayer.seekTo((exoPlayer.currentPosition + 10_000L).coerceAtMost(maxPos))
                            bumpControls()
                            true
                        } else {
                            bumpControls()
                            false
                        }
                    }
                    Key.DirectionUp, Key.DirectionDown -> {
                        if (!controlsVisible) {
                            bumpControls()
                            true
                        } else {
                            interactionTick++
                            false
                        }
                    }
                    else -> false
                }
            }
    ) {
        when (val current = loadState) {
            is StreamLoadState.Ready -> {
                AndroidView(
                    factory = { ctx ->
                        PlayerView(ctx).apply {
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT,
                            )
                            useController = false
                            resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
                            keepScreenOn = true
                            player = exoPlayer
                        }
                    },
                    update = { view ->
                        if (view.player !== exoPlayer) {
                            view.player = exoPlayer
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )

                // Buffering spinner
                if (isBuffering && playbackError == null) {
                    CircularProgressIndicator(
                        color = KinoColors.Yellow,
                        modifier = Modifier
                            .align(Alignment.Center)
                            .size(48.dp)
                    )
                }

                // Playback error card
                if (playbackError != null) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        modifier = Modifier
                            .align(Alignment.Center)
                            .clip(RoundedCornerShape(24.dp))
                            .background(KinoColors.Surface.copy(alpha = 0.96f))
                            .border(1.dp, KinoColors.Border, RoundedCornerShape(24.dp))
                            .padding(32.dp)
                    ) {
                        Text(
                            text = "Не удалось запустить видео",
                            color = KinoColors.TextPrimary,
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = playbackError.orEmpty(),
                            color = KinoColors.TextSecondary,
                            fontSize = 14.sp,
                            textAlign = TextAlign.Center
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            TvButton(
                                label = "Повторить",
                                accent = true,
                                onClick = {
                                    playbackError = null
                                    retryToken++
                                }
                            )
                            TvButton(label = "Назад", onClick = onBack)
                        }
                    }
                }

                // TV D-pad controls overlay
                AnimatedVisibility(
                    visible = controlsVisible && playbackError == null,
                    enter = fadeIn(),
                    exit = fadeOut(),
                    modifier = Modifier.fillMaxSize()
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        // Top gradient & bar
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                            modifier = Modifier
                                .align(Alignment.TopStart)
                                .fillMaxWidth()
                                .background(
                                    Brush.verticalGradient(
                                        colors = listOf(Color(0xD9000000), Color.Transparent)
                                    )
                                )
                                .padding(horizontal = 32.dp, vertical = 22.dp)
                        ) {
                            TvButton(label = "← Назад", onClick = onBack)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.title,
                                    color = KinoColors.TextPrimary,
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val subtitle = buildString {
                                    if (item.isTv || item.seasons.size > 1 || (item.seasons.firstOrNull()?.episodes?.size ?: 0) > 1) {
                                        append("Сезон $currentSeason · Серия $currentEpisode")
                                        if (!current.episodeTitle.isNullOrBlank()) {
                                            append(" — ${current.episodeTitle}")
                                        }
                                    }
                                    if (!current.selectedTrackLabel.isNullOrBlank()) {
                                        if (isNotEmpty()) append(" · ")
                                        append(current.selectedTrackLabel)
                                    }
                                }
                                if (subtitle.isNotBlank()) {
                                    Text(
                                        text = subtitle,
                                        color = KinoColors.TextSecondary,
                                        fontSize = 13.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }

                        // Bottom gradient, progress bar, controls, and audio tracks
                        Column(
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .fillMaxWidth()
                                .background(
                                    Brush.verticalGradient(
                                        colors = listOf(Color.Transparent, Color(0xE6000000))
                                    )
                                )
                                .padding(horizontal = 32.dp, vertical = 24.dp)
                        ) {
                            // Progress bar
                            val progress = if (durationMs > 0L) {
                                (positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
                            } else 0f

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = formatTime(positionMs),
                                    color = KinoColors.TextPrimary,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(3.dp))
                                        .background(Color(0x4DFFFFFF))
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth(progress)
                                            .fillMaxHeight()
                                            .clip(RoundedCornerShape(3.dp))
                                            .background(KinoColors.Yellow)
                                    )
                                }
                                Text(
                                    text = formatTime(durationMs),
                                    color = KinoColors.TextSecondary,
                                    fontSize = 13.sp
                                )
                            }

                            // Playback buttons
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                TvButton(
                                    label = "↺ -10с",
                                    onClick = {
                                        exoPlayer.seekTo((exoPlayer.currentPosition - 10_000L).coerceAtLeast(0L))
                                        bumpControls()
                                    }
                                )
                                TvButton(
                                    label = if (isPlaying) "❚❚ Пауза" else "▶ Играть",
                                    accent = true,
                                    onClick = {
                                        if (exoPlayer.isPlaying) exoPlayer.pause() else exoPlayer.play()
                                        bumpControls()
                                    }
                                )
                                TvButton(
                                    label = "+10с ↻",
                                    onClick = {
                                        val maxPos = if (durationMs > 0L) durationMs else Long.MAX_VALUE
                                        exoPlayer.seekTo((exoPlayer.currentPosition + 10_000L).coerceAtMost(maxPos))
                                        bumpControls()
                                    }
                                )
                                Spacer(modifier = Modifier.weight(1f))
                                if (nextEpisodeTarget != null) {
                                    val (ns, ne) = nextEpisodeTarget
                                    TvButton(
                                        label = "Следующая серия →",
                                        onClick = {
                                            currentSeason = ns
                                            currentEpisode = ne
                                            onEpisodeChanged(ns, ne)
                                            bumpControls()
                                        }
                                    )
                                }
                            }

                            // Audio track selector
                            if (current.tracks.size > 1) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = "Озвучка:",
                                        color = KinoColors.TextSecondary,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Medium
                                    )
                                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        items(current.tracks, key = { "${it.label}-${it.url}" }) { track ->
                                            TvButton(
                                                label = track.label,
                                                selected = track.label == current.selectedTrackLabel,
                                                onClick = {
                                                    selectedTrackLabel = track.label
                                                    bumpControls()
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            StreamLoadState.Resolving -> {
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
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(24.dp)
                ) {
                    TvButton(label = "← Назад", onClick = onBack)
                }
            }

            StreamLoadState.NotFound -> {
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
                        text = "Прямой видеопоток для этого тайтла пока не добавлен.",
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

            is StreamLoadState.Error -> {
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
    }
}

private fun formatTime(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val h = totalSec / 3600L
    val m = (totalSec % 3600L) / 60L
    val s = totalSec % 60L
    return if (h > 0) {
        String.format(Locale.US, "%d:%02d:%02d", h, m, s)
    } else {
        String.format(Locale.US, "%02d:%02d", m, s)
    }
}
