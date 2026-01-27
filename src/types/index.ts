// Core entity types for BookChat application

import type { Timestamp } from 'firebase/firestore';

export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  provider: string;
  nickname?: string;
  createdAt: Timestamp;
  autoSubscribe: boolean;
  notificationSetting: boolean;
  subscribedBooks: string[];
}

export interface Book {
  objectID?: string; // Algolia ID
  title: string;
  author: string;
  imageUrl: string;
  ISBN: string;
  ratingAvg: number | null;
  ratingSum: number | null;
  ratingCount: number | null;
  createdByUid: string;
  createdByName: string;
  createdAt: Timestamp | number;
  lastMessage: string | null;
  lastMessageAt: Timestamp | null;
  membersCount: number;
  subscribedMembers: number;
}

export interface Message {
  id?: string;
  text: string;
  senderUid: string;
  senderName: string;
  createdAt: Timestamp;
}

export interface Rating {
  id?: string;
  rating: number;
  createdBy: string;
  createdByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Question {
  id?: string;
  text: string;
  createdBy: string;
  createdByUid: string;
  createdAt: Timestamp;
}

export interface Notification {
  id: string;
  bookId: string;
  bookTitle: string;
  bookImageUrl: string;
  senderId: string;
  senderName: string;
  msgPreview: string;
  createdAt: Timestamp;
  read: boolean;
}

export interface Member {
  uid?: string;
  subscribe: boolean;
  joinedAt: Timestamp;
  lastAccessAt?: Timestamp;
}

export interface PresenceUser {
  uid: string;
  nickname?: string;
  photoURL?: string | null;
  isAnonymous: boolean;
  joinedAt: number;
  state?: 'online' | 'offline';
}

// Search/Filter types
export interface SearchCondition {
  pageIndex: number;
  pageSize: number;
  orderBy: 'recent' | 'rank' | 'memberCount' | 'lastMessagedAt';
  searchFilter: 'all' | 'title' | 'author' | 'writer';
  searchInput: string;
}

export interface AlgoliaSearchResult {
  hits: Book[];
  page: number;
  nbPages: number;
  nbHits: number;
  hitsPerPage: number;
}

// Google Books API types
export type SearchMode = 'title' | 'author';

export interface GoogleBookItem {
  title: string;
  author: string;
  image: string;
  isbn: string;
  publisher: string;
  description?: string;
}

export interface GoogleBooksSearchRequest {
  query: string;
  mode: SearchMode;
  startIndex?: number;
}

export interface GoogleBooksResponse {
  items: GoogleBookItem[];
  totalItems: number;
  startIndex: number;
  pageSize: number;
}

// Toast types
export type ToastType = 'info' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
}
