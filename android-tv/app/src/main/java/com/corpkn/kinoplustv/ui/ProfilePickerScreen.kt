package com.corpkn.kinoplustv.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.PersonOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.corpkn.kinoplustv.R
import com.corpkn.kinoplustv.data.PROFILE_AVATAR_HEX_COLORS
import com.corpkn.kinoplustv.data.TvProfileMode
import com.corpkn.kinoplustv.data.UserSession
import com.corpkn.kinoplustv.data.UserSubProfile
import com.corpkn.kinoplustv.data.onColorForHex
import com.corpkn.kinoplustv.data.parseHexColor
import com.corpkn.kinoplustv.theme.KinoColors
import kotlinx.coroutines.launch

private val DeepDarkTop = Color(0xFF070910)
private val DeepDarkBottom = Color(0xFF0F0F0F)
private val ProfileTileBg = Color(0xFF1E2332)
private val ProfileTileFocusedBg = Color(0xFF282E42)

@Composable
fun ProfilePickerScreen(
    session: UserSession?,
    lastProfile: TvProfileMode,
    subProfiles: List<UserSubProfile>,
    activeSubProfileId: String?,
    onSelectProfile: (TvProfileMode, UserSubProfile?) -> Unit,
    onCreateProfile: suspend (name: String, avatarColor: String, isKids: Boolean) -> Result<UserSubProfile>,
    onDeleteProfile: suspend (profileId: String) -> Result<Unit>,
    onOpenAuth: () -> Unit,
    onSignOut: () -> Unit,
) {
    val firstFocus = remember { FocusRequester() }
    val kidsFocus = remember { FocusRequester() }
    val guestFocus = remember { FocusRequester() }
    val scope = rememberCoroutineScope()

    var showCreateModal by remember { mutableStateOf(false) }
    var manageMode by remember { mutableStateOf(false) }
    var actionError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(session?.userId) {
        if (session == null) manageMode = false
        val target = when {
            lastProfile == TvProfileMode.KIDS && activeSubProfileId == null -> kidsFocus
            session != null -> firstFocus
            lastProfile == TvProfileMode.GUEST -> guestFocus
            else -> firstFocus
        }
        runCatching { target.requestFocus() }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(DeepDarkTop, DeepDarkTop, DeepDarkBottom)
                    )
                )
        ) {
            // Top mosaic poster banner with dark overlay, centered logo, and curved YELLOW arc
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(0.44f)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.profile_banner),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    alignment = Alignment.Center,
                    modifier = Modifier.fillMaxSize()
                )

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(
                                    Color(0xB306070B),
                                    Color(0x8806070B),
                                    Color(0xCC070910),
                                )
                            )
                        )
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.radialGradient(
                                colors = listOf(
                                    Color(0x77000000),
                                    Color.Transparent,
                                )
                            )
                        )
                )

                WordmarkLogo(
                    height = 66.dp,
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(bottom = 18.dp)
                )

                // Curved yellow arc separating banner from dark profile picker area
                Canvas(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .height(64.dp)
                ) {
                    val w = size.width
                    val h = size.height
                    val edgeY = h * 0.90f
                    val peakY = h * 0.14f

                    val fillPath = Path().apply {
                        moveTo(0f, edgeY)
                        quadraticBezierTo(w / 2f, peakY - (edgeY - peakY) * 0.25f, w, edgeY)
                        lineTo(w, h)
                        lineTo(0f, h)
                        close()
                    }
                    drawPath(path = fillPath, color = DeepDarkTop)

                    val arcPath = Path().apply {
                        moveTo(0f, edgeY)
                        quadraticBezierTo(w / 2f, peakY - (edgeY - peakY) * 0.25f, w, edgeY)
                    }

                    drawPath(
                        path = arcPath,
                        color = KinoColors.Yellow.copy(alpha = 0.28f),
                        style = Stroke(width = 16f, cap = StrokeCap.Round)
                    )
                    drawPath(
                        path = arcPath,
                        color = KinoColors.Yellow.copy(alpha = 0.55f),
                        style = Stroke(width = 7f, cap = StrokeCap.Round)
                    )
                    drawPath(
                        path = arcPath,
                        color = KinoColors.Yellow,
                        style = Stroke(width = 3.5f, cap = StrokeCap.Round)
                    )
                }
            }

            // Bottom "Кто смотрит?" profile selector
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(0.56f)
                    .padding(horizontal = 36.dp, vertical = 16.dp)
            ) {
                Text(
                    text = if (manageMode) "Удаление профилей" else "Кто смотрит?",
                    color = KinoColors.TextPrimary,
                    fontSize = 34.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = (-0.5).sp
                )

                Spacer(modifier = Modifier.height(26.dp))

                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(24.dp),
                    contentPadding = PaddingValues(horizontal = 24.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    if (session != null) {
                        item(key = "main_account") {
                            ProfileTile(
                                label = session.displayName.take(14),
                                subtitle = session.email.substringBefore("@"),
                                focusRequester = firstFocus,
                                onClick = {
                                    manageMode = false
                                    onSelectProfile(TvProfileMode.ACCOUNT, null)
                                }
                            ) {
                                Box(
                                    contentAlignment = Alignment.Center,
                                    modifier = Modifier
                                        .size(64.dp)
                                        .clip(CircleShape)
                                        .background(KinoColors.Yellow)
                                ) {
                                    Text(
                                        text = session.displayName.take(1).uppercase(),
                                        color = KinoColors.OnYellow,
                                        fontSize = 28.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                            }
                        }

                        items(subProfiles, key = { it.id }) { profile ->
                            if (profile.isKids) {
                                KidsProfileTile(
                                    label = profile.name,
                                    subtitle = if (manageMode) "Удалить" else "0–12+",
                                    showDeleteBadge = manageMode,
                                    onClick = {
                                        if (manageMode) {
                                            actionError = null
                                            scope.launch {
                                                onDeleteProfile(profile.id).onFailure { err ->
                                                    actionError = err.message ?: "Не удалось удалить профиль"
                                                }
                                            }
                                        } else {
                                            onSelectProfile(TvProfileMode.KIDS, profile)
                                        }
                                    }
                                )
                            } else {
                                val bg = parseHexColor(profile.avatarColor)
                                val fg = onColorForHex(profile.avatarColor)
                                ProfileTile(
                                    label = profile.name,
                                    subtitle = if (manageMode) "Удалить" else null,
                                    showDeleteBadge = manageMode,
                                    onClick = {
                                        if (manageMode) {
                                            actionError = null
                                            scope.launch {
                                                onDeleteProfile(profile.id).onFailure { err ->
                                                    actionError = err.message ?: "Не удалось удалить профиль"
                                                }
                                            }
                                        } else {
                                            onSelectProfile(TvProfileMode.ACCOUNT, profile)
                                        }
                                    }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier
                                            .size(64.dp)
                                            .clip(CircleShape)
                                            .background(bg)
                                    ) {
                                        Text(
                                            text = profile.name.take(1).uppercase(),
                                            color = fg,
                                            fontSize = 28.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                }
                            }
                        }

                        item(key = "kids_builtin") {
                            KidsProfileTile(
                                focusRequester = kidsFocus,
                                onClick = {
                                    manageMode = false
                                    onSelectProfile(TvProfileMode.KIDS, null)
                                }
                            )
                        }

                        if (subProfiles.size < 6 && !manageMode) {
                            item(key = "create_profile") {
                                ProfileTile(
                                    label = "Создать",
                                    subtitle = "${subProfiles.size}/6",
                                    onClick = {
                                        actionError = null
                                        showCreateModal = true
                                    }
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Add,
                                        contentDescription = "Создать профиль",
                                        tint = KinoColors.Yellow,
                                        modifier = Modifier.size(54.dp)
                                    )
                                }
                            }
                        }

                        item(key = "sign_out") {
                            ProfileTile(
                                label = "Выйти",
                                onClick = {
                                    manageMode = false
                                    onSignOut()
                                }
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.Logout,
                                    contentDescription = "Выйти",
                                    tint = Color.White,
                                    modifier = Modifier.size(46.dp)
                                )
                            }
                        }
                    } else {
                        item(key = "guest") {
                            ProfileTile(
                                label = "Гость",
                                focusRequester = guestFocus,
                                onClick = { onSelectProfile(TvProfileMode.GUEST, null) }
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.PersonOutline,
                                    contentDescription = "Гость",
                                    tint = Color.White,
                                    modifier = Modifier.size(54.dp)
                                )
                            }
                        }

                        item(key = "kids_guest") {
                            KidsProfileTile(
                                focusRequester = kidsFocus,
                                onClick = { onSelectProfile(TvProfileMode.KIDS, null) }
                            )
                        }

                        item(key = "sign_in") {
                            ProfileTile(
                                label = "Войти",
                                focusRequester = firstFocus,
                                onClick = onOpenAuth
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.Login,
                                    contentDescription = "Войти",
                                    tint = Color.White,
                                    modifier = Modifier.size(48.dp)
                                )
                            }
                        }
                    }
                }

                if (actionError != null) {
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        text = actionError!!,
                        color = Color(0xFFFF8A8E),
                        fontSize = 13.sp,
                        textAlign = TextAlign.Center
                    )
                }

                if (session != null && subProfiles.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(16.dp))
                    TvButton(
                        label = if (manageMode) "Готово" else "Управление профилями",
                        accent = manageMode,
                        onClick = {
                            actionError = null
                            manageMode = !manageMode
                        }
                    )
                }
            }
        }

        if (showCreateModal) {
            CreateProfileOverlay(
                onDismiss = { showCreateModal = false },
                onSubmit = { name, colorHex, isKids ->
                    val res = onCreateProfile(name, colorHex, isKids)
                    if (res.isSuccess) {
                        showCreateModal = false
                    }
                    res.exceptionOrNull()?.message
                }
            )
        }
    }
}

