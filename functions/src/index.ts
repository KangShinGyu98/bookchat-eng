/**
 * BookChat Cloud Functions
 *
 * IMPORTANT: Region is set to us-central1 as required.
 * All functions use Firebase Functions v2 API.
 *
 * Required secrets before deployment:
 * - GOOGLE_BOOKS_API_KEY (for Google Books API)
 *
 * To set secrets:
 * firebase functions:secrets:set GOOGLE_BOOKS_API_KEY
 */

import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";
import { getAuth } from "firebase-admin/auth";

// IMPORTANT: Functions region is us-central1
const FUNCTIONS_REGION = "us-central1";

// Presence entries older than this are ghosts left by a missed onDisconnect.
// Keep in sync with STALE_MS in src/hooks/usePresence.ts
const PRESENCE_STALE_MS = 15 * 60 * 1000;

// Global options
setGlobalOptions({ maxInstances: 10, region: FUNCTIONS_REGION });

// Initialize Firebase Admin
const app = initializeApp();

// Check if emulator
const isEmulator = process.env.FUNCTIONS_EMULATOR === "true" || !!process.env.FIRESTORE_EMULATOR_HOST;

// Database instances
// TODO: Update database name if using a named database in production
const db = getFirestore(app);
const rtdb = getDatabase(app);

// Secrets for external APIs
const GOOGLE_BOOKS_API_KEY = defineSecret("GOOGLE_BOOKS_API_KEY");

// Types
interface CallableContext {
  auth?: {
    uid: string;
    token: {
      firebase?: {
        sign_in_provider?: string;
      };
    };
  };
}

// Helper to normalize nickname
function normalizeNickname(raw: string): string {
  if (!raw) return "";

  // 1. NFC normalization (combine decomposed characters)
  let normalized = raw.normalize("NFC");

  // 2. Convert full-width characters to half-width (e.g., Ａ → A, １ → 1)
  normalized = normalized.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));

  // 3. Remove all whitespace (spaces, tabs, etc.)
  normalized = normalized.replace(/\s+/g, "");

  // 4. Remove emojis and special symbols
  // Removes: emojis, variation selectors, combining marks, zero-width chars
  normalized = normalized
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width chars
    .replace(/[\uFE00-\uFE0F]/g, "") // variation selectors
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, "") // emojis block 1
    .replace(/[\u{2600}-\u{26FF}]/gu, "") // misc symbols
    .replace(/[\u{2700}-\u{27BF}]/gu, "") // dingbats
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, ""); // emojis block 2

  // 5. Lowercase
  normalized = normalized.toLowerCase();

  return normalized;
}

// Validate nickname format (alphanumeric, Korean, Japanese, underscore only)
function isValidNicknameFormat(nickname: string): boolean {
  // Allow: letters (including Korean/Japanese), numbers, underscores
  // Disallow: special characters, spaces, emojis
  const validPattern = /^[\p{L}\p{N}_]+$/u;
  return validPattern.test(nickname);
}

// Helper to get date string from Timestamp (YYYY-MM-DD format, UTC)
function getDateStringFromTimestamp(timestamp: Timestamp): string {
  return timestamp.toDate().toISOString().split("T")[0];
}

// ============================================
// GOOGLE BOOKS API
// ============================================

// Search mode type
type SearchMode = "title" | "author";

// Google Books API volume item type
interface GoogleBooksVolumeItem {
  id: string;
  volumeInfo: {
    title?: string;
    authors?: string[];
    publisher?: string;
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
    industryIdentifiers?: Array<{
      type: string;
      identifier: string;
    }>;
  };
}

/**
 * Build Google Books API query string based on search mode
 * @param {string} query - The search query string
 * @param {SearchMode} mode - The search mode (title or author)
 * @return {string} The formatted Google Books API query string
 */
