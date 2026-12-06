import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import { User, onAuthStateChanged, signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth';
import { auth } from '../services/firebase';
import { initializeUserProfile, getUserProfile, UserProfile } from '../services/userService';

/**
 * Auth = Clerk (sign-in, sessions, account UI) + Firebase (data access).
 *
 * Clerk is the identity provider. After a Clerk sign-in we exchange a Clerk-issued
 * Firebase custom token (Clerk's Firebase integration, JWT template
 * "integration_firebase") for a Firebase session, so Firestore and its security
 * rules keep working. The Firebase uid equals the Clerk user id.
 */

const FIREBASE_TEMPLATE = 'integration_firebase';

interface AuthContextType {
  /** Firebase user for the signed-in Clerk user (uid = Clerk user id). */
  currentUser: User | null;
  userProfile: UserProfile | null;
  /** True until Clerk has loaded and, when signed in, Firebase is connected. */
  loading: boolean;
  isSignedIn: boolean;
  /** Set when the Clerk → Firebase exchange fails (usually: integration not enabled). */
  syncError: string | null;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  openAccount: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  const clerk = useClerk();
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Track the Firebase session.
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setFirebaseReady(true);
      if (!user) {
        setUserProfile(null);
        return;
      }
      try {
        setUserProfile(await initializeUserProfile(user.uid, user.email || ''));
      } catch (error) {
        console.error('Failed to load user profile', error);
      }
    });
  }, []);

  // Keep Firebase in step with Clerk: sign in with a Clerk-minted custom token,
  // or sign out of Firebase when the Clerk session ends.
  useEffect(() => {
    if (!isLoaded || !firebaseReady) return;
    let cancelled = false;

    (async () => {
      if (!isSignedIn) {
        setSyncError(null);
        if (auth.currentUser) await firebaseSignOut(auth).catch(() => {});
        return;
      }
      if (auth.currentUser?.uid === userId) return;
      try {
        const token = await getToken({ template: FIREBASE_TEMPLATE });
        if (!token) throw new Error('Clerk returned no Firebase token.');
        await signInWithCustomToken(auth, token);
        if (!cancelled) setSyncError(null);
      } catch (err: any) {
        console.error('Clerk → Firebase sign-in failed:', err);
        if (!cancelled) {
          setSyncError(
            /template|not found|404/i.test(String(err?.message || err))
              ? 'Firebase integration is not enabled in Clerk.'
              : err?.message || 'Could not connect your account to the database.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId, firebaseReady, getToken]);

  const refreshProfile = useCallback(async () => {
    if (currentUser) setUserProfile(await getUserProfile(currentUser.uid));
  }, [currentUser]);

  const logout = useCallback(async () => {
    await firebaseSignOut(auth).catch(() => {});
    await signOut({ redirectUrl: '/' });
  }, [signOut]);

  const signedInAndSynced = !!isSignedIn && currentUser?.uid === userId;
  const loading = !isLoaded || !firebaseReady || (!!isSignedIn && !signedInAndSynced && !syncError);

  const value: AuthContextType = {
    currentUser: signedInAndSynced ? currentUser : null,
    userProfile: signedInAndSynced ? userProfile : null,
    loading,
    isSignedIn: !!isSignedIn,
    syncError,
    logout,
    refreshProfile,
    openAccount: () => clerk.openUserProfile(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