@Composable
private fun CreateProfileOverlay(
    onDismiss: () -> Unit,
    onSubmit: suspend (name: String, avatarColor: String, isKids: Boolean) -> String?,
) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var selectedHex by remember { mutableStateOf(PROFILE_AVATAR_HEX_COLORS[1]) }
    var isKids by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val inputFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) {
        runCatching { inputFocus.requestFocus() }
    }

    fun submit() {
        val clean = name.trim()
        if (clean.isEmpty()) {
            error = "Введите имя профиля"
            return
        }
        submitting = true
        error = null
        scope.launch {
            val err = onSubmit(clean, selectedHex, isKids)
            submitting = false
            if (err != null) error = err
        }
    }

    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xD905060A))
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp),
            modifier = Modifier
                .width(480.dp)
                .clip(RoundedCornerShape(26.dp))
                .background(Color(0xFF191C26))
                .border(1.5.dp, Color(0x28FFFFFF), RoundedCornerShape(26.dp))
                .padding(horizontal = 32.dp, vertical = 28.dp)
        ) {
            Text(
                text = "Новый профиль",
                color = KinoColors.TextPrimary,
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold
            )

            // Preview avatar
            if (isKids) {
                KidsMiniBadge()
            } else {
                val bg = parseHexColor(selectedHex)
                val fg = onColorForHex(selectedHex)
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(bg)
                ) {
                    Text(
                        text = name.trim().take(1).uppercase().ifEmpty { "П" },
                        color = fg,
                        fontSize = 28.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            // Name input
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFF232735))
                    .border(1.dp, Color(0x30FFFFFF), RoundedCornerShape(14.dp))
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.CenterStart
            ) {
                if (name.isEmpty()) {
                    Text(
                        text = "Имя профиля (до 24 символов)",
                        color = KinoColors.TextMuted,
                        fontSize = 15.sp
                    )
                }
                BasicTextField(
                    value = name,
                    onValueChange = { if (it.length <= 24) name = it },
                    singleLine = true,
                    textStyle = TextStyle(color = KinoColors.TextPrimary, fontSize = 16.sp),
                    cursorBrush = SolidColor(KinoColors.Yellow),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                    modifier = Modifier
                        .fillMaxWidth()
                        .focusRequester(inputFocus)
                )
            }

            // Color swatches
            Row(
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                PROFILE_AVATAR_HEX_COLORS.forEach { hex ->
                    var focused by remember { mutableStateOf(false) }
                    val isSelected = selectedHex.equals(hex, ignoreCase = true)
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .size(42.dp)
                            .scale(if (focused) 1.15f else 1f)
                            .clip(CircleShape)
                            .background(parseHexColor(hex))
                            .border(
                                width = if (focused || isSelected) 3.dp else 1.dp,
                                color = if (focused) Color.White else if (isSelected) KinoColors.Yellow else Color.Transparent,
                                shape = CircleShape
                            )
                            .onFocusChanged { focused = it.isFocused }
                            .focusable()
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                onClick = { selectedHex = hex }
                            )
                    ) {
                        if (isSelected) {
                            Icon(
                                imageVector = Icons.Rounded.Check,
                                contentDescription = null,
                                tint = onColorForHex(hex),
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }

            // Kids mode toggle
            TvButton(
                label = if (isKids) "Детский профиль 0–12+: ВКЛ" else "Детский профиль 0–12+: ВЫКЛ",
                selected = isKids,
                onClick = { isKids = !isKids }
            )

            if (error != null) {
                Text(
                    text = error!!,
                    color = Color(0xFFFF8A8E),
                    fontSize = 13.sp,
                    textAlign = TextAlign.Center
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                TvButton(
                    label = if (submitting) "Сохранение..." else "Сохранить",
                    accent = true,
                    onClick = { if (!submitting) submit() }
                )
                TvButton(
                    label = "Отмена",
                    onClick = { if (!submitting) onDismiss() }
                )
            }
        }
    }
}

