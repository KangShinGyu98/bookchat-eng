import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { doc, getDoc, collection, query, orderBy, onSnapshot, getDocs, where, limit, writeBatch, updateDoc, deleteDoc } from "firebase/firestore";
import { ref, set, onDisconnect, onValue, off, serverTimestamp as rtdbServerTimestamp } from "firebase/database";
import { db, rtdb, sendMessage, createQuestion, createOrUpdateRating, subscribeToggleCall } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { formatMessageTime, getMinuteKey } from "../utils";
import Header from "../components/Header";
import LoginModal from "../components/LoginModal";
import type { Book, Message, Question } from "../types";
import "./BookChat.css";

export default function BookChat() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { firebaseUser, userProfile, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const bookId = searchParams.get("book");

  const [book, setBook] = useState<Book | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [subscribeState, setSubscribeState] = useState<"subscribe" | "unsubscribe">("unsubscribe");
  const [autoSubscribe, setAutoSubscribe] = useState(false);
  const [rating, setRating] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);
  const [subscribedCount, setSubscribedCount] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [carouselDirection, setCarouselDirection] = useState<"left" | "right" | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [userQuestions, setUserQuestions] = useState<Question[]>([]);
  const [isLoadingQuestion, setIsLoadingQuestion] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRatingChangeDebounced = (value: number) => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    setRating(value);
    debounceRef.current = setTimeout(() => {
      handleRatingChange(value);
    }, 180);
  };

  // Redirect if no book ID
  useEffect(() => {
    if (!bookId || bookId.includes("/")) {
      showToast("Invalid access", "warning");
      navigate("/");
    }
  }, [bookId, navigate, showToast]);

  // Load book data
  useEffect(() => {
    if (!bookId) return;

    const loadBook = async () => {
      try {
        const snap = await getDoc(doc(db, "books", bookId));
        if (!snap.exists()) {
          showToast("Book not found", "warning");
          navigate("/");
          return;
        }
        setBook({ objectID: snap.id, ...snap.data() } as Book);
      } catch (error) {
        console.error("Error loading book:", error);
        showToast("Failed to load book", "error");
      }
    };

    loadBook();
  }, [bookId, navigate, showToast]);

  // Subscribe to messages
  useEffect(() => {
    if (!bookId) return;

    const q = query(collection(db, "books", bookId, "messages"), orderBy("createdAt"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: Message[] = [];
      snapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() } as Message);
      });
      setMessages(msgs);
    });

    return () => unsubscribe();
  }, [bookId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load questions
  useEffect(() => {
    if (!bookId) return;

    const loadQuestions = async () => {
      try {
        const snap = await getDocs(collection(db, "books", bookId, "questions"));
        const qs = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[];
        setQuestions(qs);
      } catch (error) {
        console.error("Error loading questions:", error);
      }
    };

    loadQuestions();
  }, [bookId]);

  // Join presence room
  useEffect(() => {
    if (!bookId || !firebaseUser) return;

    const presenceRef = ref(rtdb, `presence/${bookId}/users/${firebaseUser.uid}`);

    set(presenceRef, {
      state: "online",
      isAnonymous: firebaseUser.isAnonymous,
      joinedAt: rtdbServerTimestamp(),
    });

    onDisconnect(presenceRef).remove();

    return () => {
      // Clean up
    };
  }, [bookId, firebaseUser]);

  // Listen for presence changes
  useEffect(() => {
    if (!bookId) return;

    const membersRef = ref(rtdb, `presence/${bookId}/users`);
    const bookRef = doc(db, "books", bookId);

    const rtdbHandler = (snapshot: { val: () => Record<string, { isAnonymous: boolean }> | null }) => {
      const val = snapshot.val() || {};
      const count = Object.values(val).filter((m) => !m.isAnonymous).length;
      setOnlineCount(count);
    };

    onValue(membersRef, rtdbHandler);

    const fsUnsub = onSnapshot(bookRef, (snap) => {
      const data = snap.data();
      if (data) {
        setSubscribedCount(data.subscribedMembers ?? 0);
      }
    });

    return () => {
      off(membersRef, "value", rtdbHandler);
      fsUnsub();
    };
  }, [bookId]);

  // Initialize subscription state
  useEffect(() => {
    if (!bookId || !firebaseUser || firebaseUser.isAnonymous) return;

    const initSubscription = async () => {
      try {
        const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
        const userData = userDoc.exists() ? userDoc.data() : null;
        const subscribedBooks = userData?.subscribedBooks || [];
        const userAutoSubscribe = userData?.autoSubscribe ?? false;

        setAutoSubscribe(userAutoSubscribe);

        const memberDoc = await getDoc(doc(db, "books", bookId, "members", firebaseUser.uid));
        const isVisited = memberDoc.exists();
        const wasSubscribed = subscribedBooks.includes(bookId);

        if (isVisited) {
          setSubscribeState(wasSubscribed ? "subscribe" : "unsubscribe");
          // Sync with server
          await subscribeToggleCall({
            bookId,
            subscribe: wasSubscribed ? "subscribe" : "unsubscribe",
          });
        } else if (userAutoSubscribe) {
          // First visit with auto-subscribe
          setSubscribeState("subscribe");
          await subscribeToggleCall({ bookId, subscribe: "subscribe" });
        }
      } catch (error) {
        console.error("Error initializing subscription:", error);
      }
    };

    initSubscription();
  }, [bookId, firebaseUser]);

  // Initialize rating
  useEffect(() => {
    if (!bookId || !firebaseUser || firebaseUser.isAnonymous) return;

    const loadRating = async () => {
      try {
        const ratingsRef = collection(db, "books", bookId, "ratings");
        const q = query(ratingsRef, where("createdByUid", "==", firebaseUser.uid), limit(1));
        const snap = await getDocs(q);

        if (!snap.empty) {
          const ratingData = snap.docs[0].data();
          setRating(ratingData.rating || 0);
        }
      } catch (error) {
        console.error("Error loading rating:", error);
      }
    };

    loadRating();
  }, [bookId, firebaseUser]);

  // Mark notifications as read
  useEffect(() => {
    if (!bookId || !firebaseUser || firebaseUser.isAnonymous) return;

    const markNotificationsRead = async () => {
      try {
        const notiRef = collection(db, "users", firebaseUser.uid, "notifications");
        const q = query(notiRef, where("bookId", "==", bookId), where("read", "==", false));
        const snap = await getDocs(q);

        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.forEach((doc) => {
            batch.update(doc.ref, { read: true });
          });
          await batch.commit();
        }
      } catch (error) {
        console.error("Error marking notifications read:", error);
      }
    };

    markNotificationsRead();
  }, [bookId, firebaseUser]);

  // Handle message submit
  const handleMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      showToast("Login required", "warning");
      setShowLoginModal(true);
      return;
    }

    const text = messageInput.trim();
    if (!text) return;

    if (text.length > 1000) {
      showToast("Message must be 1000 characters or less", "warning");
      return;
    }

    if (!userProfile?.nickname) {
      showToast("Please set your nickname first", "warning");
      return;
    }

    try {
      setMessageInput("");
      await sendMessage({ bookId: bookId!, text });
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      switch (errorCode) {
        case "functions/unauthenticated":
        case "functions/permission-denied":
          showToast("Login required", "warning");
          break;
        case "functions/invalid-argument":
          showToast("Invalid message", "warning");
          break;
        case "functions/resource-exhausted":
          showToast("Sending too fast. Please wait.", "warning");
          break;
        default:
          showToast("Failed to send message", "error");
      }
      setMessageInput(text);
    }

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  // Handle subscribe toggle
  const handleSubscribeToggle = useCallback(async () => {
    if (!isAuthenticated || !bookId) {
      showToast("Login required", "warning");
      setShowLoginModal(true);
      return;
    }

    const newState = subscribeState === "subscribe" ? "unsubscribe" : "subscribe";
    const prevState = subscribeState;
    setSubscribeState(newState);

    try {
      const res = await subscribeToggleCall({ bookId, subscribe: newState });
      if (res.data.ok) {
        showToast(newState === "subscribe" ? "Subscribed" : "Unsubscribed");
        setSubscribeState(res.data.subscribeState as "subscribe" | "unsubscribe");
      }
    } catch (error) {
      console.error("Subscribe error:", error);
      setSubscribeState(prevState);
      showToast("Failed to update subscription", "error");
    }
  }, [bookId, isAuthenticated, subscribeState, showToast]);

  // Handle rating change
  const handleRatingChange = async (newRating: number) => {
    if (!isAuthenticated || !bookId) {
      showToast("Login required", "warning");
      setShowLoginModal(true);
      return;
    }

    if (!userProfile?.nickname) {
      showToast("Please set your nickname first", "warning");
      return;
    }

    setRating(newRating);

    try {
      const res = await createOrUpdateRating({ bookId, rating: newRating });
      if (res.data.ok) {
        showToast(`Rating ${newRating} saved`);
      }
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      switch (errorCode) {
        case "functions/unauthenticated":
        case "functions/permission-denied":
          showToast("Login required", "warning");
          break;
        case "functions/failed-precondition":
          showToast("Please set your nickname first", "warning");
          break;
        default:
          showToast("Failed to save rating", "error");
      }
    }
  };

  // Handle auto-subscribe toggle
  const handleAutoSubscribeToggle = async () => {
    if (!isAuthenticated || !firebaseUser) {
      showToast("Login required", "warning");
      return;
    }

    const newValue = !autoSubscribe;
    setAutoSubscribe(newValue);

    try {
      await updateDoc(doc(db, "users", firebaseUser.uid), {
        autoSubscribe: newValue,
      });
      showToast(`Auto-subscribe ${newValue ? "enabled" : "disabled"}`);
    } catch (error) {
      console.error("Error updating auto-subscribe:", error);
      setAutoSubscribe(!newValue);
      showToast("Failed to update setting", "error");
    }
  };

  // Handle question modal open
  const handleOpenQuestionModal = async () => {
    if (!isAuthenticated) {
      showToast("Login required", "warning");
      setShowLoginModal(true);
      return;
    }

    if (!bookId || !firebaseUser) return;

    setIsLoadingQuestion(true);
    setShowQuestionModal(true);

    try {
      const questionsRef = collection(db, "books", bookId, "questions");
      const q = query(questionsRef, where("createdByUid", "==", firebaseUser.uid), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      const myQuestions = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[];
      setUserQuestions(myQuestions);
    } catch (error) {
      console.error("Error loading user questions:", error);
    } finally {
      setIsLoadingQuestion(false);
    }
  };

  // Handle question submit
  const handleQuestionSubmit = async () => {
    if (!isAuthenticated || !bookId) return;

    const text = newQuestionText.trim();
    if (!text) {
      showToast("Please enter a question", "warning");
      return;
    }

    if (text.length > 300) {
      showToast("Question must be 300 characters or less", "warning");
      return;
    }

    if (userQuestions.length >= 3) {
      showToast("You can only have 3 questions per book", "warning");
      return;
    }

    setIsLoadingQuestion(true);
    try {
      await createQuestion({ bookId, text });
      showToast("Question added");
      setNewQuestionText("");

      // Refresh questions
      const snap = await getDocs(collection(db, "books", bookId, "questions"));
      const qs = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[];
      setQuestions(qs);

      // Refresh user questions
      if (firebaseUser) {
        const questionsRef = collection(db, "books", bookId, "questions");
        const q = query(questionsRef, where("createdByUid", "==", firebaseUser.uid));
        const mySnap = await getDocs(q);
        setUserQuestions(mySnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[]);
      }

      setShowQuestionModal(false);
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      const errorMessage = (error as { message?: string }).message;
      switch (errorCode) {
        case "functions/unauthenticated":
          showToast("Login required", "warning");
          break;
        case "functions/permission-denied":
          showToast("Anonymous users cannot add questions", "warning");
          break;
        case "functions/invalid-argument":
          showToast(errorMessage || "Invalid input", "warning");
          break;
        case "functions/failed-precondition":
          showToast(errorMessage || "Max 3 questions allowed", "warning");
          break;
        case "functions/already-exists":
          showToast("Duplicate question", "warning");
          break;
        default:
          showToast("Failed to add question", "error");
      }
    } finally {
      setIsLoadingQuestion(false);
    }
  };

  // Handle question delete
  const handleDeleteQuestion = async (questionId: string) => {
    if (!bookId) return;

    // Optimistically remove from UI
    setUserQuestions((prev) => prev.filter((q) => q.id !== questionId));

    try {
      await deleteDoc(doc(db, "books", bookId, "questions", questionId));
      showToast("Question deleted");

      // Refresh carousel questions
      const snap = await getDocs(collection(db, "books", bookId, "questions"));
      const qs = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[];
      setQuestions(qs);

      // Reset carousel index if needed
      if (currentQuestionIndex >= qs.length && qs.length > 0) {
        setCurrentQuestionIndex(qs.length - 1);
      }
    } catch (error) {
      console.error("Error deleting question:", error);
      showToast("Failed to delete question", "error");

      // Restore user questions on error
      if (firebaseUser) {
        const questionsRef = collection(db, "books", bookId, "questions");
        const q = query(questionsRef, where("createdByUid", "==", firebaseUser.uid));
        const mySnap = await getDocs(q);
        setUserQuestions(mySnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Question[]);
      }
    }
  };

  // Handle textarea auto-resize
  const handleTextareaInput = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  };

  // Handle Enter key for submit (Shift+Enter for newline)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleMessageSubmit(e);
    }
  };

  const formatDate = (createdAt: unknown): string => {
    if (!createdAt) return "-";
    const ts = createdAt as { toDate?: () => Date; seconds?: number };
    const d = ts.toDate ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
    return d ? d.toLocaleDateString() : "-";
  };

  if (!book) {
    return (
      <div className="book-chat-page">
        <Header />
        <div className="loading-spinner">
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="book-chat-page">
      <Header />

      <main className="main-container">
        {/* Header Row: Book Info on left, Actions on right bottom */}
        <div className="book-header">
          <div className="book-info">
            <h1 className="book-title">{book.title}</h1>
            <div className="book-meta">
              {book.author || "-"} · Recommend {book.ratingAvg ?? "-"} · {formatDate(book.createdAt)}
              <span className="book-stats">
                {" "}
                · Online {onlineCount}/{subscribedCount}
              </span>
            </div>
          </div>

          {/* Actions Bar - aligned to bottom right */}
          <div className="actions-bar">
            <label className="auto-subscribe-toggle">
              <span>Auto-subscribe</span>
              <input
                type="checkbox"
                className="toggle-switch"
                checked={autoSubscribe}
                onChange={handleAutoSubscribeToggle}
                disabled={!isAuthenticated}
              />
            </label>

            <button className={`action-btn subscribe-btn ${subscribeState === "subscribe" ? "subscribed" : ""}`} onClick={handleSubscribeToggle}>
              {subscribeState === "subscribe" ? (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                    <path d="M12.736 3.97a.733.733 0 0 1 1.047 0c.286.289.29.756.01 1.05L7.88 12.01a.733.733 0 0 1-1.065.02L3.217 8.384a.757.757 0 0 1 0-1.06.733.733 0 0 1 1.047 0l3.052 3.093 5.4-6.425z" />
                  </svg>
                  <span>Subscribed</span>
                </>
              ) : (
                <>
                  <span>+</span>
                  <span>Subscribe</span>
                </>
              )}
            </button>

            <button className="action-btn question-btn" onClick={handleOpenQuestionModal}>
              + Question
            </button>

            <div className="rating-dropdown">
              <button className="action-btn rating-btn">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                  <path
                    fillRule="evenodd"
                    d="M2.854 15.854A.5.5 0 0 1 2 15.5V14H.5a.5.5 0 0 1-.354-.854l1.5-1.5A.5.5 0 0 1 2 11.5h1.793l.53-.53c-.771-.802-1.328-1.58-1.704-2.32-.798-1.575-.775-2.996-.213-4.092C3.426 2.565 6.18 1.809 8 3.233c1.25-.98 2.944-.928 4.212-.152L13.292 2 12.147.854A.5.5 0 0 1 12.5 0h3a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.854.354L14 2.707l-1.006 1.006c.236.248.44.531.6.845.562 1.096.585 2.517-.213 4.092-.793 1.563-2.395 3.288-5.105 5.08L8 13.912l-.276-.182a22 22 0 0 1-2.685-2.062l-.539.54V14a.5.5 0 0 1-.146.354zm2.893-4.894A20.4 20.4 0 0 0 8 12.71c2.456-1.666 3.827-3.207 4.489-4.512.679-1.34.607-2.42.215-3.185-.817-1.595-3.087-2.054-4.346-.761L8 4.62l-.358-.368c-1.259-1.293-3.53-.834-4.346.761-.392.766-.464 1.845.215 3.185.323.636.815 1.33 1.519 2.065l1.866-1.867a.5.5 0 1 1 .708.708z"
                  />
                </svg>
                <span>Recommend</span>
              </button>
              <div className="rating-menu">
                <div className="rating-label">Do you recommend?</div>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="1"
                  value={rating}
                  onChange={(e) => handleRatingChangeDebounced(parseFloat(e.target.value))}
                />
                <div className="rating-scale">
                  <span>No</span>
                  <span className="rating-value">{rating}</span>
                  <span>Yes</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chat Card with Carousel inside */}
        <div className="chat-card">
          {/* Question Carousel inside chat card */}
          <div className="question-carousel">
            {questions.length === 0 ? (
              <div className="question-empty">No questions yet. Add the first one!</div>
            ) : (
              <>
                <button
                  className="carousel-btn carousel-prev"
                  onClick={() => {
                    setCarouselDirection("left");
                    setCurrentQuestionIndex((prev) => (prev > 0 ? prev - 1 : questions.length - 1));
                  }}
                >
                  &#8249;
                </button>
                <div className="question-slider">
                  <div
                    key={currentQuestionIndex}
                    className={`question-text ${
                      carouselDirection === "left" ? "slide-from-left" : carouselDirection === "right" ? "slide-from-right" : ""
                    }`}
                  >
                    "{questions[currentQuestionIndex]?.text}"
                  </div>
                </div>
                <button
                  className="carousel-btn carousel-next"
                  onClick={() => {
                    setCarouselDirection("right");
                    setCurrentQuestionIndex((prev) => (prev < questions.length - 1 ? prev + 1 : 0));
                  }}
                >
                  &#8250;
                </button>
              </>
            )}
          </div>

          <div className="chat-messages">
            {messages.map((msg, index) => {
              const isMe = firebaseUser && msg.senderUid === firebaseUser.uid;
              const timeStr = formatMessageTime(msg.createdAt);
              const senderName = msg.senderName || "Anonymous";

              // Check if this is the first message in a group (same sender, same minute)
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const showHeader =
                !prevMsg ||
                prevMsg.senderUid !== msg.senderUid ||
                getMinuteKey(prevMsg.createdAt) !== getMinuteKey(msg.createdAt);

              return (
                <div key={msg.id} className={`chat-message-wrapper ${isMe ? "chat-message-wrapper-me" : "chat-message-wrapper-other"}`}>
                  {showHeader && timeStr && (
                    <div className="chat-message-header">
                      {isMe ? `${timeStr} - ${senderName}` : `${senderName} - ${timeStr}`}
                    </div>
                  )}
                  <div className={`chat-message ${isMe ? "chat-message-me" : "chat-message-other"}`}>
                    <div className="chat-message-text">{msg.text}</div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form className="chat-form" onSubmit={handleMessageSubmit}>
            <textarea
              ref={textareaRef}
              className="chat-input"
              placeholder="Type a message..."
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              onInput={handleTextareaInput}
              onKeyDown={handleKeyDown}
              rows={1}
              maxLength={1000}
            />
            <button type="submit" className="chat-send-btn">
              Send
            </button>
          </form>
        </div>
      </main>

      {/* Modals */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => {
          setShowLoginModal(false);
          window.location.reload();
        }}
      />

      {/* Question Modal */}
      {showQuestionModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQuestionModal(false);
          }}
        >
          <div className="modal-container">
            {isLoadingQuestion && (
              <div className="modal-loading-overlay">
                <div className="spinner"></div>
              </div>
            )}
            <div className="modal-header">
              <h2 className="modal-title">Manage Questions</h2>
              <button className="modal-close" onClick={() => setShowQuestionModal(false)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="user-questions">
                {userQuestions.map((q) => (
                  <div key={q.id} className="user-question-item">
                    <span>{q.text}</span>
                    <button
                      type="button"
                      className="question-delete-btn"
                      onClick={() => q.id && handleDeleteQuestion(q.id)}
                      aria-label="Delete question"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>

              {userQuestions.length < 3 && (
                <div className="new-question-form">
                  <textarea
                    className="form-input form-textarea"
                    placeholder="Add a new question..."
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    maxLength={300}
                    rows={3}
                  />
                  <button className="btn btn-primary" onClick={handleQuestionSubmit} disabled={isLoadingQuestion}>
                    Add Question
                  </button>
                </div>
              )}

              {userQuestions.length >= 3 && <p className="question-limit-note">You have reached the limit of 3 questions.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="footer">
        <p>BookChat - Share and discuss your favorite books</p>
      </footer>
    </div>
  );
}
