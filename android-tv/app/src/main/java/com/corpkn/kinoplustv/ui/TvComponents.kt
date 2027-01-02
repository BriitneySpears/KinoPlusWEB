package com.corpkn.kinoplustv.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.corpkn.kinoplustv.R
import com.corpkn.kinoplustv.data.CatalogTitle
import com.corpkn.kinoplustv.data.GenreItem
import com.corpkn.kinoplustv.data.WatchHistoryItem
import com.corpkn.kinoplustv.theme.KinoColors

@Composable
fun WordmarkLogo(modifier: Modifier = Modifier, height: Dp = 30.dp) {
    Image(
        painter = painterResource(id = R.drawable.kino_plus_wordmark),
        contentDescription = "Кино Плюс",
        contentScale = ContentScale.FillHeight,
        modifier = modifier.height(height)
    )
}

@Composable
fun Modifier.tvFocusableCard(
    shape: Shape = RoundedCornerShape(18.dp),
    focusedBorderColor: Color = KinoColors.Yellow,
    scaleOnFocus: Float = 1.045f,
    onClick: () -> Unit,
): Modifier {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) scaleOnFocus else 1f,
        animationSpec = tween(durationMillis = 120),
        label = "tv_scale"
    )
    return this
        .scale(scale)
        .onFocusChanged { focused = it.isFocused }
        .clip(shape)
        .then(
            if (focused) Modifier.border(2.5.dp, focusedBorderColor, shape)
            else Modifier.border(1.dp, Color.Transparent, shape)
        )
        .focusable()
        .clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = onClick
        )
}

@Composable
fun TvButton(
    label: String,
    selected: Boolean = false,
    accent: Boolean = false,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) 1.04f else 1f,
        animationSpec = tween(110),
        label = "btn_scale"
    )
    val bg = when {
        accent && focused -> KinoColors.YellowBright
        accent -> KinoColors.Yellow
        selected -> KinoColors.Yellow
        focused -> KinoColors.SurfaceHover
        else -> KinoColors.Surface
    }
    val fg = if (accent || selected) KinoColors.OnYellow else KinoColors.TextPrimary
    val borderColor = if (focused) Color.White else KinoColors.Border

    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .scale(scale)
            .onFocusChanged { focused = it.isFocused }
            .clip(RoundedCornerShape(14.dp))
            .background(bg)
            .border(if (focused) 2.dp else 1.dp, borderColor, RoundedCornerShape(14.dp))
            .focusable()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 18.dp, vertical = 10.dp)
    ) {
        Text(
            text = label,
            color = fg,
            fontSize = 14.sp,
            fontWeight = if (accent || selected) FontWeight.Bold else FontWeight.Medium,
            maxLines = 1
        )
    }
}

@Composable
fun TvGenreCard(
    genre: GenreItem,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(20.dp)
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) 1.05f else 1f,
        animationSpec = tween(120),
        label = "genre_scale"
    )

    Box(
        modifier = modifier
            .width(216.dp)
            .height(92.dp)
            .scale(scale)
            .onFocusChanged { focused = it.isFocused }
            .clip(shape)
            .background(genre.bgColor)
            .border(
                width = if (focused || selected) 3.dp else 0.dp,
                color = if (focused) Color.White else if (selected) KinoColors.Yellow else Color.Transparent,
                shape = shape
            )
            .focusable()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
            .padding(16.dp)
    ) {
        // Decorative shapes matching website genre cards
        Box(
            modifier = Modifier
                .size(86.dp)
                .align(Alignment.TopEnd)
                .offset(x = 24.dp, y = (-24).dp)
                .rotate(14f)
                .clip(RoundedCornerShape(20.dp))
                .background(genre.shapeColor)
        )
        Box(
            modifier = Modifier
                .size(38.dp)
                .align(Alignment.CenterEnd)
                .offset(x = (-14).dp, y = 8.dp)
                .rotate(-12f)
                .clip(RoundedCornerShape(10.dp))
                .background(genre.shapeColor)
        )

        Column(
            verticalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxSize()
        ) {
            Text(
                text = genre.name,
                color = genre.textColor,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1
            )
            Text(
                text = genre.subtitle,
                color = genre.textColor.copy(alpha = 0.78f),
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun TvPosterCard(
    item: CatalogTitle,
    isSaved: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) 1.05f else 1f,
        animationSpec = tween(120),
        label = "poster_scale"
    )
    val posterShape = RoundedCornerShape(18.dp)

    Column(
        modifier = modifier
            .scale(scale)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(2f / 3f)
                .clip(posterShape)
                .background(KinoColors.Surface)
                .border(
                    width = if (focused) 3.dp else 1.dp,
                    color = if (focused) KinoColors.Yellow else KinoColors.Border,
                    shape = posterShape
                )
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
                        modifier = Modifier.size(36.dp)
                    )
                }
            }

            if (item.rating != null) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(8.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xD90F0F0F))
                        .padding(horizontal = 7.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = item.rating,
                        color = KinoColors.Yellow,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            if (isSaved) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(8.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(KinoColors.Yellow)
                        .padding(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Bookmark,
                        contentDescription = "В избранном",
                        tint = KinoColors.OnYellow,
                        modifier = Modifier.size(14.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        Text(
            text = item.title,
            color = if (focused) KinoColors.Yellow else KinoColors.TextPrimary,
            fontSize = 13.5.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )

        val metaParts = buildList {
            item.year?.let { add(it.toString()) }
            add(
                when {
                    item.isAnime -> "Аниме"
                    item.isTv -> "Сериал"
                    else -> "Фильм"
                }
            )
        }
        Text(
            text = metaParts.joinToString(" · "),
            color = KinoColors.TextSecondary,
            fontSize = 11.5.sp,
            maxLines = 1
        )
    }
}

@Composable
fun TvHistoryCard(
    entry: WatchHistoryItem,
    onClick: () -> Unit,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .width(236.dp)
            .tvFocusableCard(RoundedCornerShape(16.dp), onClick = onClick)
            .background(KinoColors.Surface)
            .border(1.dp, KinoColors.Border, RoundedCornerShape(16.dp))
            .padding(10.dp)
    ) {
        Box(
            modifier = Modifier
                .width(42.dp)
                .height(60.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(KinoColors.Background)
        ) {
            if (!entry.posterUrl.isNullOrBlank()) {
                AsyncImage(
                    model = entry.posterUrl,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        Spacer(modifier = Modifier.width(12.dp))

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = entry.title,
                color = KinoColors.TextPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(3.dp))
            val subtitle = if (entry.mediaType == "tv" && entry.season != null && entry.episode != null) {
                "${entry.season} сезон · ${entry.episode} серия"
            } else {
                listOfNotNull(
                    entry.year?.toString(),
                    if (entry.mediaType == "tv") "Сериал" else "Фильм"
                ).joinToString(" · ")
            }
            Text(
                text = subtitle,
                color = KinoColors.TextSecondary,
                fontSize = 11.5.sp,
                maxLines = 1
            )
        }
    }
}
