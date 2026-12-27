package com.chronicle.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts

/**
 * Lightweight transparent trampoline Activity that allows FloatingArrowService's
 * overlay WebView to invoke Android's system image/file picker (onShowFileChooser)
 * cleanly above other apps.
 */
class FilePickerActivity : ComponentActivity() {

    private var delivered = false

    private val pickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        delivered = true
        val uris = extractUris(result.resultCode, result.data)
        FloatingArrowService.deliverFilePickerResult(uris)
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val acceptTypes = intent.getStringArrayExtra(EXTRA_ACCEPT_TYPES)
        val allowMultiple = intent.getBooleanExtra(EXTRA_ALLOW_MULTIPLE, false)

        val pickerIntent = buildFilePickerIntent(acceptTypes, allowMultiple)
        try {
            pickerLauncher.launch(pickerIntent)
        } catch (_: Exception) {
            try {
                val fallback = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = resolvePrimaryMimeType(acceptTypes)
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                }
                pickerLauncher.launch(Intent.createChooser(fallback, "Choose image"))
            } catch (_: Exception) {
                delivered = true
                FloatingArrowService.deliverFilePickerResult(null)
                finish()
            }
        }
    }

    override fun onDestroy() {
        if (!delivered) {
            FloatingArrowService.deliverFilePickerResult(null)
        }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_ACCEPT_TYPES = "extra_accept_types"
        const val EXTRA_ALLOW_MULTIPLE = "extra_allow_multiple"

        fun resolvePrimaryMimeType(acceptTypes: Array<String>?): String {
            val cleaned = acceptTypes
                ?.map { it.trim() }
                ?.filter { it.isNotEmpty() }
                .orEmpty()
            if (cleaned.isEmpty()) return "image/*"
            if (cleaned.all { it.startsWith("image/") }) return "image/*"
            return if (cleaned.size == 1) cleaned[0] else "*/*"
        }

        fun buildFilePickerIntent(acceptTypes: Array<String>?, allowMultiple: Boolean): Intent {
            val mime = resolvePrimaryMimeType(acceptTypes)
            return Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mime
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                if (allowMultiple) {
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                val validMimes = acceptTypes
                    ?.map { it.trim() }
                    ?.filter { it.contains("/") }
                    ?.toTypedArray()
                if (!validMimes.isNullOrEmpty() && mime == "*/*") {
                    putExtra(Intent.EXTRA_MIME_TYPES, validMimes)
                }
            }
        }

        fun extractUris(resultCode: Int, data: Intent?): Array<Uri>? {
            if (resultCode != Activity.RESULT_OK || data == null) return null
            val out = mutableListOf<Uri>()
            data.data?.let { out.add(it) }
            val clip = data.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) {
                    clip.getItemAt(i)?.uri?.let { uri ->
                        if (!out.contains(uri)) out.add(uri)
                    }
                }
            }
            return if (out.isEmpty()) null else out.toTypedArray()
        }
    }
}
