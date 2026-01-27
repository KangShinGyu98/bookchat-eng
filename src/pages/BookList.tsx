import { useState, useEffect, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { searchBooks } from "../services/algolia";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import Header from "../components/Header";
import Pagination from "../components/Pagination";
import Autocomplete from "../components/Autocomplete";
import ChatWidget from "../components/ChatWidget";
import NewBookModal from "../components/NewBookModal";
import LoginModal from "../components/LoginModal";
import type { Book, SearchCondition } from "../types";
import "./BookList.css";

// Check if running locally (for emulator fallback)
const USE_LOCAL = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

/**
 * Formats a Firestore Timestamp, unix timestamp, or Date-like value
 * into YYYY-MM-DD string.
 *
 * @param value
 *  - Firestore Timestamp (has toDate())
 *  - Unix timestamp (seconds or milliseconds)
 *  - Date | string | number
 *  - null / undefined
 *
 * @returns
 *  - 'YYYY-MM-DD' if parsable
 *  - '-' if invalid or empty
 */
function formatDate(value: unknown): string {
  if (!value) return "-";

  // Firestore Timestamp
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const d = (value as { toDate: () => Date }).toDate();
    return d.toISOString().split("T")[0];
  }

  // Unix timestamp (seconds)
  if (typeof value === "number") {
    const d = new Date(value > 1e12 ? value : value * 1000);
    if (!isNaN(d.getTime())) {
      return d.toISOString().split("T")[0];
    }
  }

  // Try as Date
  const d = new Date(value as string | number);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split("T")[0];
  }

  return "-";
}

// Fallback to Firestore for emulator (no Algolia)
async function getEmulatorBooks(): Promise<Book[]> {
  try {
    const colRef = collection(db, "books");
    const snap = await getDocs(colRef);
    return snap.docs.map((doc) => ({
      objectID: doc.id,
      ...doc.data(),
    })) as Book[];
  } catch (error) {
    console.error("Error fetching from emulator:", error);
    return [];
  }
}

