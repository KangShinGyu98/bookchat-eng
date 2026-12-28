import { useEffect, useState } from 'react';
import {
  ref,
  set,
  update,
  remove,
  onDisconnect,
  onValue,
  serverTimestamp as rtdbServerTimestamp,
} from 'firebase/database';
import { rtdb } from '../firebase';

export const MAIN_CHAT_PRESENCE_PATH = 'mainchatroom/presence/users';
export const bookPresencePath = (bookId: string) => `presence/${bookId}/users`;

// Entries whose lastActive is older than STALE_MS are ghosts left by a missed onDisconnect.
const HEARTBEAT_MS = 5 * 60 * 1000;
const STALE_MS = 15 * 60 * 1000;

type PresenceMember = { isAnonymous?: boolean; joinedAt?: number; lastActive?: number };
type PresenceFields = Record<string, unknown>;

// Entry paths owned by mounted usePresence hooks
const joinedEntryPaths = new Set<string>();

const removeEntry = async (entryPath: string) => {
  const entryRef = ref(rtdb, entryPath);
  await Promise.all([onDisconnect(entryRef).cancel(), remove(entryRef)]);
};

// Call before the uid changes: once signed out, the rules deny removing the old uid's entries.
export async function leaveAllPresence() {
  await Promise.all([...joinedEntryPaths].map(removeEntry));
}

/**
 * Keeps `${roomPath}/${uid}` present while mounted, re-joining on every (re)connect.
 * Memoize `getFields` with useCallback: a new function re-writes the entry.
 */
export function usePresence(
  roomPath: string | null,
  uid: string | undefined,
  getFields: () => PresenceFields | Promise<PresenceFields>
) {
  const entryPath = roomPath && uid ? `${roomPath}/${uid}` : null;

  // Join on every (re)connect: register onDisconnect first, then write
  useEffect(() => {
    if (!entryPath) return;

    const entryRef = ref(rtdb, entryPath);
    let cancelled = false;
    let joined = false;

    const join = async () => {
      try {
        const fields = await getFields();
        if (cancelled) return;
        await onDisconnect(entryRef).remove();
        if (cancelled) return;
        await set(entryRef, {
          ...fields,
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
      update(entryRef, { lastActive: rtdbServerTimestamp() }).catch(join);
    }, HEARTBEAT_MS);

    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(heartbeat);
    };
  }, [entryPath, getFields]);

  // Leave when the room or uid changes, or on unmount
  useEffect(() => {
    if (!entryPath) return;

    joinedEntryPaths.add(entryPath);
    return () => {
      joinedEntryPaths.delete(entryPath);
      // Denied after sign-out; leaveAllPresence already removed the entry then.
      removeEntry(entryPath).catch(() => {});
    };
  }, [entryPath]);
}

/** Live member count of a room, skipping ghost entries whose heartbeat stopped. */
export function useOnlineCount(roomPath: string | null, options?: { excludeAnonymous?: boolean }) {
  const excludeAnonymous = options?.excludeAnonymous ?? false;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!roomPath) return;

    let members: Record<string, PresenceMember> = {};
    let serverTimeOffset = 0;

    const recount = () => {
      const now = Date.now() + serverTimeOffset;
      const active = Object.values(members).filter(
        (m) =>
          now - (m.lastActive ?? m.joinedAt ?? 0) < STALE_MS &&
          !(excludeAnonymous && m.isAnonymous)
      );
      setCount(active.length);
    };

    const unsubscribeOffset = onValue(ref(rtdb, '.info/serverTimeOffset'), (snapshot) => {
      serverTimeOffset = snapshot.val() ?? 0;
      recount();
    });
    const unsubscribeMembers = onValue(ref(rtdb, roomPath), (snapshot) => {
      members = snapshot.val() || {};
      recount();
    });
    const timer = setInterval(recount, HEARTBEAT_MS);

    return () => {
      unsubscribeOffset();
      unsubscribeMembers();
      clearInterval(timer);
    };
  }, [roomPath, excludeAnonymous]);

  return count;
}
