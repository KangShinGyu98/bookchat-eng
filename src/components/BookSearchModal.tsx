import { useState } from 'react';
import { searchGoogleBooks } from '../firebase';
import { useToast } from '../contexts/ToastContext';
import type { GoogleBookItem } from '../types';
import './Modal.css';

interface BookSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (book: GoogleBookItem) => void;
  initialQuery?: string;
}

// Strip HTML tags from text
function stripTags(str: string): string {
  return str.replace(/<[^>]+>/g, '');
}

export default function BookSearchModal({
  isOpen,
  onClose,
  onSelect,
  initialQuery = '',
}: BookSearchModalProps) {
  const { showToast } = useToast();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<GoogleBookItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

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

    setIsLoading(true);
    try {
      const res = await searchGoogleBooks({ query: trimmedQuery });
      const items = (res.data.items || []).map((item) => ({
        ...item,
        title: stripTags(item.title || ''),
        author: stripTags((item.author || '').replace(/\^/g, ', ')),
      }));
      setResults(items);

      if (items.length === 0) {
        showToast('No results found', 'info');
      }
    } catch (error: unknown) {
      console.error('Book search error:', error);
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
            <input
              type="text"
              className="form-input"
              placeholder="Enter book title or author"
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
            {results.length === 0 ? (
              <div className="book-search-empty">
                {isLoading ? 'Searching...' : 'Search for books to see results'}
              </div>
            ) : (
              <div className="book-search-grid">
                {results.map((item, index) => (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
