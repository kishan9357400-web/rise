export const ANDROID_MANIFEST_PERMISSIONS_SNIPPET = `<!-- Required AndroidManifest.xml Permissions for Rise Camera, Mic & Gallery -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />

<!-- Android 13+ (API 33+) Granular Media Permissions -->
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />

<!-- Legacy Storage Fallback for Android 12 and below (API <= 32) -->
<uses-permission
    android:name="android.permission.READ_EXTERNAL_STORAGE"
    android:maxSdkVersion="32" />

<!-- Optional Camera Hardware Feature Declarations (allows devices without front/flash) -->
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.camera.front" android:required="false" />`;

export const ANDROID_PERMISSIONS_LIST = [
  {
    name: 'android.permission.CAMERA',
    purpose: 'Live camera preview, photo capture, and video recording (back & front camera)',
  },
  {
    name: 'android.permission.RECORD_AUDIO',
    purpose: 'Microphone audio recording for Reels and video stories',
  },
  {
    name: 'android.permission.READ_MEDIA_IMAGES',
    purpose: 'Picking photos from Gallery on Android 13+ (API 33+)',
  },
  {
    name: 'android.permission.READ_MEDIA_VIDEO',
    purpose: 'Picking videos from Gallery for Reels & Stories on Android 13+ (API 33+)',
  },
] as const;
