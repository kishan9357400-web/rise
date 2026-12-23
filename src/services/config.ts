import firebaseAppletConfig from '../../firebase-applet-config.json';

const env = import.meta.env ?? {};

export interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

function normalizeDatabaseId(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || /^(?:\()?default(?:\))?$/i.test(trimmed)) {
    return '(default)';
  }
  return trimmed;
}

const resolvedProjectId = (env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId).trim();
const resolvedApiKey = (env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey).trim();

// If the user overrode the Firebase project or API key via VITE_FIREBASE_* env vars
// without specifying VITE_FIREBASE_DATABASE_ID, default to '(default)' instead of
// inheriting the AI Studio named database ID from another project.
const usesCustomProject =
  (Boolean(env.VITE_FIREBASE_PROJECT_ID) &&
    resolvedProjectId !== firebaseAppletConfig.projectId) ||
  (Boolean(env.VITE_FIREBASE_API_KEY) &&
    resolvedApiKey !== firebaseAppletConfig.apiKey);

const resolvedDatabaseId = env.VITE_FIREBASE_DATABASE_ID
  ? normalizeDatabaseId(env.VITE_FIREBASE_DATABASE_ID)
  : usesCustomProject
    ? '(default)'
    : normalizeDatabaseId(firebaseAppletConfig.firestoreDatabaseId);

export const firebaseConfig: FirebaseResolvedConfig = {
  apiKey: resolvedApiKey,
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain).trim(),
  projectId: resolvedProjectId,
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket).trim(),
  messagingSenderId: (
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId
  ).trim(),
  appId: (env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId).trim(),
  firestoreDatabaseId: resolvedDatabaseId,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.projectId !== 'remixed-project-id'
  );
}

// Android Package Name & OAuth Web Client ID for com.app.rise1795640139343
export const ANDROID_PACKAGE_NAME = 'com.app.rise1795640139343';
export const GOOGLE_WEB_CLIENT_ID =
  firebaseAppletConfig.oAuthClientId ||
  '543427962944-7f9rkk1aci6oao4uh3v857jf2mumsdfe.apps.googleusercontent.com';
export const GOOGLE_ANDROID_CLIENT_ID = GOOGLE_WEB_CLIENT_ID;

