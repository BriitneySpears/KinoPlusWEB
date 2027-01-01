package com.corpkn.kinoplustv.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object KinoColors {
    val Background = Color(0xFF0F0F0F)
    val Surface = Color(0xFF1A1A1A)
    val SurfaceElevated = Color(0xFF242424)
    val SurfaceHover = Color(0xFF2E2E2E)
    val Border = Color(0x14FFFFFF)
    val BorderStrong = Color(0x26FFFFFF)
    val TextPrimary = Color(0xFFF5F5F5)
    val TextSecondary = Color(0xFF9A9A9A)
    val TextMuted = Color(0xFF737373)
    val Yellow = Color(0xFFFFE01B)
    val YellowBright = Color(0xFFFFEB47)
    val OnYellow = Color(0xFF0F0F0F)
    val Error = Color(0xFFFF8A65)
}

private val DarkColors = darkColorScheme(
    primary = KinoColors.Yellow,
    onPrimary = KinoColors.OnYellow,
    background = KinoColors.Background,
    onBackground = KinoColors.TextPrimary,
    surface = KinoColors.Surface,
    onSurface = KinoColors.TextPrimary,
    surfaceVariant = KinoColors.SurfaceElevated,
    onSurfaceVariant = KinoColors.TextSecondary,
    error = KinoColors.Error,
)

@Composable
fun KinoPlusTvTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkColors,
        content = content
    )
}