function buildGoogleBooksQuery(query: string, mode: SearchMode): string {
  // Escape quotes in query for phrase matching
  const phrase = query.replace(/"/g, '\\"');

  switch (mode) {
  case "title":
    return `intitle:"${phrase}"`;
  case "author":
    return `inauthor:"${phrase}"`;
  default:
    return `intitle:"${phrase}"`;
  }
}

/**
 * Search books using Google Books API
 * Supports pagination with startIndex and search mode selection
 */
export const searchGoogleBooks = onCall(
  {
    region: FUNCTIONS_REGION,
    secrets: [GOOGLE_BOOKS_API_KEY],
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { query?: string; mode?: SearchMode; startIndex?: number };
      auth: CallableContext["auth"];
    };

    // Auth check
    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required.");
    }

    const query = data?.query;
    if (!query || !String(query).trim()) {
      throw new HttpsError("invalid-argument", "Query required.");
    }
    if (String(query).trim().length > 50) {
      throw new HttpsError("invalid-argument", "Search query max 50 characters.");
    }

    // Validate mode (default to "title")
    const mode: SearchMode = ["title", "author"].includes(data?.mode || "") ? (data.mode as SearchMode) : "title";

    // Validate startIndex (default to 0)
    const startIndex = Math.max(0, Math.floor(Number(data?.startIndex) || 0));

    const PAGE_SIZE = 40;

    try {
      const apiKey = GOOGLE_BOOKS_API_KEY.value();
      const q = buildGoogleBooksQuery(String(query).trim(), mode);

      const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
        q,
      )}&langRestrict=en&printType=books&maxResults=${PAGE_SIZE}&startIndex=${startIndex}&key=${apiKey}`;

      const response = await fetch(url);
      const bodyText = await response.text();

      let json: { items?: GoogleBooksVolumeItem[]; totalItems?: number };
      try {
        json = JSON.parse(bodyText);
      } catch {
        logger.error("Google Books response parse failed", { body: bodyText.slice(0, 500) });
        throw new HttpsError("internal", "Google Books response parse failed.");
      }

      if (!response.ok) {
        logger.error("Google Books API error", { status: response.status, body: bodyText.slice(0, 500) });
        throw new HttpsError("internal", `Google Books API error: ${response.status}`);
      }

      // Transform Google Books response to match frontend format
      const items = (json.items || []).map((item: GoogleBooksVolumeItem) => {
        const volumeInfo = item.volumeInfo || {};

        // Get ISBN (prefer ISBN_13, fallback to ISBN_10)
        const isbn13 = volumeInfo.industryIdentifiers?.find((id) => id.type === "ISBN_13");
        const isbn10 = volumeInfo.industryIdentifiers?.find((id) => id.type === "ISBN_10");
        const isbn = isbn13?.identifier || isbn10?.identifier || "";

        // Get image URL (use thumbnail, convert to https)
        let image = volumeInfo.imageLinks?.thumbnail || volumeInfo.imageLinks?.smallThumbnail || "";
        if (image.startsWith("http://")) {
          image = image.replace("http://", "https://");
        }

        return {
          title: volumeInfo.title || "",
          author: (volumeInfo.authors || []).join(", "),
          image,
          isbn,
          publisher: volumeInfo.publisher || "",
        };
      });

      return {
        items,
        totalItems: json.totalItems || 0,
        startIndex,
        pageSize: PAGE_SIZE,
      };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("searchGoogleBooks error", e);
      throw new HttpsError("internal", "Book search failed.");
    }
  },
);

// ============================================
// USER MANAGEMENT
// ============================================

/**
 * Register a new user document
 */
export const registerUser = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { auth } = request as { auth: CallableContext["auth"] };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required.");
    }

    const uid = auth.uid;
    const userRecord = await getAuth().getUser(uid);
    const userRef = db.doc(`users/${uid}`);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) {
        tx.set(userRef, {
          uid,
          email: userRecord.email ?? null,
          displayName: userRecord.displayName ?? null,
          photoURL: userRecord.photoURL ?? null,
          provider: userRecord.providerData?.[0]?.providerId ?? "unknown",
          createdAt: Timestamp.now(),
          autoSubscribe: true,
          notificationSetting: true,
        });
      }
    });

    return { ok: true };
  },
);

/**
 * Set user nickname (one-time only)
 */
export const setNickname = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as { data: { nickname?: string }; auth: CallableContext["auth"] };
    const now = Timestamp.now();

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required for nickname.");
    }

    const uid = auth.uid;
    const rawNickname = String(data?.nickname || "").trim();
    if (!rawNickname) {
      throw new HttpsError("invalid-argument", "Please enter a nickname.");
    }
    if (rawNickname.length > 50) {
      throw new HttpsError("invalid-argument", "Nickname max 50 characters.");
    }

    const normalizedNickname = normalizeNickname(rawNickname);
    if (!normalizedNickname) {
      throw new HttpsError("invalid-argument", "Please enter a nickname.");
    }

    // Validate format (only letters, numbers, underscores allowed)
    if (!isValidNicknameFormat(normalizedNickname)) {
      throw new HttpsError("invalid-argument", "Nickname can only contain letters, numbers, and underscores.");
    }

    const userRef = db.collection("users").doc(uid);
    const newNickRef = db.collection("nicknames").doc(normalizedNickname);

    try {
      await db.runTransaction(async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
          throw new HttpsError("failed-precondition", "User not found. Please login again.");
        }

        // Check if nickname already set
        const existingNickname = userSnap.data()?.nickname;
        if (existingNickname) {
          throw new HttpsError("failed-precondition", "Nickname cannot be changed.");
        }

        // Check for duplicate
        const newNickSnap = await tx.get(newNickRef);
        if (newNickSnap.exists) {
          throw new HttpsError("already-exists", "Nickname already in use.");
        }

        // Reserve nickname
        tx.set(newNickRef, {
          nickname: rawNickname,
          normalizedNickname,
          uid,
          createdAt: now,
          updatedAt: now,
        });

        // Update user
        tx.set(userRef, { nickname: rawNickname }, { merge: true });
      });

      return { ok: true, nickname: rawNickname, normalizedNickname };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("setNickname error", e);
      throw new HttpsError("internal", "setNickname failed.");
    }
  },
);

// ============================================
// BOOK MANAGEMENT
// ============================================

/**
 * Create a new book
 */
export const createBook = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: {
        title?: string;
        author?: string;
        imageUrl?: string;
        question?: string;
        ISBN?: string;
      };
      auth: CallableContext["auth"];
    };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const uid = auth.uid;
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required to register books.");
    }

    const { title, author, imageUrl = "", question = "", ISBN = "" } = data || {};
    if (!title || !author) {
      throw new HttpsError("invalid-argument", "Title and author required.");
    }
    if (String(title).trim().length > 300) {
      throw new HttpsError("invalid-argument", "Title max 300 characters.");
    }
    if (String(author).trim().length > 150) {
      throw new HttpsError("invalid-argument", "Author max 150 characters.");
    }
    if (String(question).trim().length > 500) {
      throw new HttpsError("invalid-argument", "Question max 500 characters.");
    }

    const userSnap = await db.collection("users").doc(uid).get();
    if (!userSnap.exists || !userSnap.data()?.nickname) {
      throw new HttpsError("failed-precondition", "Please set your nickname first.");
    }

    const createdByName = String(userSnap.data()?.nickname);
    let bookId: string | null = null;
    const now = Timestamp.now();

    try {
      await db.runTransaction(async (tx) => {
        // ISBN duplicate check
        if (ISBN) {
          const existingSnap = await tx.get(db.collection("books").where("ISBN", "==", ISBN).limit(1));
          if (!existingSnap.empty) {
            throw new HttpsError("already-exists", "Book already registered.");
          }
        }

        const bookRef = db.collection("books").doc();
        bookId = bookRef.id;

        // Create question if provided
        if (question) {
          const questionRef = bookRef.collection("questions").doc();
          tx.set(questionRef, {
            text: question,
            createdBy: createdByName,
            createdByUid: uid,
            createdAt: now,
          });
        }

        // Create book
        tx.set(bookRef, {
          title,
          author,
          ratingAvg: null,
          ratingSum: null,
          ratingCount: null,
          imageUrl,
          createdByUid: uid,
          createdByName,
          createdAt: now,
          lastMessage: null,
          lastMessageAt: null,
          membersCount: 1,
          subscribedMembers: 1,
          ISBN: ISBN || "",
        });

        // Add creator as member
        tx.set(bookRef.collection("members").doc(uid), {
          subscribe: true,
          joinedAt: now,
        });

        // Add to user's subscribed books
        tx.set(db.collection("users").doc(uid), { subscribedBooks: FieldValue.arrayUnion(bookRef.id) }, { merge: true });
      });

      return { ok: true, id: bookId };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("createBook error", e);
      throw new HttpsError("internal", "createBook failed.");
    }
  },
);

/**
 * Create a discussion question
 */
export const createQuestion = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { bookId?: string; text?: string };
      auth: CallableContext["auth"];
    };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const uid = auth.uid;
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required to add questions.");
    }

    const { bookId, text } = data || {};
    if (!bookId) {
      throw new HttpsError("invalid-argument", "bookId required.");
    }
    if (!text || !String(text).trim()) {
      throw new HttpsError("invalid-argument", "Question text required.");
    }
    if (String(text).trim().length > 300) {
      throw new HttpsError("invalid-argument", "Question max 300 characters.");
    }

    const userSnap = await db.collection("users").doc(uid).get();
    if (!userSnap.exists || !userSnap.data()?.nickname) {
      throw new HttpsError("failed-precondition", "Please set your nickname first.");
    }
    const createdBy = String(userSnap.data()?.nickname);
    const normalizedText = String(text).trim();

    const questionsRef = db.collection("books").doc(bookId).collection("questions");
    const myQuestionRef = questionsRef.where("createdByUid", "==", uid).limit(3);

    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(questionsRef);
        const mySnap = await tx.get(myQuestionRef);

        if (mySnap.size >= 3) {
          throw new HttpsError("failed-precondition", "Max 3 questions per user.");
        }

        const isDuplicate = snap.docs.some((d) => (d.data().text || "") === normalizedText);
        if (isDuplicate) {
          throw new HttpsError("already-exists", "Duplicate question.");
        }

        const newRef = questionsRef.doc();
        tx.set(newRef, {
          text: normalizedText,
          createdBy,
          createdByUid: uid,
          createdAt: Timestamp.now(),
        });
      });

      return { ok: true };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("createQuestion error", e);
      throw new HttpsError("internal", "createQuestion failed.");
    }
  },
);

/**
 * Create or update book rating
 */
export const createOrUpdateRating = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { bookId?: string; rating?: number };
      auth: CallableContext["auth"];
    };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required.");
    }

    const uid = auth.uid;
    const { bookId, rating } = data || {};

    if (!bookId) {
      throw new HttpsError("invalid-argument", "bookId required.");
    }

    const ratingNum = Number(rating);
    if (!Number.isFinite(ratingNum) || ratingNum < 0 || ratingNum > 5 || !Number.isInteger(ratingNum * 2)) {
      throw new HttpsError("invalid-argument", "Invalid rating value.");
    }

    const userSnap = await db.collection("users").doc(uid).get();
    const nickname = userSnap.exists ? userSnap.data()?.nickname : null;
    if (!nickname) {
      throw new HttpsError("failed-precondition", "Please set your nickname first.");
    }

    const bookRef = db.collection("books").doc(bookId);
    const ratingsCol = bookRef.collection("ratings");

    try {
      const result = await db.runTransaction(async (tx) => {
        const bookDoc = await tx.get(bookRef);
        if (!bookDoc.exists) {
          throw new HttpsError("not-found", "Book not found.");
        }

        const existingQ = ratingsCol.where("createdByUid", "==", uid).limit(1);
        const existingSnap = await tx.get(existingQ);

        const bookData = bookDoc.data() || {};
        const prevSum = Number(bookData.ratingSum || 0);
        const prevCount = Number(bookData.ratingCount || 0);
        const now = Timestamp.now();

        if (existingSnap.empty) {
          // Create new rating
          const newRef = ratingsCol.doc();
          tx.set(newRef, {
            rating: ratingNum,
            createdBy: nickname,
            createdByUid: uid,
            createdAt: now,
            updatedAt: now,
          });

          const newSum = prevSum + ratingNum;
          const newCount = prevCount + 1;
          const newAvg = Number((newSum / newCount).toFixed(1));

          tx.update(bookRef, {
            ratingSum: newSum,
            ratingCount: newCount,
            ratingAvg: newAvg,
            updatedAt: now,
          });

          return { status: "CREATED", id: newRef.id };
        } else {
          // Update existing rating
          const docSnap = existingSnap.docs[0];
          const oldRating = Number(docSnap.data()?.rating || 0);

          tx.update(docSnap.ref, {
            rating: ratingNum,
            updatedAt: now,
          });

          const newSum = prevSum - oldRating + ratingNum;
          const newAvg = prevCount > 0 ? Number((newSum / prevCount).toFixed(1)) : null;

          tx.update(bookRef, {
            ratingSum: newSum,
            ratingAvg: newAvg,
            updatedAt: now,
          });

          return { status: "UPDATED", id: docSnap.id };
        }
      });

      return { ok: true, ...result };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("createOrUpdateRating error", e);
      throw new HttpsError("internal", "createOrUpdateRating failed.");
    }
  },
);

/**
 * Toggle book subscription
 */
export const subscribeToggleCall = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { bookId?: string; subscribe?: string };
      auth: CallableContext["auth"];
    };
    const now = Timestamp.now();

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required.");
    }

    const uid = auth.uid;
    const { bookId, subscribe } = data || {};

    if (!bookId) {
      throw new HttpsError("invalid-argument", "bookId required.");
    }

    try {
      await db.runTransaction(async (tx) => {
        const bookRef = db.collection("books").doc(bookId);
        const memberRef = bookRef.collection("members").doc(uid);
        const userRef = db.collection("users").doc(uid);

        const [memberSnap, userSnap] = await Promise.all([tx.get(memberRef), tx.get(userRef)]);

        if (!userSnap.exists) {
          throw new HttpsError("not-found", "User not found.");
        }

        if (subscribe === "subscribe") {
          if (!memberSnap.exists) {
            // First join
            tx.set(memberRef, {
              joinedAt: now,
              lastAccessAt: now,
              subscribe: true,
            });
            tx.update(bookRef, {
              membersCount: FieldValue.increment(1),
              subscribedMembers: FieldValue.increment(1),
            });
          } else {
            const wasSubscribed = memberSnap.data()?.subscribe === true;
            tx.update(memberRef, {
              subscribe: true,
              lastAccessAt: now,
            });
            if (!wasSubscribed) {
              tx.update(bookRef, {
                subscribedMembers: FieldValue.increment(1),
              });
            }
          }
          tx.update(userRef, {
            subscribedBooks: FieldValue.arrayUnion(bookId),
          });
        } else {
          // Unsubscribe
          if (!memberSnap.exists) {
            throw new HttpsError("not-found", "Subscription not found.");
          }

          const wasSubscribed = memberSnap.data()?.subscribe === true;
          tx.update(memberRef, {
            subscribe: false,
            lastAccessAt: now,
          });
          tx.update(userRef, {
            subscribedBooks: FieldValue.arrayRemove(bookId),
          });
          if (wasSubscribed) {
            tx.update(bookRef, {
              subscribedMembers: FieldValue.increment(-1),
            });
          }
        }
      });

      return { ok: true, subscribeState: data?.subscribe };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("subscribeToggleCall error", e);
      throw new HttpsError("internal", "subscribeToggleCall failed.");
    }
  },
);

// ============================================
// MESSAGING
// ============================================

/**
 * Send a message in a book discussion
 */
export const sendMessage = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { bookId?: string; text?: string };
      auth: CallableContext["auth"];
    };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Login required.");
    }
    const provider = auth.token?.firebase?.sign_in_provider;
    if (provider === "anonymous") {
      throw new HttpsError("permission-denied", "Login required.");
    }

    const uid = auth.uid;
    const { bookId, text } = data || {};

    if (!bookId || typeof bookId !== "string" || !bookId.trim()) {
      throw new HttpsError("invalid-argument", "bookId required.");
    }

    if (typeof text !== "string") {
      throw new HttpsError("invalid-argument", "Invalid message.");
    }
    if (!text) {
      throw new HttpsError("invalid-argument", "Empty message not allowed.");
    }
    if (text.length > 1000) {
      throw new HttpsError("invalid-argument", "Message max 1000 characters.");
    }

    try {
      const [userSnap, bookSnap] = await Promise.all([db.collection("users").doc(uid).get(), db.collection("books").doc(bookId).get()]);

      if (!bookSnap.exists) {
        throw new HttpsError("not-found", "Book not found.");
      }

      if (!userSnap.exists || !userSnap.data()?.nickname) {
        throw new HttpsError("failed-precondition", "Please set your nickname first.");
      }
      const nickname = userSnap.data()?.nickname;

      await db.collection("books").doc(bookId).collection("messages").add({
        text,
        senderUid: uid,
        senderName: nickname,
        createdAt: Timestamp.now(),
      });

      return { ok: true };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("sendMessage error", e);
      throw new HttpsError("internal", "sendMessage failed.");
    }
  },
);

/**
 * Send a message in the main global chat
 */
export const sendMainChatMessage = onCall(
  {
    region: FUNCTIONS_REGION,
    enforceAppCheck: !isEmulator,
  },
  async (request) => {
    const { data, auth } = request as {
      data: { text?: string };
      auth: CallableContext["auth"];
    };

    if (!auth) {
      throw new HttpsError("unauthenticated", "Please refresh and try again.");
    }

    const uid = auth.uid;
    const { text } = data || {};
    const now = Timestamp.now();
    const roomDate = getDateStringFromTimestamp(now);

    if (typeof text !== "string") {
      throw new HttpsError("invalid-argument", "Invalid message.");
    }
    if (!text) {
      throw new HttpsError("invalid-argument", "Empty message not allowed.");
    }
    if (text.length > 100) {
      throw new HttpsError("invalid-argument", "Message max 100 characters.");
    }

    try {
      const userSnap = await db.collection("users").doc(uid).get();
      const nickname = userSnap.exists ? userSnap.data()?.nickname : null;
      const senderName = nickname || `Anonymous#${uid.slice(0, 4)}`;

      await db.collection("chatrooms").doc(roomDate).collection("messages").add({
        text,
        senderUid: uid,
        senderName,
        createdAt: now,
      });

      return { ok: true };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      logger.error("sendMainChatMessage error", e);
      throw new HttpsError("internal", "sendMainChatMessage failed.");
    }
  },
);

