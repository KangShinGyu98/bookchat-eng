import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, getDoc } from "firebase/firestore";
import type { Book } from "./types";
import { getDatabase, connectDatabaseEmulator } from "firebase/database";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);

// Initialize App Check (only in production)
const isLocalhost = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

if (!isLocalhost) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

// Initialize services
export const auth = getAuth(app);

// IMPORTANT: Firebase Functions region must match the deployed region
export const functions = getFunctions(app, "us-central1");

// Realtime Database
export const rtdb = getDatabase(app);

// Firestore - use default database
// If you have a named database, change the second parameter
export const db = getFirestore(app);

// Connect to emulators when running locally
if (isLocalhost) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectDatabaseEmulator(rtdb, "127.0.0.1", 9000);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  console.log("Connected to Firebase emulators");
}

// ============================================
// Cloud Functions Callable Wrappers
// ============================================

// User registration
export const registerUser = httpsCallable(functions, "registerUser");

// Book operations
export const createBook = httpsCallable<
  {
    title: string;
    author: string;
    imageUrl?: string;
    question?: string;
    ISBN?: string;
    rating?: number;
    createdByName: string;
  },
  { ok: boolean; id?: string }
>(functions, "createBook");

// Question operations
export const createQuestion = httpsCallable<
  {
    bookId: string;
    text: string;
  },
  { ok: boolean }
>(functions, "createQuestion");

// Rating operations
export const createOrUpdateRating = httpsCallable<
  {
    bookId: string;
    rating: number;
  },
  { ok: boolean; status?: string; id?: string }
>(functions, "createOrUpdateRating");

// Subscription operations
export const subscribeToggleCall = httpsCallable<
  {
    bookId: string;
    subscribe: "subscribe" | "unsubscribe";
  },
  { ok: boolean; subscribeState: string }
>(functions, "subscribeToggleCall");

// Nickname operations
export const setNickname = httpsCallable<
  {
    nickname: string;
  },
  { ok: boolean; nickname?: string; normalizedNickname?: string }
>(functions, "setNickname");

// Message operations
export const sendMessage = httpsCallable<
  {
    bookId: string;
    text: string;
  },
  { ok: boolean }
>(functions, "sendMessage");

export const sendMainChatMessage = httpsCallable<
  {
    text: string;
  },
  { ok: boolean }
>(functions, "sendMainChatMessage");

// Book search API (Google Books)
export const searchGoogleBooks = httpsCallable<
  {
    query: string;
    mode: "title" | "author";
    startIndex?: number;
  },
  {
    items: Array<{
      title: string;
      author: string;
      image: string;
      isbn: string;
      publisher: string;
    }>;
    totalItems: number;
    startIndex: number;
    pageSize: number;
  }
>(functions, "searchGoogleBooks");

// ============================================
// Firestore Direct Queries
// ============================================

/**
 * Fetch a single book by ID from Firestore.
 * Used for immediate UI update after book creation (bypasses Algolia indexing delay).
 */
export async function getBookById(bookId: string): Promise<Book | null> {
  try {
    const docRef = doc(db, "books", bookId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return {
        objectID: docSnap.id,
        ...docSnap.data(),
      } as Book;
    }
    return null;
  } catch (error) {
    console.error("Error fetching book by ID:", error);
    return null;
  }
}
