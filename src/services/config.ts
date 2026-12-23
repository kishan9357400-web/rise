import firebaseAppletConfig from '../../firebase-applet-config.json';

export interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

export const firebaseConfig: FirebaseResolvedConfig = {
  apiKey: firebaseAppletConfig.apiKey.trim(),
  authDomain: firebaseAppletConfig.authDomain.trim(),
  projectId: firebaseAppletConfig.projectId.trim(),
  storageBucket: firebaseAppletConfig.storageBucket.trim(),
  messagingSenderId: firebaseAppletConfig.messagingSenderId.trim(),
  appId: firebaseAppletConfig.appId.trim(),
  firestoreDatabaseId: '(default)',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

// Android Package Name & OAuth Web Client ID for com.app.rise1795640139343
export const ANDROID_PACKAGE_NAME = 'com.app.rise1795640139343';
export const GOOGLE_WEB_CLIENT_ID =
  '707651504300-PASTE_YOUR_WEB_CLIENT_ID.apps.googleusercontent.com';
export const GOOGLE_ANDROID_CLIENT_ID = GOOGLE_WEB_CLIENT_ID;

