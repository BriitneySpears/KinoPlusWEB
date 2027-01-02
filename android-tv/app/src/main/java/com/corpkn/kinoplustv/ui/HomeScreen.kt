package com.corpkn.kinoplustv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.TV_GENRES
import com.corpkn.kinoplustv.data.TvProfileMode
import com.corpkn.kinoplustv.data.UserSession
import com.corpkn.kinoplustv.data.UserSubProfile
import com.corpkn.kinoplustv.data.WatchHistoryItem
import com.corpkn.kinoplustv.theme.KinoColors

@Composable
fun HomeScreen(
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    onSearchSubmit: () -> Unit,
    activeGenreId: String?,
    onGenreClick: (String) -> Unit,
    mediaFilter: String, // "all" | "movie" | "tv" | "partner" | "anime" | "saved"
    onFilterChange: (String) -> Unit,
    session: UserSession?,
    profileMode: TvProfileMode,
    activeSubProfile: UserSubProfile?,
    onOpenProfiles: () -> Unit,
    watchHistory: List<WatchHistoryItem>,
    onResumeHistory: (WatchHistoryItem) -> Unit,
    displayedItems: List<CatalogTitle>,
    savedIdSet: Set<String>,
    heading: String,
    loading: Boolean,
    loadingMore: Boolean,
    canLoadMore: Boolean,
    error: String?,
    onRetry: () -> Unit,
    onLoadMore: () -> Unit,
    onOpenTitle: (CatalogTitle) -> Unit,
    onResetHome: () -> Unit,
) {
    val rows = displayedItems.chunked(5)

    LazyColumn(
        contentPadding = PaddingValues(horizontal = 36.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(22.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(KinoColors.Background)
    ) {
        // Top header bar matching website
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Box(
                    modifier = Modifier
                        .tvFocusableCard(RoundedCornerShape(10.dp), onClick = onResetHome)
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                ) {
                    WordmarkLogo(height = 28.dp)
                }

                // TV-friendly Search bar
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .weight(1f)
                        .height(44.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .background(KinoColors.SurfaceElevated)
                        .border(1.dp, KinoColors.Border, RoundedCornerShape(22.dp))
                        .padding(horizontal = 16.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Search,
                        contentDescription = null,
                        tint = KinoColors.TextSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Box(modifier = Modifier.weight(1f)) {
                        if (searchQuery.isEmpty()) {
                            Text(
                                text = "Поиск фильма или сериала...",
                                color = KinoColors.TextMuted,
                                fontSize = 14.sp
                            )
                        }
                        BasicTextField(
                            value = searchQuery,
                            onValueChange = onSearchChange,
                            singleLine = true,
                            textStyle = TextStyle(color = KinoColors.TextPrimary, fontSize = 14.sp),
                            cursorBrush = SolidColor(KinoColors.Yellow),
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                            keyboardActions = KeyboardActions(onSearch = { onSearchSubmit() }),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                if (searchQuery.isNotBlank()) {
                    TvButton(
                        label = "Сброс",
                        onClick = { onSearchChange("") }
                    )
                }

                val isKidsActive = profileMode == TvProfileMode.KIDS || activeSubProfile?.isKids == true
                val profileLabel = when {
                    activeSubProfile != null -> activeSubProfile.name.take(14)
                    profileMode == TvProfileMode.KIDS -> "Kids 0–12+"
                    profileMode == TvProfileMode.ACCOUNT && session != null -> session.displayName.take(14)
                    else -> "Гость"
                }
                TvButton(
                    label = profileLabel,
                    accent = isKidsActive,
                    onClick = onOpenProfiles
                )
            }
        }

        // Single-row horizontal Genres (matching website exactly)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Жанры",
                    color = KinoColors.TextPrimary,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    contentPadding = PaddingValues(vertical = 4.dp)
                ) {
                    items(TV_GENRES, key = { it.id }) { genre ->
                        TvGenreCard(
                            genre = genre,
                            selected = activeGenreId == genre.id ||
                                (genre.id == "series" && mediaFilter == "tv" && activeGenreId == null),
                            onClick = { onGenreClick(genre.id) }
                        )
                    }
                }
            }
        }

        // Watch history row
        if (watchHistory.isNotEmpty() && searchQuery.trim().length < 2 && mediaFilter != "saved") {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = "Вы смотрели",
                        color = KinoColors.TextPrimary,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Bold
                    )
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        contentPadding = PaddingValues(vertical = 2.dp)
                    ) {
                        items(watchHistory, key = { it.id }) { entry ->
                            TvHistoryCard(
                                entry = entry,
                                onClick = { onResumeHistory(entry) }
                            )
                        }
                    }
                }
            }
        }

        // Catalog heading + filter tabs
        item {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = heading,
                    color = KinoColors.TextPrimary,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1
                )

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { TvButton(label = "Тренды", selected = mediaFilter == "all", onClick = { onFilterChange("all") }) }
                    item { TvButton(label = "Фильмы", selected = mediaFilter == "movie", onClick = { onFilterChange("movie") }) }
                    item { TvButton(label = "Сериалы", selected = mediaFilter == "tv", onClick = { onFilterChange("tv") }) }
                    item { TvButton(label = "Наши релизы", selected = mediaFilter == "partner", onClick = { onFilterChange("partner") }) }
                    item { TvButton(label = "Аниме", selected = mediaFilter == "anime", onClick = { onFilterChange("anime") }) }
                    item {
                        TvButton(
                            label = "Избранное (${savedIdSet.size})",
                            selected = mediaFilter == "saved",
                            onClick = { onFilterChange("saved") }
                        )
                    }
                }
            }
        }

        // Error / Loading / Empty / 5-column Grid
        if (error != null) {
            item {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(22.dp))
                        .background(KinoColors.Surface)
                        .border(1.dp, KinoColors.Border, RoundedCornerShape(22.dp))
                        .padding(vertical = 48.dp, horizontal = 24.dp)
                ) {
                    Text(
                        text = "Не удалось загрузить каталог",
                        color = KinoColors.TextPrimary,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(text = error, color = KinoColors.TextSecondary, fontSize = 14.sp)
                    TvButton(label = "Повторить", accent = true, onClick = onRetry)
                }
            }
        } else if (loading && displayedItems.isEmpty()) {
            item {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 72.dp)
                ) {
                    CircularProgressIndicator(color = KinoColors.Yellow)
                }
            }
        } else if (displayedItems.isEmpty()) {
            item {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(22.dp))
                        .background(KinoColors.Surface)
                        .padding(vertical = 48.dp, horizontal = 24.dp)
                ) {
                    Text(
                        text = if (mediaFilter == "saved") "В избранном пока пусто" else "Ничего не нашлось",
                        color = KinoColors.TextPrimary,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    TvButton(label = "Показать тренды", onClick = onResetHome)
                }
            }
        } else {
            items(rows) { rowItems ->
                Row(
                    horizontalArrangement = Arrangement.spacedBy(18.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    rowItems.forEach { item ->
                        TvPosterCard(
                            item = item,
                            isSaved = savedIdSet.contains(item.id),
                            onClick = { onOpenTitle(item) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    repeat(5 - rowItems.size) {
                        Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }

            if (canLoadMore && searchQuery.trim().length < 2 && mediaFilter != "saved") {
                item {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 12.dp)
                    ) {
                        TvButton(
                            label = if (loadingMore) "Загружаем..." else "Загрузить ещё",
                            onClick = { if (!loadingMore) onLoadMore() }
                        )
                    }
                }
            }
        }
    }
}
