package com.corpkn.kinoplustv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.corpkn.kinoplustv.data.SupabaseApi
import com.corpkn.kinoplustv.data.UserSession
import com.corpkn.kinoplustv.theme.KinoColors
import kotlinx.coroutines.launch

@Composable
fun AuthScreen(
    onSignedIn: (UserSession) -> Unit,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var step by remember { mutableStateOf("email") }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }

    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .fillMaxSize()
            .background(KinoColors.Background)
            .padding(32.dp)
    ) {
        Column(
            modifier = Modifier
                .width(500.dp)
                .clip(RoundedCornerShape(28.dp))
                .background(KinoColors.Surface)
                .border(1.dp, KinoColors.Border, RoundedCornerShape(28.dp))
                .padding(36.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            WordmarkLogo(height = 28.dp)

            if (step == "email") {
                Text(
                    text = "Вход по коду на почту",
                    color = KinoColors.TextPrimary,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = "Тот же аккаунт, что и на сайте: избранное и история синхронизируются автоматически.",
                    color = KinoColors.TextSecondary,
                    fontSize = 14.sp
                )

                TvTextInput(
                    label = "Имя (необязательно)",
                    value = name,
                    placeholder = "Например, Алексей",
                    onValueChange = { name = it }
                )

                TvTextInput(
                    label = "Электронная почта",
                    value = email,
                    placeholder = "you@example.com",
                    keyboardType = KeyboardType.Email,
                    onValueChange = { email = it }
                )

                if (error.isNotBlank()) {
                    Text(text = error, color = KinoColors.Error, fontSize = 13.sp)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    TvButton(
                        label = if (loading) "Отправляем..." else "Получить код",
                        accent = true,
                        onClick = {
                            if (loading) return@TvButton
                            val cleaned = email.trim().lowercase()
                            if (!cleaned.contains("@") || !cleaned.contains(".")) {
                                error = "Введите корректную почту"
                                return@TvButton
                            }
                            loading = true
                            error = ""
                            scope.launch {
                                val res = SupabaseApi.sendOtpCode(cleaned, name)
                                loading = false
                                res.onSuccess {
                                    step = "code"
                                    notice = "Код отправлен на $cleaned"
                                }.onFailure {
                                    error = it.message ?: "Не удалось отправить код"
                                }
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                    TvButton(label = "Назад", onClick = onBack)
                }
            } else {
                Text(
                    text = "Введите код из письма",
                    color = KinoColors.TextPrimary,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = notice,
                    color = KinoColors.TextSecondary,
                    fontSize = 14.sp
                )

                TvTextInput(
                    label = "6-значный код",
                    value = code,
                    placeholder = "123456",
                    keyboardType = KeyboardType.Number,
                    centered = true,
                    onValueChange = { code = it.filter(Char::isDigit).take(8) }
                )

                if (error.isNotBlank()) {
                    Text(text = error, color = KinoColors.Error, fontSize = 13.sp)
                }

                if (loading) {
                    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = KinoColors.Yellow)
                    }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TvButton(
                            label = "Войти",
                            accent = true,
                            onClick = {
                                val token = code.filter(Char::isDigit)
                                if (token.length < 6) {
                                    error = "Введите код целиком"
                                    return@TvButton
                                }
                                loading = true
                                error = ""
                                scope.launch {
                                    val res = SupabaseApi.verifyOtpCode(email, token)
                                    loading = false
                                    res.onSuccess(onSignedIn)
                                        .onFailure { error = it.message ?: "Неверный код" }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        TvButton(
                            label = "Другая почта",
                            onClick = {
                                step = "email"
                                code = ""
                                error = ""
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TvTextInput(
    label: String,
    value: String,
    placeholder: String,
    keyboardType: KeyboardType = KeyboardType.Text,
    centered: Boolean = false,
    onValueChange: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(text = label, color = KinoColors.TextSecondary, fontSize = 13.sp)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(KinoColors.SurfaceElevated)
                .border(1.dp, KinoColors.BorderStrong, RoundedCornerShape(14.dp))
                .padding(horizontal = 16.dp),
            contentAlignment = if (centered) Alignment.Center else Alignment.CenterStart
        ) {
            if (value.isEmpty()) {
                Text(
                    text = placeholder,
                    color = KinoColors.TextMuted,
                    fontSize = if (centered) 20.sp else 15.sp,
                    textAlign = if (centered) TextAlign.Center else TextAlign.Start
                )
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
                cursorBrush = SolidColor(KinoColors.Yellow),
                textStyle = TextStyle(
                    color = KinoColors.TextPrimary,
                    fontSize = if (centered) 22.sp else 15.sp,
                    fontWeight = if (centered) FontWeight.Bold else FontWeight.Normal,
                    letterSpacing = if (centered) 6.sp else 0.sp,
                    textAlign = if (centered) TextAlign.Center else TextAlign.Start
                ),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