// ============================================
// FIRESTORE TRIGGERS
// ============================================

/**
 * Trigger: New message in book → update book metadata and notify subscribers
 */
export const onMessage = onDocumentCreated(
  {
    document: "books/{bookId}/messages/{msgId}",
    region: FUNCTIONS_REGION,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const bookId = event.params.bookId;
    const message = snap.data();
    const writePromises: Promise<unknown>[] = [];

    // Update book metadata
    const bookRef = db.collection("books").doc(bookId);
    writePromises.push(
      bookRef.update({
        lastMessage: message.text,
        lastMessageAt: Timestamp.now(),
      }),
    );

    // Get subscribers
    const subscribers = await db.collection("users").where("subscribedBooks", "array-contains", bookId).get();

    if (subscribers.empty) {
      await Promise.all(writePromises);
      return;
    }

    // Get online users from RTDB
    const presenceSnap = await rtdb.ref(`presence/${bookId}/users`).get();
    const presenceData = presenceSnap.val() || {};

    type PresenceInfo = {
      state?: "online" | "offline";
      joinedAt?: number;
      lastActive?: number;
    };

    const now = Date.now();

    const onlineUsers = Object.entries(presenceData as Record<string, PresenceInfo>)
      .filter(
        ([, info]) =>
          info.state === "online" && now - (info.lastActive ?? info.joinedAt ?? 0) < PRESENCE_STALE_MS,
      )
      .map(([uid]) => uid);

    // Filter out online users - only notify offline subscribers
    const notifyTargets = subscribers.docs.filter((doc) => !onlineUsers.includes(doc.id));

    // Get book data for notification
    const bookDoc = await bookRef.get();
    const bookData = bookDoc.data() || {};

    // Create/update notifications
    writePromises.push(
      ...notifyTargets.map(async (user) => {
        // Check notification setting
        const userData = user.data();
        if (userData.notificationSetting === false) return;

        const notificationsRef = db.collection("users").doc(user.id).collection("notifications");

        // Check for existing unread notification for this book
        const existingSnap = await notificationsRef.where("bookId", "==", bookId).where("read", "==", false).limit(1).get();

        const payload = {
          bookId,
          bookTitle: bookData.title || "Untitled",
          bookImageUrl: bookData.imageUrl || "",
          senderId: message.senderUid,
          senderName: message.senderName || "Anonymous",
          msgPreview: message.text,
          createdAt: Timestamp.now(),
        };

        if (existingSnap.empty) {
          // Create new notification
          await notificationsRef.add({
            ...payload,
            read: false,
          });
        } else {
          // Update existing notification
          const docRef = existingSnap.docs[0].ref;
          await docRef.update(payload);
        }
      }),
    );

    await Promise.all(writePromises);
  },
);
