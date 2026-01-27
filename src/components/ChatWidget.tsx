import { useState, useEffect, useRef } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import {
  ref,
  set,
  onDisconnect,
  onValue,
  serverTimestamp as rtdbServerTimestamp,
} from 'firebase/database';
import { doc, getDoc } from 'firebase/firestore';
import { db, rtdb, sendMainChatMessage } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { formatMessageTime, getMinuteKey } from '../utils';
import type { Message } from '../types';
import './ChatWidget.css';

export default function ChatWidget() {
  const { firebaseUser, userProfile } = useAuth();
  const { showToast } = useToast();

  const [isOpen, setIsOpen] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Get today's date for the daily chat room
  const today = new Date().toISOString().split('T')[0];

  // Join presence room
  useEffect(() => {
    if (!firebaseUser) return;

    const joinRoom = async () => {
      const memberRef = ref(rtdb, `mainchatroom/presence/users/${firebaseUser.uid}`);

      // Get nickname from profile or use anonymous
      let nickname = 'Anonymous';
      if (userProfile?.nickname) {
        nickname = userProfile.nickname;
      } else if (!firebaseUser.isAnonymous) {
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            nickname = userDoc.data()?.nickname || 'Anonymous';
          }
        } catch (error) {
          console.error('Error getting nickname:', error);
        }
      }

      const memberData = {
        nickname,
        photoURL: firebaseUser.photoURL || null,
        isAnonymous: firebaseUser.isAnonymous,
        joinedAt: rtdbServerTimestamp(),
      };

      set(memberRef, memberData);
      onDisconnect(memberRef).remove();
    };

    joinRoom();
  }, [firebaseUser, userProfile]);

  // Listen for member count
  useEffect(() => {
    const membersRef = ref(rtdb, 'mainchatroom/presence/users');

    const unsubscribe = onValue(membersRef, (snapshot) => {
      const val = snapshot.val() || {};
      setMemberCount(Object.keys(val).length);
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to messages
  useEffect(() => {
    const q = query(
      collection(db, 'chatrooms', today, 'messages'),
      orderBy('createdAt')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: Message[] = [];
      snapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() } as Message);
      });
      setMessages(msgs);
    });

    return () => unsubscribe();
  }, [today]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!firebaseUser) {
      showToast('Please refresh and try again', 'warning');
      return;
    }

    const text = inputText.trim();
    if (!text) return;

    if (text.length > 100) {
      showToast('Message must be 100 characters or less', 'warning');
      return;
    }

    try {
      setInputText('');
      await sendMainChatMessage({ text });
    } catch (error: unknown) {
      const errorCode = (error as { code?: string }).code;
      switch (errorCode) {
        case 'functions/invalid-argument':
          showToast('Invalid message', 'warning');
          break;
        case 'functions/resource-exhausted':
          showToast('Sending too fast. Please wait.', 'warning');
          break;
        default:
          showToast('Failed to send message', 'error');
      }
      setInputText(text); // Restore on error
    }
  };

  if (!isOpen) {
    return (
      <button
        className="chat-widget-open-btn"
        onClick={() => setIsOpen(true)}
        aria-label="Open chat"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>
    );
  }

  return (
    <div className="chat-widget">
      <div className="chat-widget-header">
        <span className="chat-widget-title">
          Chat ({memberCount} online)
        </span>
        <button
          className="chat-widget-close"
          onClick={() => setIsOpen(false)}
          aria-label="Close chat"
        >
          &minus;
        </button>
      </div>

      <div className="chat-widget-messages">
        {messages.map((msg, index) => {
          const isMe = firebaseUser && msg.senderUid === firebaseUser.uid;
          const timeStr = formatMessageTime(msg.createdAt);
          const senderName = msg.senderName || 'Anonymous';

          // Check if this is the first message in a group (same sender, same minute)
          const prevMsg = index > 0 ? messages[index - 1] : null;
          const showHeader =
            !prevMsg ||
            prevMsg.senderUid !== msg.senderUid ||
            getMinuteKey(prevMsg.createdAt) !== getMinuteKey(msg.createdAt);

          return (
            <div
              key={msg.id}
              className={`chat-message-wrapper ${isMe ? 'chat-message-wrapper-me' : 'chat-message-wrapper-other'}`}
            >
              {showHeader && timeStr && (
                <div className="chat-message-header">
                  {isMe ? `${timeStr} - ${senderName}` : `${senderName} - ${timeStr}`}
                </div>
              )}
              <div className={`chat-message ${isMe ? 'chat-message-me' : 'chat-message-other'}`}>
                <div className="chat-message-text">{msg.text}</div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <form className="chat-widget-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="chat-widget-input"
          placeholder="Type a message..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          maxLength={100}
        />
        <button type="submit" className="chat-widget-send" aria-label="Send">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </form>
    </div>
  );
}
