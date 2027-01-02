package com.corpkn.kinoplustv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.corpkn.kinoplustv.data.AudioTrack
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.KinoApi
import com.corpkn.kinoplustv.data.SeasonEntry
import com.corpkn.kinoplustv.data.SupabaseApi
import com.corpkn.kinoplustv.theme.KinoColors

@Composable
fun WatchScreen(
    initialItem: CatalogTitle,
    isSaved: Boolean,
    savedIdSet: Set<String>,
    initialSeason: Int?,
    initialEpisode: Int?,
    onBack: () -> Unit,
    onToggleSave: (CatalogTitle) -> Unit,
    onPlay: (item: CatalogTitle, season: Int?, episode: Int?, trackLabel: String?) -> Unit,
    onOpenTitle: (CatalogTitle) -> Unit,
    onRecordHistory: (item: CatalogTitle, season: Int?, episode: Int?) -> Unit,
) {
    var item by remember(initialItem.id) { mutableStateOf(initialItem) }
    var seasons by remember(initialItem.id) { mutableStateOf(initialItem.seasons) }
    var voiceovers by remember(initialItem.id) { mutableStateOf(initialItem.voiceovers) }
    var selectedSeason by remember(initialItem.id, initialSeason) {
        mutableIntStateOf(initialSeason ?: initialItem.seasons.firstOrNull()?.season ?: 1)
    }
    var selectedEpisode by remember(initialItem.id, initialEpisode) {
        mutableIntStateOf(
            initialEpisode ?: initialItem.seasons.firstOrNull()?.episodes?.firstOrNull() ?: 1
        )
    }
    var selectedTrackLabel by remember(initialItem.id) { mutableStateOf<String?>(null) }
    var detailsLoading by remember(initialItem.id) { mutableStateOf(false) }
    var similarItems by remember(initialItem.id) { mutableStateOf<List<CatalogTitle>>(emptyList()) }
    var similarLoading by remember(initialItem.id) { mutableStateOf(false) }

    // Enrich details and direct stream data from Partner API + Metadata API (no third-party players)
    LaunchedEffect(initialItem.id) {
        detailsLoading = true
        try {
            var enriched = initialItem

            fun mergeDetails(base: CatalogTitle, extra: CatalogTitle): CatalogTitle = base.copy(
                source = if (base.source == "partner" || extra.source == "partner") "partner" else base.source,
                isAnime = extra.isAnime || base.isAnime,
                title = extra.title.ifBlank { base.title },
                originalTitle = extra.originalTitle ?: base.originalTitle,
                year = extra.year ?: base.year,
                rating = extra.rating ?: base.rating,
                runtime = extra.runtime ?: base.runtime,
                countries = extra.countries.ifEmpty { base.countries },
                genres = extra.genres.ifEmpty { base.genres },
                cast = extra.cast.ifEmpty { base.cast },
                director = extra.director ?: base.director,
                ageRating = extra.ageRating ?: base.ageRating,
                description = extra.description.ifBlank { base.description },
                posterUrl = extra.posterUrl ?: base.posterUrl,
                backdropUrl = extra.backdropUrl ?: base.backdropUrl,
                kpId = extra.kpId ?: base.kpId,
                imdbId = extra.imdbId ?: base.imdbId,
                seasons = extra.seasons.ifEmpty { base.seasons },
                voiceovers = extra.voiceovers.ifEmpty { base.voiceovers },
                streamUrl = extra.streamUrl ?: base.streamUrl,
                audioTracks = extra.audioTracks.ifEmpty { base.audioTracks },
            )

            if (initialItem.source == "partner") {
                val fullPartner = runCatching { KinoApi.fetchPartnerTitle(initialItem.id) }.getOrNull()
                if (fullPartner != null) {
                    enriched = mergeDetails(enriched, fullPartner)
                }
            } else {
                val fullMeta = runCatching { KinoApi.fetchMetadataItem(initialItem.id) }.getOrNull()
                if (fullMeta != null) {
                    enriched = mergeDetails(enriched, fullMeta)
                }
                val lookupKey = enriched.kpId ?: enriched.imdbId ?: initialItem.id
                val partnerMatch = runCatching { KinoApi.fetchPartnerTitle(lookupKey) }.getOrNull()
                if (partnerMatch != null) {
                    enriched = mergeDetails(enriched, partnerMatch)
                }
            }

            item = enriched
            if (enriched.seasons.isNotEmpty()) {
                seasons = enriched.seasons
                if (seasons.none { it.season == selectedSeason }) {
                    selectedSeason = seasons.first().season
                    selectedEpisode = seasons.first().episodes.firstOrNull() ?: 1
                } else {
                    val curSeason = seasons.first { it.season == selectedSeason }
                    if (curSeason.episodes.isNotEmpty() && selectedEpisode !in curSeason.episodes) {
                        selectedEpisode = curSeason.episodes.first()
                    }
                }
            }
            if (enriched.voiceovers.isNotEmpty()) {
                voiceovers = enriched.voiceovers
            }
        } finally {
            detailsLoading = false
        }
    }

    // Record history entry on open or episode change
    LaunchedEffect(item.id, item.mediaType, selectedSeason, selectedEpisode) {
        onRecordHistory(
            item,
            if (item.isTv) selectedSeason else null,
            if (item.isTv) selectedEpisode else null,
        )
    }

    // Load similar titles using partner catalog + trending fallback
    val primaryGenre = item.genres.firstOrNull().orEmpty()
    LaunchedEffect(item.id, item.mediaType, item.isAnime, primaryGenre) {
        similarLoading = true
        try {
            fun uniqueFilter(list: List<CatalogTitle>): List<CatalogTitle> {
                val seen = mutableSetOf(item.id)
                val out = mutableListOf<CatalogTitle>()
                for (candidate in list) {
                    if (seen.add(candidate.id)) {
                        out.add(candidate)
                        if (out.size >= 12) break
                    }
                }
                return out
            }

            var found: List<CatalogTitle> = emptyList()
            if (primaryGenre.length >= 2) {
                val partnerRes = runCatching {
                    KinoApi.fetchPartnerCatalog(
                        type = if (item.isAnime) "anime" else "all",
                        query = primaryGenre,
                        limit = 16,
                    ).items
                }.getOrDefault(emptyList())
                val merged = if (partnerRes.size < 5) {
                    val meta = runCatching { KinoApi.searchMetadata(primaryGenre, item.mediaType, 1) }
                        .getOrDefault(emptyList())
                    KinoApi.mergePartnerAndMetadata(partnerRes, meta)
                } else partnerRes
                found = uniqueFilter(merged)
            }

            if (found.size < 4) {
                val cached = runCatching { SupabaseApi.fetchCachedTrending(item.mediaType, 16) }
                    .getOrDefault(emptyList())
                found = uniqueFilter(cached)
            }

            if (found.size < 4) {
                val live = runCatching { KinoApi.fetchTrending(item.mediaType, 1).items }
                    .getOrDefault(emptyList())
                found = uniqueFilter(live)
            }

            similarItems = found
        } finally {
            similarLoading = false
        }
    }

    val activeSeasonEntry: SeasonEntry? = seasons.firstOrNull { it.season == selectedSeason }
        ?: seasons.firstOrNull()
    val activeEpisodeStream = activeSeasonEntry?.episodeItems
        ?.firstOrNull { it.episode == selectedEpisode }
        ?: activeSeasonEntry?.episodeItems?.firstOrNull()
    val availableTracks: List<AudioTrack> = when {
        activeEpisodeStream != null && activeEpisodeStream.audioTracks.isNotEmpty() ->
            activeEpisodeStream.audioTracks
        item.audioTracks.isNotEmpty() -> item.audioTracks
        else -> emptyList()
    }
    val activeTrackLabel = availableTracks.firstOrNull { it.label == selectedTrackLabel }?.label
        ?: availableTracks.firstOrNull()?.label
    val showSeasonsPicker = seasons.isNotEmpty() &&
        (item.isTv || seasons.size > 1 || (seasons.firstOrNull()?.episodes?.size ?: 0) > 1)
    val hasPlayableStream = item.hasStreamPlayer

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(KinoColors.Background)
    ) {
        // Subtle backdrop image behind top hero area
        if (!item.backdropUrl.isNullOrBlank()) {
            AsyncImage(
                model = item.backdropUrl,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(420.dp)
                    .alpha(0.24f)
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(420.dp)
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                KinoColors.Background.copy(alpha = 0.5f),
                                KinoColors.Background.copy(alpha = 0.88f),
                                KinoColors.Background,
                            )
                        )
                    )
            )
        }

        LazyColumn(
            contentPadding = PaddingValues(horizontal = 36.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            // Top bar
            item {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    TvButton(label = "← Назад к каталогу", onClick = onBack)
                    Spacer(modifier = Modifier.weight(1f))
                    WordmarkLogo(height = 24.dp)
                }
            }

            // Hero Poster + Title + Meta + Actions
            item {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(28.dp),
                    verticalAlignment = Alignment.Top,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    // Poster
                    Box(
                        modifier = Modifier
                            .width(208.dp)
                            .aspectRatio(2f / 3f)
                            .clip(RoundedCornerShape(22.dp))
                            .background(KinoColors.Surface)
                            .border(1.dp, KinoColors.BorderStrong, RoundedCornerShape(22.dp))
                    ) {
                        if (!item.posterUrl.isNullOrBlank()) {
                            AsyncImage(
                                model = item.posterUrl,
                                contentDescription = item.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.fillMaxSize()
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Movie,
                                    contentDescription = null,
                                    tint = KinoColors.TextMuted,
                                    modifier = Modifier.size(44.dp)
                                )
                            }
                        }
                    }

                    // Main Info Column
                    Column(
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(
                            text = item.title,
                            color = KinoColors.TextPrimary,
                            fontSize = 34.sp,
                            lineHeight = 40.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )

                        if (!item.originalTitle.isNullOrBlank() && item.originalTitle != item.title) {
                            Text(
                                text = item.originalTitle.orEmpty(),
                                color = KinoColors.TextSecondary,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        // Metadata line
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            item.rating?.let { rating ->
                                Text(
                                    text = "★ $rating",
                                    color = KinoColors.Yellow,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            val typeLabel = when {
                                item.isAnime -> "Аниме"
                                item.isTv -> "Сериал"
                                else -> "Фильм"
                            }
                            val metaText = listOfNotNull(
                                item.year?.toString(),
                                typeLabel,
                                item.runtime,
                                item.ageRating,
                            ).joinToString(" · ")
                            if (metaText.isNotBlank()) {
                                Text(
                                    text = metaText,
                                    color = KinoColors.TextSecondary,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }

                        if (item.description.isNotBlank()) {
                            Text(
                                text = item.description,
                                color = KinoColors.TextPrimary.copy(alpha = 0.9f),
                                fontSize = 15.sp,
                                lineHeight = 22.sp,
                                maxLines = 5,
                                overflow = TextOverflow.Ellipsis
                            )
                        } else if (detailsLoading) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                CircularProgressIndicator(
                                    color = KinoColors.Yellow,
                                    strokeWidth = 2.dp,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = "Загружаем описание и серии...",
                                    color = KinoColors.TextSecondary,
                                    fontSize = 13.sp
                                )
                            }
                        }

                        // Primary TV action buttons
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.padding(top = 6.dp)
                        ) {
                            if (hasPlayableStream) {
                                val playLabel = if (showSeasonsPicker) {
                                    "▶  Смотреть · ${selectedSeason}с ${selectedEpisode}э"
                                } else {
                                    "▶  Смотреть"
                                }
                                TvButton(
                                    label = playLabel,
                                    accent = true,
                                    onClick = {
                                        onPlay(
                                            item,
                                            if (showSeasonsPicker) selectedSeason else null,
                                            if (showSeasonsPicker) selectedEpisode else null,
                                            activeTrackLabel,
                                        )
                                    }
                                )
                            } else if (detailsLoading) {
                                TvButton(
                                    label = "Проверяем поток...",
                                    onClick = {}
                                )
                            }
                            TvButton(
                                label = if (isSaved) "✓ В избранном" else "+ В избранное",
                                selected = false,
                                onClick = { onToggleSave(item) }
                            )
                        }

                        if (!hasPlayableStream && !detailsLoading) {
                            Text(
                                text = "Прямой видеопоток для этого тайтла пока недоступен в ТВ-приложении.",
                                color = KinoColors.TextSecondary,
                                fontSize = 13.sp
                            )
                        } else if (availableTracks.isEmpty() && voiceovers.isNotEmpty()) {
                            Text(
                                text = "Озвучки: ${voiceovers.take(6).joinToString(", ")}",
                                color = KinoColors.TextSecondary,
                                fontSize = 13.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // Audio tracks selector
            if (availableTracks.size > 1) {
                item {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(22.dp))
                            .background(KinoColors.Surface)
                            .border(1.dp, KinoColors.Border, RoundedCornerShape(22.dp))
                            .padding(20.dp)
                    ) {
                        Text(
                            text = "Озвучка",
                            color = KinoColors.TextPrimary,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(availableTracks, key = { "${it.label}-${it.url}" }) { track ->
                                TvButton(
                                    label = track.label,
                                    selected = track.label == activeTrackLabel,
                                    onClick = { selectedTrackLabel = track.label }
                                )
                            }
                        }
                    }
                }
            }

            // Seasons & Episodes picker (for series & multi-episode anime)
            if (showSeasonsPicker) {
                item {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(22.dp))
                            .background(KinoColors.Surface)
                            .border(1.dp, KinoColors.Border, RoundedCornerShape(22.dp))
                            .padding(20.dp)
                    ) {
                        Text(
                            text = "Сезоны и серии",
                            color = KinoColors.TextPrimary,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )

                        LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            items(seasons, key = { it.season }) { seasonEntry ->
                                TvButton(
                                    label = "Сезон ${seasonEntry.season}",
                                    selected = selectedSeason == seasonEntry.season,
                                    onClick = {
                                        selectedSeason = seasonEntry.season
                                        selectedEpisode = seasonEntry.episodes.firstOrNull() ?: 1
                                    }
                                )
                            }
                        }

                        activeSeasonEntry?.let { entry ->
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(entry.episodes, key = { "${entry.season}-$it" }) { ep ->
                                    TvButton(
                                        label = "$ep",
                                        selected = selectedEpisode == ep,
                                        onClick = {
                                            selectedEpisode = ep
                                            if (hasPlayableStream) {
                                                onPlay(item, selectedSeason, ep, activeTrackLabel)
                                            }
                                        }
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Details panel
            val hasDetails = item.countries.isNotEmpty() ||
                item.genres.isNotEmpty() ||
                !item.director.isNullOrBlank() ||
                item.cast.isNotEmpty()
            if (hasDetails) {
                item {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(22.dp))
                            .background(KinoColors.Surface)
                            .border(1.dp, KinoColors.Border, RoundedCornerShape(22.dp))
                            .padding(22.dp)
                    ) {
                        Text(
                            text = "О тайтле",
                            color = KinoColors.TextPrimary,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )
                        if (item.genres.isNotEmpty()) {
                            DetailRow("Жанры", item.genres.joinToString(", "))
                        }
                        if (item.countries.isNotEmpty()) {
                            DetailRow("Страна", item.countries.joinToString(", "))
                        }
                        item.director?.takeIf { it.isNotBlank() }?.let {
                            DetailRow("Режиссёр", it)
                        }
                        if (item.cast.isNotEmpty()) {
                            DetailRow("В ролях", item.cast.joinToString(", "))
                        }
                    }
                }
            }

            // Similar titles row
            if (similarLoading || similarItems.isNotEmpty()) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text(
                            text = "Похожие",
                            color = KinoColors.TextPrimary,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold
                        )
                        if (similarLoading && similarItems.isEmpty()) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 28.dp)
                            ) {
                                CircularProgressIndicator(color = KinoColors.Yellow)
                            }
                        } else {
                            LazyRow(
                                horizontalArrangement = Arrangement.spacedBy(16.dp),
                                contentPadding = PaddingValues(vertical = 4.dp)
                            ) {
                                items(similarItems, key = { it.id }) { similar ->
                                    TvPosterCard(
                                        item = similar,
                                        isSaved = savedIdSet.contains(similar.id),
                                        onClick = { onOpenTitle(similar) },
                                        modifier = Modifier.width(172.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailRow(label: String, value: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Text(
            text = label,
            color = KinoColors.TextSecondary,
            fontSize = 14.sp,
            modifier = Modifier.width(120.dp)
        )
        Text(
            text = value,
            color = KinoColors.TextPrimary,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            modifier = Modifier.weight(1f)
        )
    }
}
