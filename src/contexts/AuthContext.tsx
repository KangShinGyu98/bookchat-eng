import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signInWithCredential,
  signOut,
  linkWithPopup,
  GoogleAuthProvider,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { ref, remove, onDisconnect } from "firebase/database";
import { auth, db, rtdb, registerUser } from "../firebase";
import type { User } from "../types";

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAnonymous: boolean;
  loginWithGoogle: () => Promise<FirebaseUser | null>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const googleProvider = new GoogleAuthProvider();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch user profile from Firestore
  const fetchUserProfile = useCallback(async (uid: string) => {
    try {
      const profileRef = doc(db, "users", uid);
      const profileSnap = await getDoc(profileRef);
      if (profileSnap.exists()) {
        setUserProfile({ uid, ...profileSnap.data() } as User);
      } else {
        setUserProfile(null);
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
      setUserProfile(null);
    }
  }, []);

  // Refresh user profile
  const refreshProfile = useCallback(async () => {
    if (firebaseUser && !firebaseUser.isAnonymous) {
      await fetchUserProfile(firebaseUser.uid);
    }
  }, [firebaseUser, fetchUserProfile]);

  // Listen for auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);

      if (!user) {
        // Auto sign in anonymously
        try {
          await signInAnonymously(auth);
        } catch (error) {
          console.error("Anonymous sign-in error:", error);
        }
        setUserProfile(null);
        setIsLoading(false);
        return;
      }

      if (user.isAnonymous) {
        setUserProfile(null);
        setIsLoading(false);
        return;
      }

      // Fetch profile for authenticated users
      await fetchUserProfile(user.uid);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [fetchUserProfile]);

  // Subscribe to profile changes for authenticated users
  useEffect(() => {
    if (!firebaseUser || firebaseUser.isAnonymous) {
      return;
    }

    const profileRef = doc(db, "users", firebaseUser.uid);
    const unsubscribe = onSnapshot(profileRef, (snap) => {
      if (snap.exists()) {
        setUserProfile({ uid: firebaseUser.uid, ...snap.data() } as User);
      }
    });

    return () => unsubscribe();
  }, [firebaseUser]);

  // Google login
  const loginWithGoogle = useCallback(async (): Promise<FirebaseUser | null> => {
    const current = auth.currentUser;
    console.log("Current user before Google login:", current);
    try {
      let result;
      console.log("try start");

      if (current && current.isAnonymous) {
        try {
          console.log("Linking anonymous account with Google credential");
          result = await linkWithPopup(current, googleProvider);
        } catch (linkError: any) {
          console.error("Error linking anonymous account with Google:", linkError);
          const code = linkError?.code;

          if (code === "auth/credential-already-in-use") {
            const cred = GoogleAuthProvider.credentialFromError(linkError);
            if (!cred) throw linkError;

            const beforeUid = current.uid;
            const anonUserRef = ref(rtdb, `mainchatroom/presence/users/${beforeUid}`);
            await onDisconnect(anonUserRef).cancel();
            await remove(anonUserRef);

            result = await signInWithCredential(auth, cred);
          } else {
            throw linkError;
          }
        }
      } else {
        result = await signInWithPopup(auth, googleProvider);
      }

      await registerUser();
      return result?.user ?? null;
    } catch (error) {
      console.error("Google login error:", error);
      try {
        await signOut(auth);
      } catch {}
      throw error;
    }
  }, [googleProvider, rtdb, registerUser]);

  // Logout
  const logout = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        // Clean up presence
        const presenceRef = ref(rtdb, `mainchatroom/presence/users/${user.uid}`);
        await remove(presenceRef);
      }
      await signOut(auth);
      setUserProfile(null);
    } catch (error) {
      console.error("Logout error:", error);
      throw error;
    }
  }, []);

  const value: AuthContextType = {
    firebaseUser,
    userProfile,
    isLoading,
    isAuthenticated: !!firebaseUser && !firebaseUser.isAnonymous,
    isAnonymous: firebaseUser?.isAnonymous ?? true,
    loginWithGoogle,
    logout,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