export default function BookList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  // Parse search params
  const getSearchCondition = useCallback(
    (): SearchCondition => ({
      pageIndex: Number(searchParams.get("pageIndex")) || 1,
      pageSize: Number(searchParams.get("pageSize")) || 15,
      orderBy: (searchParams.get("orderBy") as SearchCondition["orderBy"]) || "recent",
      searchFilter: (searchParams.get("searchFilter") as SearchCondition["searchFilter"]) || "all",
      searchInput: searchParams.get("searchInput") || "",
    }),
    [searchParams],
  );

  const [books, setBooks] = useState<Book[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewBookModal, setShowNewBookModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Form state (mirrors URL params)
  const [searchInput, setSearchInput] = useState(getSearchCondition().searchInput);
  const [searchFilter, setSearchFilter] = useState(getSearchCondition().searchFilter);
  const [orderBy, setOrderBy] = useState(getSearchCondition().orderBy);
  const [pageSize, setPageSize] = useState(getSearchCondition().pageSize);

  // Fetch books
  const fetchBooks = useCallback(async () => {
    setIsLoading(true);
    const condition = getSearchCondition();

    try {
      if (USE_LOCAL) {
        // Emulator fallback - no Algolia
        const emulatorBooks = await getEmulatorBooks();
        setBooks(emulatorBooks);
        setTotalPages(1);
      } else {
        // Production - use Algolia
        const result = await searchBooks(condition);
        setBooks(result.hits);
        setTotalPages(result.nbPages);
      }
    } catch (error) {
      console.error("Error fetching books:", error);
      showToast("Failed to load books", "error");
    } finally {
      setIsLoading(false);
    }
  }, [getSearchCondition, showToast]);

  // Load books on mount and when search params change
  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  // Sync form state with URL params
  useEffect(() => {
    const condition = getSearchCondition();
    setSearchInput(condition.searchInput);
    setSearchFilter(condition.searchFilter);
    setOrderBy(condition.orderBy);
    setPageSize(condition.pageSize);
  }, [getSearchCondition]);

  // Handle search form submit
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    updateSearchParams({ searchInput, searchFilter, pageIndex: 1 });
  };

  // Handle order change
  const handleOrderChange = (newOrderBy: SearchCondition["orderBy"]) => {
    setOrderBy(newOrderBy);
    updateSearchParams({ orderBy: newOrderBy, pageIndex: 1 });
  };

  // Handle page size change
  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    updateSearchParams({ pageSize: newSize, pageIndex: 1 });
  };

  // Handle page change
  const handlePageChange = (page: number) => {
    updateSearchParams({ pageIndex: page });
  };

  // Handle autocomplete select
  const handleAutocompleteSelect = (book: Book) => {
    setSearchInput(book.title || "");
    updateSearchParams({ searchInput: book.title || "", pageIndex: 1 });
  };

  // Update URL search params
  const updateSearchParams = (updates: Partial<SearchCondition & { pageIndex: number }>) => {
    const current = getSearchCondition();
    const newParams = new URLSearchParams();

    const merged = { ...current, ...updates };

    if (merged.searchInput) newParams.set("searchInput", merged.searchInput);
    if (merged.searchFilter !== "all") newParams.set("searchFilter", merged.searchFilter);
    if (merged.orderBy !== "recent") newParams.set("orderBy", merged.orderBy);
    if (merged.pageSize !== 15) newParams.set("pageSize", String(merged.pageSize));
    if (merged.pageIndex !== 1) newParams.set("pageIndex", String(merged.pageIndex));

    setSearchParams(newParams);
  };

  // Handle new post click
  const handleNewPostClick = () => {
    if (isAuthenticated) {
      setShowNewBookModal(true);
    } else {
      showToast("Login required", "warning");
      setShowLoginModal(true);
    }
  };

  return (
    <div className="book-list-page">
      <Header />

      <main className="main-container">
        {/* Search and Filter Bar */}
        <div className="search-bar-container">
          <form className="search-form" onSubmit={handleSearch}>
            <div className="search-group">
              <select
                className="search-filter-select"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value as SearchCondition["searchFilter"])}
              >
                <option value="all">All</option>
                <option value="title">Title</option>
                <option value="author">Author</option>
                <option value="writer">Creator</option>
              </select>

              <Autocomplete value={searchInput} onChange={setSearchInput} onSelect={handleAutocompleteSelect} placeholder="Search books..." />

              <button type="submit" className="btn btn-primary">
                Search
              </button>
            </div>
          </form>

          <div className="filter-group">
            <select className="order-select" value={orderBy} onChange={(e) => handleOrderChange(e.target.value as SearchCondition["orderBy"])}>
              <option value="recent">Recent</option>
              <option value="rank">Rating</option>
              <option value="memberCount">Members</option>
              <option value="lastMessagedAt">Activity</option>
            </select>

            <select className="page-size-select" value={pageSize} onChange={(e) => handlePageSizeChange(Number(e.target.value))}>
              <option value={15}>15</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
            </select>

            <button className="btn btn-primary" onClick={handleNewPostClick}>
              + New Book
            </button>
          </div>
        </div>

        {/* Books Table */}
        <div className="books-table-container">
          {isLoading ? (
            <div className="loading-spinner">
              <div className="spinner"></div>
            </div>
          ) : books.length === 0 ? (
            <div className="empty-state">No books found</div>
          ) : (
            <table className="books-table">
              <thead>
                <tr>
                  <th className="col-rating">Rating</th>
                  <th className="col-title">Title</th>
                  <th className="col-author">Author</th>
                  <th className="col-creator">Creator</th>
                  <th className="col-date">Date</th>
                  <th className="col-subscribers">Subs</th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr key={book.objectID}>
                    <td className="col-rating">{typeof book.ratingAvg === "number" ? book.ratingAvg.toFixed(1) : "-"}</td>
                    <td className="col-title">
                      <Link to={`/chat?book=${encodeURIComponent(book.objectID || "")}`}>{book.title || "-"}</Link>
                    </td>
                    <td className="col-author">{book.author || "-"}</td>
                    <td className="col-creator">{book.createdByName || "-"}</td>
                    <td className="col-date">{formatDate(book.createdAt)}</td>
                    <td className="col-subscribers">{book.subscribedMembers ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!isLoading && totalPages > 1 && (
          <Pagination currentPage={getSearchCondition().pageIndex} totalPages={totalPages} onPageChange={handlePageChange} />
        )}
      </main>

      {/* Chat Widget */}
      <ChatWidget />

      {/* Modals */}
      <NewBookModal
        isOpen={showNewBookModal}
        onClose={() => setShowNewBookModal(false)}
        onSuccess={(createdBook) => {
          // Prepend the new book to the list for immediate UI update (bypasses Algolia indexing delay)
          setBooks((prev) => {
            // Remove duplicate if exists (by objectID)
            const filtered = prev.filter((b) => b.objectID !== createdBook.objectID);
            return [createdBook, ...filtered];
          });
        }}
      />

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => {
          setShowLoginModal(false);
          window.location.reload();
        }}
      />

      {/* Footer */}
      <footer className="footer">
        <p>BookChat - Share and discuss your favorite books</p>
      </footer>
    </div>
  );
}
