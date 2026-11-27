import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { GoogleChatMessage, GoogleChatSpace } from '../types/chat';

export const GOOGLE_CHAT_SCOPES = [
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
];

export const GOOGLE_CHAT_CONFIG_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${firebaseConfig.projectId}`;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_CHAT_SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve Google Workspace access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logoutGoogleChat = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

export class GoogleChatApiError extends Error {
  status: number;
  isAppNotFound: boolean;
  isWorkspaceRequired: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    const lower = message.toLowerCase();
    this.isAppNotFound =
      status === 404 || lower.includes('google chat app not found');
    this.isWorkspaceRequired =
      status === 403 ||
      lower.includes('workspace') ||
      lower.includes('consumer') ||
      lower.includes('insufficient');
  }
}

async function chatFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new GoogleChatApiError('Google Chat sign-in required.', 401);
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let errMessage = `Google Chat API error (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        errMessage = errJson.error.message;
      }
    } catch {
      // Ignore parse failure
    }
    throw new GoogleChatApiError(errMessage, res.status);
  }

  return (await res.json()) as T;
}

export async function listChatSpaces(): Promise<GoogleChatSpace[]> {
  const data = await chatFetch<{ spaces?: GoogleChatSpace[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=30'
  );
  return data.spaces ?? [];
}

export async function listSpaceMessages(
  spaceName: string
): Promise<GoogleChatMessage[]> {
  const safeName = spaceName.startsWith('spaces/')
    ? spaceName
    : `spaces/${spaceName}`;
  const data = await chatFetch<{ messages?: GoogleChatMessage[] }>(
    `https://chat.googleapis.com/v1/${safeName}/messages?pageSize=25&orderBy=createTime%20desc`
  );
  return (data.messages ?? []).slice().reverse();
}

export async function postSpaceMessage(
  spaceName: string,
  text: string
): Promise<GoogleChatMessage> {
  const safeName = spaceName.startsWith('spaces/')
    ? spaceName
    : `spaces/${spaceName}`;
  return chatFetch<GoogleChatMessage>(
    `https://chat.googleapis.com/v1/${safeName}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    }
  );
}
