package com.arth.ai

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal object SecureTokenStore {
    private const val KEY_ALIAS = "arth_ai_backend_token"
    private const val PREFS = "arth_secure_settings"
    private const val CIPHER_TEXT = "backend_token_cipher"
    private const val IV_LENGTH = 12

    fun read(context: Context): String {
        val encoded = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(CIPHER_TEXT, null) ?: return ""
        try {
            val data = Base64.decode(encoded, Base64.NO_WRAP)
            if (data.size <= IV_LENGTH) throw IOException("Saved backend token data is incomplete.")
            val iv = data.copyOfRange(0, IV_LENGTH)
            val ciphertext = data.copyOfRange(IV_LENGTH, data.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, loadOrCreateKey(), GCMParameterSpec(128, iv))
            return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        } catch (error: GeneralSecurityException) {
            throw IOException("Could not decrypt the saved backend token. Save the connection settings again.", error)
        } catch (error: IllegalArgumentException) {
            throw IOException("Saved backend token data is invalid. Save the connection settings again.", error)
        }
    }

    fun write(context: Context, token: String) {
        val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (token.isBlank()) {
            preferences.edit().remove(CIPHER_TEXT).apply()
            return
        }
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, loadOrCreateKey())
            val encrypted = cipher.iv + cipher.doFinal(token.toByteArray(Charsets.UTF_8))
            preferences.edit().putString(CIPHER_TEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP)).apply()
        } catch (error: GeneralSecurityException) {
            throw IOException("Could not securely save the backend token.", error)
        }
    }

    private fun loadOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
}
