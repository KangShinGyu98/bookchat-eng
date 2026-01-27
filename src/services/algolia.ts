/**
 * Algolia Search Service
 *
 * TODO: Configure the following before deployment:
 * 1. Set VITE_ALGOLIA_APP_ID in your .env files
 * 2. Set VITE_ALGOLIA_SEARCH_KEY in your .env files (Search-Only API Key)
 * 3. Set VITE_ALGOLIA_INDEX_NAME in your .env files
 *
 * Index variants for sorting (create these in Algolia dashboard as replicas):
 * - {INDEX_NAME}_createdAt - sorted by createdAt descending (most recent)
 * - {INDEX_NAME}_rating - sorted by ratingAvg descending (highest rated)
 * - {INDEX_NAME}_membersCount - sorted by membersCount descending (most members)
 * - {INDEX_NAME}_lastMessagedAt - sorted by lastMessageAt descending (recent activity)
 */

import { liteClient as algoliasearch } from "algoliasearch/lite";
import type { Book, SearchCondition, AlgoliaSearchResult } from "../types";

// ============================================
// ALGOLIA CONFIGURATION - UPDATE THESE VALUES
// ============================================

// TODO: Replace these placeholder values with your actual Algolia credentials
// Option 1: Use environment variables (recommended for production)
const ALGOLIA_APP_ID = import.meta.env.VITE_ALGOLIA_APP_ID || "YOUR_ALGOLIA_APP_ID";
const ALGOLIA_SEARCH_KEY = import.meta.env.VITE_ALGOLIA_SEARCH_KEY || "YOUR_ALGOLIA_SEARCH_KEY";
const BASE_INDEX_NAME = import.meta.env.VITE_ALGOLIA_INDEX_NAME || "bookchat-eng-algolia-index";

// Initialize Algolia client
const algoliaClient = algoliasearch(ALGOLIA_APP_ID, ALGOLIA_SEARCH_KEY);

/**
 * Get the appropriate index name based on sort order
 */
function getIndexName(orderBy: SearchCondition["orderBy"]): string {
  switch (orderBy) {
    case "recent":
      return `${BASE_INDEX_NAME}_createdAt`;
    case "rank":
      return `${BASE_INDEX_NAME}_rating`;
    case "memberCount":
      return `${BASE_INDEX_NAME}_membersCount`;
    case "lastMessagedAt":
      return `${BASE_INDEX_NAME}_lastMessagedAt`;
    default:
      return `${BASE_INDEX_NAME}_createdAt`;
  }
}

/**
 * Search books using Algolia
 */
export async function searchBooks(searchCondition: SearchCondition): Promise<AlgoliaSearchResult> {
  // Algolia uses 0-based page indexing
  const algoliaPage = Math.max(0, searchCondition.pageIndex - 1);
  const hitsPerPage = searchCondition.pageSize || 15;
  const indexName = getIndexName(searchCondition.orderBy);

  // Build search parameters
  const restrictSearchableAttributes: string[] = [];

  if (searchCondition.searchFilter === "title") {
    restrictSearchableAttributes.push("title");
  } else if (searchCondition.searchFilter === "author") {
    restrictSearchableAttributes.push("author");
  } else if (searchCondition.searchFilter === "writer") {
    restrictSearchableAttributes.push("createdByName");
  }

  try {
    const response = await algoliaClient.search<Book>({
      requests: [
        {
          indexName,
          query: searchCondition.searchInput?.trim() || "",
          page: algoliaPage,
          hitsPerPage,
          ...(restrictSearchableAttributes.length > 0 && {
            restrictSearchableAttributes,
          }),
        },
      ],
    });

    const result = response.results[0];
    if (!("hits" in result)) {
      throw new Error("Unexpected search response");
    }

    return {
      hits: result.hits,
      page: result.page ?? 0,
      nbPages: result.nbPages ?? 1,
      nbHits: result.nbHits ?? 0,
      hitsPerPage: result.hitsPerPage ?? hitsPerPage,
    };
  } catch (error) {
    console.error("Algolia search error:", error);
    // Return empty result on error
    return {
      hits: [],
      page: 0,
      nbPages: 1,
      nbHits: 0,
      hitsPerPage,
    };
  }
}

/**
 * Search books for autocomplete (limited results, title/author only)
 */
export async function searchAutocomplete(query: string): Promise<Book[]> {
  if (!query.trim()) {
    return [];
  }

  try {
    const response = await algoliaClient.search<Book>({
      requests: [
        {
          indexName: BASE_INDEX_NAME,
          query: query.trim(),
          page: 0,
          hitsPerPage: 8,
          restrictSearchableAttributes: ["title", "author"],
        },
      ],
    });

    const result = response.results[0];
    if (!("hits" in result)) {
      return [];
    }

    return result.hits;
  } catch (error) {
    console.error("Algolia autocomplete error:", error);
    return [];
  }
}
