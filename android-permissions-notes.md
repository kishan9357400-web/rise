# Android APK Wrapper Permissions Reference (`AndroidManifest.xml`)

When wrapping Rise into an Android APK (via Capacitor, Cordova, or a custom Android `WebView`), include the following permissions in `app/src/main/AndroidManifest.xml`:

```xml
<!-- Camera & Microphone for live capture and Reels -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />

<!-- Android 13+ (API 33+) Gallery / Media Access -->
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />

<!-- Legacy Storage Fallback for Android 12 and below (API <= 32) -->
<uses-permission
    android:name="android.permission.READ_EXTERNAL_STORAGE"
    android:maxSdkVersion="32" />

<!-- Allow front and back camera usage without requiring specific hardware -->
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.camera.front" android:required="false" />
```

## WebView Bridge Notes

1. **Runtime Permissions (`ActivityCompat.requestPermissions`)**: Request `CAMERA`, `RECORD_AUDIO`, `READ_MEDIA_IMAGES`, and `READ_MEDIA_VIDEO` at runtime before granting WebView access.
2. **WebRTC / `getUserMedia` (`WebChromeClient.onPermissionRequest`)**: Grant `PermissionRequest.RESOURCE_VIDEO_CAPTURE` and `PermissionRequest.RESOURCE_AUDIO_CAPTURE` after runtime Android permissions are granted.
3. **Device Camera & Gallery Fallback (`WebChromeClient.onShowFileChooser`)**: Support `<input type="file" accept="image/*,video/*" capture="environment" />` and `capture="user"` (front camera) by launching an Android `MediaStore.ACTION_IMAGE_CAPTURE` / `MediaStore.ACTION_VIDEO_CAPTURE` + gallery chooser intent.
