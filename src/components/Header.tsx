import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, orderBy, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { Notification } from '../types';
import LoginModal from './LoginModal';
import NicknameModal from './NicknameModal';
import './Header.css';

// Default book covers for notifications without images
const defaultCovers = [
  'andrei-castanha-6JAUfus77_E-unsplash.jpg',
  'andrei-castanha-zSbiRO6qBDY-unsplash.jpg',
  'fast-ink-GqY_AU1QOaE-unsplash.jpg',
  'morgan-marinoni-QPow-FC0gwQ-unsplash.jpg',
];

function getRandomBookCover(): string {
  const randomIndex = Math.floor(Math.random() * defaultCovers.length);
  return `/assets/images/default_book_covers/${defaultCovers[randomIndex]}`;
}

function getTimeDiff(createdAt: { toDate?: () => Date } | Date | number): string {
  const now = new Date();
  const date = createdAt && typeof (createdAt as { toDate?: () => Date }).toDate === 'function'
    ? (createdAt as { toDate: () => Date }).toDate()
    : new Date(createdAt as Date | number);

  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

export default function Header() {
  const { firebaseUser, userProfile, isAuthenticated, logout } = useAuth();
  const { showToast } = useToast();

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [showNotificationMenu, setShowNotificationMenu] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationSetting, setNotificationSetting] = useState(false);

  // Check if nickname is needed
  useEffect(() => {
    if (isAuthenticated && userProfile && !userProfile.nickname) {
      setShowNicknameModal(true);
    }
  }, [isAuthenticated, userProfile]);

  // Load notifications
  const loadNotifications = useCallback(async () => {
    if (!firebaseUser || firebaseUser.isAnonymous) {
      return;
    }

    try {
      const q = query(
        collection(db, 'users', firebaseUser.uid, 'notifications'),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      const notifs = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as Notification[];
      setNotifications(notifs);

      // Get notification setting
      if (userProfile) {
        setNotificationSetting(userProfile.notificationSetting ?? false);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    }
  }, [firebaseUser, userProfile]);

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    }
  }, [isAuthenticated, loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleNotificationClick = async (noti: Notification) => {
    if (!firebaseUser) return;

    try {
      if (!noti.read) {
        await updateDoc(doc(db, 'users', firebaseUser.uid, 'notifications', noti.id), {
          read: true,
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === noti.id ? { ...n, read: true } : n))
        );
      }
      // Navigate to chat page
      window.location.href = `/chat?book=${noti.bookId}`;
    } catch (error) {
      console.error('Error handling notification click:', error);
    }
  };

  const handleNotificationToggle = async () => {
    if (!firebaseUser || firebaseUser.isAnonymous) {
      showToast('Login required', 'warning');
      return;
    }

    const newSetting = !notificationSetting;
    setNotificationSetting(newSetting);

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        notificationSetting: newSetting,
      });
    } catch (error) {
      console.error('Error updating notification setting:', error);
      setNotificationSetting(!newSetting); // Revert
    }
  };

  const handleLoginClick = async () => {
    if (isAuthenticated) {
      try {
        await logout();
        showToast('Logged out successfully');
        window.location.reload();
      } catch {
        showToast('Logout failed', 'warning');
      }
    } else {
      setShowLoginModal(true);
    }
  };

  return (
    <>
      <header className="header">
        <div className="header-container">
          <Link to="/" className="header-logo">
            BookChat
          </Link>

          <div className="header-actions">
            {/* Notification Bell */}
            {isAuthenticated && (
              <div className="notification-wrapper">
                <button
                  className="notification-btn"
                  onClick={() => setShowNotificationMenu(!showNotificationMenu)}
                  aria-label="Notifications"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="notification-badge">{unreadCount}</span>
                  )}
                </button>

                {showNotificationMenu && (
                  <div className="notification-menu">
                    <div className="notification-header">
                      <span>Notifications</span>
                      <label className="toggle-switch">
                        <input
                          type="checkbox"
                          checked={notificationSetting}
                          onChange={handleNotificationToggle}
                        />
                        <span className="toggle-slider"></span>
                      </label>
                    </div>
                    <div className="notification-list">
                      {notifications.length === 0 ? (
                        <div className="notification-empty">No notifications</div>
                      ) : (
                        notifications.map((noti) => (
                          <button
                            key={noti.id}
                            className={`notification-item ${noti.read ? 'read' : ''}`}
                            onClick={() => handleNotificationClick(noti)}
                          >
                            <img
                              src={noti.bookImageUrl || getRandomBookCover()}
                              alt="Book"
                              className="notification-image"
                            />
                            <div className="notification-content">
                              <div className="notification-title">{noti.bookTitle}</div>
                              <div className="notification-preview">{noti.msgPreview}</div>
                              <div className="notification-meta">
                                {getTimeDiff(noti.createdAt)} · {noti.senderName || 'Anonymous'}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Nickname Badge */}
            {userProfile?.nickname && (
              <span className="nickname-badge">{userProfile.nickname}</span>
            )}

            {/* Login/Logout Button */}
            <button className="login-btn" onClick={handleLoginClick}>
              {isAuthenticated ? (
                <>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  Logout
                </>
              ) : (
                <>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                    <polyline points="10 17 15 12 10 7" />
                    <line x1="15" y1="12" x2="3" y2="12" />
                  </svg>
                  Login
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Modals */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => {
          setShowLoginModal(false);
          window.location.reload();
        }}
      />
      <NicknameModal
        isOpen={showNicknameModal}
        onClose={() => setShowNicknameModal(false)}
        onSuccess={() => setShowNicknameModal(false)}
      />
    </>
  );
}