@Composable
private fun KidsMiniBadge() {
    val stripeColors = listOf(
        Color(0xFF1AA84A),
        Color(0xFF9AC92B),
        Color(0xFFFFE01B),
        Color(0xFFF37D2B),
        Color(0xFFEB3F9E),
        Color(0xFFA04CE5),
    )
    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .size(64.dp)
            .clip(RoundedCornerShape(16.dp))
    ) {
        Row(modifier = Modifier.fillMaxSize()) {
            stripeColors.forEach { c ->
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .background(c)
                )
            }
        }
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(6.dp))
                .background(Color(0xFFC91F78))
                .padding(horizontal = 6.dp, vertical = 2.dp)
        ) {
            Text(
                text = "kids",
                color = Color.White,
                fontSize = 15.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }
    }
}

@Composable
private fun ProfileTile(
    label: String,
    subtitle: String? = null,
    showDeleteBadge: Boolean = false,
    focusRequester: FocusRequester? = null,
    onClick: () -> Unit,
    content: @Composable () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) 1.09f else 1f,
        animationSpec = tween(durationMillis = 140),
        label = "profile_tile_scale"
    )
    val shape = RoundedCornerShape(26.dp)

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .width(138.dp)
            .then(if (focusRequester != null) Modifier.focusRequester(focusRequester) else Modifier)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(124.dp)
                .scale(scale)
                .clip(shape)
                .background(if (focused) ProfileTileFocusedBg else ProfileTileBg)
                .border(
                    width = if (focused) 3.5.dp else 1.5.dp,
                    color = when {
                        showDeleteBadge && focused -> Color(0xFFFF6B70)
                        focused -> KinoColors.Yellow
                        showDeleteBadge -> Color(0x66FF6B70)
                        else -> Color(0x18FFFFFF)
                    },
                    shape = shape
                )
        ) {
            content()
            if (showDeleteBadge) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0x99120608))
                ) {
                    Icon(
                        imageVector = Icons.Rounded.DeleteOutline,
                        contentDescription = "Удалить",
                        tint = Color(0xFFFF8A8E),
                        modifier = Modifier.size(44.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Text(
            text = label,
            color = if (focused) KinoColors.Yellow else Color(0xFFE8EBF2),
            fontSize = 15.sp,
            fontWeight = if (focused) FontWeight.Bold else FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )

        if (!subtitle.isNullOrBlank()) {
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = subtitle,
                color = if (showDeleteBadge) Color(0xFFFF8A8E) else KinoColors.TextSecondary,
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun KidsProfileTile(
    label: String = "Кино Плюс Kids",
    subtitle: String = "0–12+",
    showDeleteBadge: Boolean = false,
    focusRequester: FocusRequester? = null,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) 1.09f else 1f,
        animationSpec = tween(durationMillis = 140),
        label = "kids_tile_scale"
    )
    val shape = RoundedCornerShape(26.dp)
    val stripeColors = listOf(
        Color(0xFF1AA84A),
        Color(0xFF9AC92B),
        Color(0xFFFFE01B),
        Color(0xFFF37D2B),
        Color(0xFFEB3F9E),
        Color(0xFFA04CE5),
    )

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .width(138.dp)
            .then(if (focusRequester != null) Modifier.focusRequester(focusRequester) else Modifier)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(124.dp)
                .scale(scale)
                .clip(shape)
                .border(
                    width = if (focused) 3.5.dp else 1.5.dp,
                    color = when {
                        showDeleteBadge && focused -> Color(0xFFFF6B70)
                        focused -> KinoColors.Yellow
                        showDeleteBadge -> Color(0x66FF6B70)
                        else -> Color(0x28FFFFFF)
                    },
                    shape = shape
                )
        ) {
            Row(modifier = Modifier.fillMaxSize()) {
                stripeColors.forEach { color ->
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .background(color)
                    )
                }
            }

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFFC91F78))
                    .padding(horizontal = 12.dp, vertical = 4.dp)
            ) {
                Text(
                    text = "kids",
                    color = Color.White,
                    fontSize = 26.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = (-0.5).sp
                )
            }

            if (showDeleteBadge) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xAA120608))
                ) {
                    Icon(
                        imageVector = Icons.Rounded.DeleteOutline,
                        contentDescription = "Удалить",
                        tint = Color(0xFFFF8A8E),
                        modifier = Modifier.size(44.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Text(
            text = label,
            color = if (focused) KinoColors.Yellow else Color(0xFFE8EBF2),
            fontSize = 15.sp,
            fontWeight = if (focused) FontWeight.Bold else FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = subtitle,
            color = if (showDeleteBadge) Color(0xFFFF8A8E) else KinoColors.TextSecondary,
            fontSize = 12.sp,
            textAlign = TextAlign.Center,
            maxLines = 1
        )
    }
}
