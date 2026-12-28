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
  update,
  remove,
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

const PRESENCE_PATH = 'mainchatroom/presence/users';
// Entries whose lastActive is older than STALE_MS are ghosts left by a missed onDisconnect.
const HEARTBEAT_MS = 5 * 60 * 1000;
const STALE_MS = 15 * 60 * 1000;

type PresenceMember = { joinedAt?: number; lastActive?: number };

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

  const uid = firebaseUser?.uid;
  const isAnonymous = firebaseUser?.isAnonymous ?? true;
  const photoURL = firebaseUser?.photoURL || null;
  const profileNickname = userProfile?.nickname;

  // Join presence room on every (re)connect: register onDisconnect first, then write
  useEffect(() => {
    if (!uid) return;

    const memberRef = ref(rtdb, `${PRESENCE_PATH}/${uid}`);
    let cancelled = false;
    let joined = false;

    const resolveNickname = async () => {
      if (profileNickname) return profileNickname;
      if (isAnonymous) return 'Anonymous';
      try {
        const userDoc = await getDoc(doc(db, 'users', uid));
        return userDoc.data()?.nickname || 'Anonymous';
      } catch (error) {
        console.error('Error getting nickname:', error);
        return 'Anonymous';
      }
    };

    const join = async () => {
      try {
        const nickname = await resolveNickname();
        if (cancelled) return;
        await onDisconnect(memberRef).remove();
        if (cancelled) return;
        await set(memberRef, {
          nickname,
          photoURL,
          isAnonymous,
          joinedAt: rtdbServerTimestamp(),
          lastActive: rtdbServerTimestamp(),
        });
        joined = !cancelled;
      } catch (error) {
        console.error('Error joining chat presence:', error);
      }
    };

    const unsubscribe = onValue(ref(rtdb, '.info/connected'), (snapshot) => {
      joined = false;
      if (snapshot.val() === true) join();
    });

    const heartbeat = setInterval(() => {
      if (!joined) return;
      // Rules reject the update if the entry is gone (e.g. another tab with this uid closed): re-join
      update(memberRef, { lastActive: rtdbServerTimestamp() }).catch(join);
    }, HEARTBEAT_MS);

    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(heartbeat);
    };
  }, [uid, isAnonymous, photoURL, profileNickname]);

  // Leave presence room when the uid changes or the widget unmounts
  useEffect(() => {
    if (!uid) return;

    const memberRef = ref(rtdb, `${PRESENCE_PATH}/${uid}`);
    return () => {
      // After sign-out these may be denied; AuthContext already removed the entry then.
      onDisconnect(memberRef).cancel().catch(() => {});
      remove(memberRef).catch(() => {});
    };
  }, [uid]);

  // Listen for member count, skipping ghost entries whose heartbeat stopped
  useEffect(() => {
    let members: Record<string, PresenceMember> = {};
    let serverTimeOffset = 0;

    const recount = () => {
      const now = Date.now() + serverTimeOffset;
      const active = Object.values(members).filter(
        (m) => now - (m.lastActive ?? m.joinedAt ?? 0) < STALE_MS
      );
      setMemberCount(active.length);
    };

    const unsubscribeOffset = onValue(ref(rtdb, '.info/serverTimeOffset'), (snapshot) => {
      serverTimeOffset = snapshot.val() ?? 0;
      recount();
    });
    const unsubscribeMembers = onValue(ref(rtdb, PRESENCE_PATH), (snapshot) => {
      members = snapshot.val() || {};
      recount();
    });
    const timer = setInterval(recount, HEARTBEAT_MS);

    return () => {
      unsubscribeOffset();
      unsubscribeMembers();
      clearInterval(timer);
    };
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
