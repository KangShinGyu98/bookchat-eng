import { useState, useCallback } from 'react';
import { searchGoogleBooks } from '../firebase';
import { useToast } from '../contexts/ToastContext';
import type { GoogleBookItem, SearchMode } from '../types';
import './Modal.css';

interface BookSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (book: GoogleBookItem) => void;
  initialQuery?: string;
}

// Display page size (show 10 at a time from cached results)
const DISPLAY_PAGE_SIZE = 10;
// API page size (fetch 40 at a time from Google Books)
const API_PAGE_SIZE = 40;

// Strip HTML tags from text
function stripTags(str: string): string {
  return str.replace(/<[^>]+>/g, '');
}

// Search cache state interface
interface SearchCache {
  query: string;
  mode: SearchMode;
  items: GoogleBookItem[];
  totalItems: number;
  nextStartIndex: number;
  hasMoreOnServer: boolean;
}

export default function BookSearchModal({
  isOpen,
  onClose,
  onSelect,
  initialQuery = '',
}: BookSearchModalProps) {
  const { showToast } = useToast();
  const [query, setQuery] = useState(initialQuery);
  const [searchMode, setSearchMode] = useState<SearchMode>('title');

  // Cache state
  const [cache, setCache] = useState<SearchCache | null>(null);

  // Display state
  const [visibleCount, setVisibleCount] = useState(DISPLAY_PAGE_SIZE);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Calculate derived state (must be before useCallback to use in dependencies)
  const results = cache?.items || [];
  const hasMoreInCache = visibleCount < results.length;
  const hasMoreOnServer = cache?.hasMoreOnServer ?? false;

  const handleSearchError = useCallback((error: unknown) => {
    const errorCode = (error as { code?: string }).code;
    switch (errorCode) {
      case 'functions/unauthenticated':
      case 'functions/permission-denied':
        showToast('Login required', 'warning');
        break;
      case 'functions/invalid-argument':
        showToast('Invalid search term', 'warning');
        break;
      default:
        showToast('Search failed', 'error');
    }
  }, [showToast]);

  const handleLoadMore = useCallback(async () => {
    if (!cache) return;

    // First, try to show more from cache
    if (hasMoreInCache) {
      setVisibleCount((prev) => Math.min(prev + DISPLAY_PAGE_SIZE, results.length));
      return;
    }

    // If cache is exhausted but server has more, fetch next batch
    if (hasMoreOnServer) {
      setIsLoadingMore(true);
      try {
        const res = await searchGoogleBooks({
          query: cache.query,
          mode: cache.mode,
          startIndex: cache.nextStartIndex,
        });

        const newItems = (res.data.items || []).map((item) => ({
          ...item,
          title: stripTags(item.title || ''),
          author: stripTags((item.author || '').replace(/\^/g, ', ')),
        }));

        // Append to cache
        setCache((prev) => {
          if (!prev) return null;
          const updatedItems = [...prev.items, ...newItems];
          return {
            ...prev,
            items: updatedItems,
            nextStartIndex: prev.nextStartIndex + API_PAGE_SIZE,
            hasMoreOnServer: updatedItems.length < res.data.totalItems,
          };
        });

        // Show next batch
        setVisibleCount((prev) => prev + DISPLAY_PAGE_SIZE);
      } catch (error: unknown) {
        console.error('Load more error:', error);
        showToast('Failed to load more results', 'error');
      } finally {
        setIsLoadingMore(false);
      }
    }
  }, [cache, hasMoreInCache, hasMoreOnServer, results.length, showToast]);

  // Early return AFTER all hooks
  if (!isOpen) return null;

  // Derived state for rendering
  const displayedResults = results.slice(0, visibleCount);
  const hasMore = hasMoreInCache || hasMoreOnServer;

  const handleSearch = async () => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      showToast('Please enter a search term', 'warning');
      return;
    }

    if (trimmedQuery.length > 50) {
      showToast('Search term must be 50 characters or less', 'warning');
      return;
    }

    // Reset display state for new search
    setVisibleCount(DISPLAY_PAGE_SIZE);
    setIsLoading(true);

    try {
      const res = await searchGoogleBooks({
        query: trimmedQuery,
        mode: searchMode,
        startIndex: 0
      });

      const items = (res.data.items || []).map((item) => ({
        ...item,
        title: stripTags(item.title || ''),
        author: stripTags((item.author || '').replace(/\^/g, ', ')),
      }));

      // Update cache
      setCache({
        query: trimmedQuery,
        mode: searchMode,
        items,
        totalItems: res.data.totalItems,
        nextStartIndex: API_PAGE_SIZE,
        hasMoreOnServer: res.data.totalItems > API_PAGE_SIZE,
      });

      if (items.length === 0) {
        showToast('No results found', 'info');
      }
    } catch (error: unknown) {
      console.error('Book search error:', error);
      handleSearchError(error);
      setCache(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearch();
    }
  };

  const handleSelect = (item: GoogleBookItem) => {
    onSelect(item);
    showToast('Book selected');
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSearchMode(e.target.value as SearchMode);
  };

  return (
    <div className="modal-backdrop" onClick={handleBackdropClick}>
      <div className="modal-container modal-large">
        {isLoading && (
          <div className="modal-loading-overlay">
            <div className="spinner"></div>
          </div>
        )}
        <div className="modal-header">
          <h2 className="modal-title">Search Books</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>
        <div className="modal-body">
          <div className="search-bar">
            <select
              className="search-mode-select"
              value={searchMode}
              onChange={handleModeChange}
              aria-label="Search type"
            >
              <option value="title">Title</option>
              <option value="author">Author</option>
            </select>
            <input
              type="text"
              className="form-input"
              placeholder={searchMode === 'title' ? 'Enter book title' : 'Enter author name'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={50}
            />
            <button
              className="btn btn-primary"
              onClick={handleSearch}
              disabled={isLoading}
            >
              Search
            </button>
          </div>

          <div className="book-search-results">
            {displayedResults.length === 0 ? (
              <div className="book-search-empty">
                {isLoading ? 'Searching...' : 'Search for books to see results'}
              </div>
            ) : (
              <>
                <div className="book-search-grid">
                  {displayedResults.map((item, index) => (
                    <button
                      key={`${item.isbn}-${index}`}
                      className="book-search-card"
                      onClick={() => handleSelect(item)}
                    >
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="book-search-image"
                        />
                      )}
                      <div className="book-search-info">
                        <div className="book-search-title">{item.title || '-'}</div>
                        <div className="book-search-author">{item.author || '-'}</div>
                        <div className="book-search-publisher">{item.publisher || ''}</div>
                      </div>
                    </button>
                  ))}
                </div>

                {hasMore && (
                  <div className="book-search-load-more">
                    <button
                      className="btn btn-secondary"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                    >
                      {isLoadingMore ? 'Loading...' : 'Load More'}
                    </button>
                    <span className="book-search-count">
                      Showing {displayedResults.length} of {cache?.totalItems || results.length}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
