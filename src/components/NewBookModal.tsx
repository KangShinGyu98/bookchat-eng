import { useState } from "react";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db, createBook, createOrUpdateRating, getBookById } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import BookSearchModal from "./BookSearchModal";
import type { GoogleBookItem, Book } from "../types";
import "./Modal.css";

interface NewBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (createdBook: Book) => void | Promise<void>;
}

export default function NewBookModal({ isOpen, onClose, onSuccess }: NewBookModalProps) {
  const { firebaseUser, userProfile, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isbn, setIsbn] = useState("");
  const [question, setQuestion] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showBookSearch, setShowBookSearch] = useState(false);

  if (!isOpen) return null;

  const resetForm = () => {
    setTitle("");
    setAuthor("");
    setImageUrl("");
    setIsbn("");
    setQuestion("");
    setRating(null);
  };

  const handleBookSelect = (book: GoogleBookItem) => {
    setTitle(book.title);
    setAuthor(book.author);
    setImageUrl(book.image);
    setIsbn(book.isbn || "");
    setShowBookSearch(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated || !firebaseUser) {
      showToast("Login required", "warning");
      return;
    }

    // Get nickname from profile
    let nickname = userProfile?.nickname;
    if (!nickname) {
      try {
        const profileRef = doc(db, "users", firebaseUser.uid);
        const profileSnap = await getDoc(profileRef);
        nickname = profileSnap.exists() ? profileSnap.data()?.nickname : null;
      } catch (error) {
        console.error("Error getting profile:", error);
      }
    }

    if (!nickname) {
      showToast("Please set your nickname first", "warning");
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedAuthor = author.trim();
    const trimmedQuestion = question.trim();
    const cleanIsbn = isbn.trim().replace(/[-\s]/g, "");

    // Validation
    if (!trimmedTitle || !trimmedAuthor) {
      showToast("Please enter title and author", "warning");
      return;
    }

    if (trimmedTitle.length > 300) {
      showToast("Title must be 300 characters or less", "warning");
      return;
    }

    if (trimmedAuthor.length > 150) {
      showToast("Author must be 150 characters or less", "warning");
      return;
    }

    if (trimmedQuestion.length > 500) {
      showToast("Question must be 500 characters or less", "warning");
      return;
    }

    // Check ISBN if provided (for duplicate detection)
    if (cleanIsbn) {
      try {
        const q = query(collection(db, "books"), where("ISBN", "==", cleanIsbn));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          showToast("This book is already registered", "warning");
          return;
        }
      } catch (error) {
        console.error("Error checking ISBN:", error);
      }
    }

    await submitBook(nickname, cleanIsbn);
  };

  const submitBook = async (nickname: string, cleanIsbn: string) => {
    setIsLoading(true);
    try {
      const payload = {
        title: title.trim(),
        author: author.trim(),
        imageUrl: imageUrl.trim(),
        question: question.trim(),
        createdByName: nickname,
        ISBN: cleanIsbn,
      };

      const res = await createBook(payload);
      if (res.data?.ok) {
        const bookId = res.data.id;

        // Save rating separately if user selected one
        if (rating !== null && bookId) {
          try {
            await createOrUpdateRating({ bookId, rating });
          } catch (ratingError) {
            console.error("Failed to save rating:", ratingError);
            // Book was created, just rating failed - still show success
          }
        }

        showToast("Book registered successfully");
        resetForm();

        // Fetch the created book from Firestore and pass to parent for immediate UI update
        if (bookId) {
          const createdBook = await getBookById(bookId);
          if (createdBook) {
            await onSuccess(createdBook);
          }
        }

        onClose();
      }
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      const errorMessage = (error as { message?: string }).message;
      switch (errorCode) {
        case "functions/unauthenticated":
          showToast("Login required", "warning");
          break;
        case "functions/permission-denied":
          showToast("Login required to register books", "warning");
          break;
        case "functions/invalid-argument":
          showToast(errorMessage || "Invalid input", "warning");
          break;
        case "functions/failed-precondition":
          showToast(errorMessage || "Please set your nickname", "warning");
          break;
        case "functions/already-exists":
          showToast(errorMessage || "Book already registered", "warning");
          break;
        default:
          showToast("Server error", "error");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <>
      <div className="modal-backdrop" onClick={handleBackdropClick}>
        <div className="modal-container">
          {isLoading && (
            <div className="modal-loading-overlay">
              <div className="spinner"></div>
            </div>
          )}
          <div className="modal-header">
            <h2 className="modal-title">Register New Book</h2>
            <button className="modal-close" onClick={onClose} aria-label="Close">
              &times;
            </button>
          </div>
          <div className="modal-body">
            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <button type="button" className="btn btn-secondary btn-full" onClick={() => setShowBookSearch(true)}>
                  Search Books
                </button>
              </div>

              {imageUrl && (
                <div className="form-row">
                  <img src={imageUrl} alt="Book cover" className="book-preview-image" />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="title" className="form-label">
                  Title *
                </label>
                <input
                  type="text"
                  id="title"
                  className="form-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  maxLength={100}
                />
              </div>

              <div className="form-group">
                <label htmlFor="author" className="form-label">
                  Author *
                </label>
                <input
                  type="text"
                  id="author"
                  className="form-input"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  required
                  maxLength={100}
                />
              </div>

              <div className="form-group">
                <label htmlFor="question" className="form-label">
                  Discussion Question (Optional)
                </label>
                <textarea
                  id="question"
                  className="form-input form-textarea"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                  maxLength={300}
                  placeholder="Add a discussion question for this book"
                />
              </div>

              <div className="form-group">
                <label htmlFor="rating" className="form-label">
                  How much do you recommend it? (Optional): {rating === null ? "-" : rating}
                </label>
                <input
                  type="range"
                  id="rating"
                  className="form-range"
                  min="0"
                  max="5"
                  step="1"
                  value={rating ?? 0}
                  onChange={(e) => setRating(parseFloat(e.target.value))}
                />
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    resetForm();
                    onClose();
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isLoading}>
                  Register
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Book Search Modal */}
      <BookSearchModal isOpen={showBookSearch} onClose={() => setShowBookSearch(false)} onSelect={handleBookSelect} initialQuery={title} />
    </>
  );
}
