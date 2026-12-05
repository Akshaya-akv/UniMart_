import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  isFirebaseConfigured
} from '../lib/firebase';
import { getProfileById, upsertUserProfile } from '../lib/marketplaceStore';
import {
  ensureUserE2EEKeys,
  getStoredE2EEIdentity,
  registerPendingE2EERestore,
  storeE2EEIdentityLocally,
  unwrapE2EEIdentityWithPassword,
  wrapE2EEIdentityWithPassword,
  type StoredE2EEIdentity,
} from '../lib/e2ee';

export interface AppUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  college_verified: boolean;
  user_metadata?: {
    name?: string;
  };
}

export interface AppSession {
  user: AppUser;
}

interface AuthContextType {
  session: AppSession | null;
  user: AppUser | null;
  loading: boolean;
  signOut: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  collegeDomain: string;
  isFirebaseReady: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AppSession | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const activePasswordRef = useRef<string | null>(null);

  const collegeDomain = import.meta.env.VITE_COLLEGE_EMAIL_DOMAIN || 'ch.students.amrita.edu';

  const syncUserE2EEAndProfile = (
    uid: string,
    displayName: string,
    email: string | null,
    password?: string | null
  ): Promise<StoredE2EEIdentity> => {
    const restoreTask = (async () => {
      let identity = getStoredE2EEIdentity(uid);
      const existingProfile = await getProfileById(uid, true).catch(() => null);

      if (!identity && existingProfile?.e2ee_key_backup && existingProfile?.e2ee_public_key) {
        if (password) {
          try {
            identity = await unwrapE2EEIdentityWithPassword(
              existingProfile.e2ee_key_backup,
              existingProfile.e2ee_public_key,
              password,
              uid
            );
            storeE2EEIdentityLocally(uid, identity);
          } catch (unwrapErr) {
            console.warn('E2EE key backup unwrap failed (password may have changed):', unwrapErr);
          }
        }
      }

      if (!identity) {
        identity = await ensureUserE2EEKeys(uid);
      }

      const shouldUploadBackup = Boolean(password && !existingProfile?.e2ee_key_backup);
      const keyBackup = shouldUploadBackup && password
        ? await wrapE2EEIdentityWithPassword(identity, password, uid)
        : existingProfile?.e2ee_key_backup;

      // Avoid overwriting an existing remote backup/public key if unwrap failed on a password-reset login
      const preserveExistingRemoteKey = Boolean(
        existingProfile?.e2ee_key_backup &&
        existingProfile?.e2ee_public_key &&
        existingProfile.e2ee_key_fingerprint &&
        existingProfile.e2ee_key_fingerprint !== identity.fingerprint
      );

      await upsertUserProfile({
        id: uid,
        name: displayName || 'Campus Student',
        email,
        college_verified: true,
        e2ee_public_key: preserveExistingRemoteKey ? existingProfile!.e2ee_public_key : identity.publicJwk,
        e2ee_key_fingerprint: preserveExistingRemoteKey ? existingProfile!.e2ee_key_fingerprint : identity.fingerprint,
        ...(keyBackup ? { e2ee_key_backup: keyBackup } : {}),
      });

      return identity;
    })();

    return registerPendingE2EERestore(uid, restoreTask);
  };

  useEffect(() => {
    if (!isFirebaseConfigured) {
      console.warn('Firebase configuration missing. Please supply VITE_FIREBASE_* variables in .env');
      setLoading(false);
      return;
    }

    let resolved = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!resolved) setLoading(false);
    }, 2000);

    // Pure Firebase Auth state listener
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      const capturedPassword = activePasswordRef.current;
      resolved = true;
      window.clearTimeout(fallbackTimer);

      if (fbUser) {
        const userEmail = (fbUser.email || '').toLowerCase().trim();
        const expectedDomain = collegeDomain.toLowerCase();

        // Enforce strict college email domain access
        if (expectedDomain && !userEmail.endsWith(`@${expectedDomain}`)) {
          await firebaseSignOut(auth);
          setUser(null);
          setSession(null);
          setLoading(false);
          return;
        }

        const appUser: AppUser = {
          id: fbUser.uid,
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Campus Student',
          emailVerified: fbUser.emailVerified,
          college_verified: true,
          user_metadata: {
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Campus Student'
          }
        };

        setUser(appUser);
        setSession({ user: appUser });
        setLoading(false);

        // Restore or generate on-device E2EE ECDH keypair and sync encrypted backup + public key
        void syncUserE2EEAndProfile(
          fbUser.uid,
          appUser.displayName || 'Campus Student',
          fbUser.email,
          capturedPassword
        ).catch((syncErr) => {
          console.warn('Profiles/E2EE sync:', syncErr);
        });
      } else {
        setUser(null);
        setSession(null);
        setLoading(false);
      }
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [collegeDomain]);

  // Pure Firebase Email & Mandatory Password Registration
  const signUpWithEmail = async (email: string, password: string, name: string) => {
    const trimmedEmail = email.trim().toLowerCase();
    const expectedDomain = collegeDomain.toLowerCase();

    if (expectedDomain && !trimmedEmail.endsWith(`@${expectedDomain}`)) {
      throw new Error(`Only institutional accounts (@${collegeDomain}) can create an account.`);
    }

    if (!password || password.length < 6) {
      throw new Error('Password is mandatory and must be at least 6 characters.');
    }

    activePasswordRef.current = password;
    try {
      // 1. Create account directly via Firebase Authentication
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      const displayName = name.trim() || trimmedEmail.split('@')[0];

      // 2. Update Firebase user profile
      if (name.trim()) {
        try {
          await updateProfile(cred.user, { displayName });
        } catch (profErr) {
          console.warn('updateProfile error:', profErr);
        }
      }

      // 3. Ensure E2EE keypair + encrypted backup are synced
      void syncUserE2EEAndProfile(cred.user.uid, displayName, trimmedEmail, password).catch((profileErr) => {
        console.warn('Profile sync:', profileErr);
      });

      // 4. Update local user state immediately
      const appUser: AppUser = {
        id: cred.user.uid,
        uid: cred.user.uid,
        email: trimmedEmail,
        displayName: displayName,
        emailVerified: cred.user.emailVerified,
        college_verified: true,
        user_metadata: {
          name: displayName
        }
      };
      setUser(appUser);
      setSession({ user: appUser });

      // 5. Send Firebase verification email (non-blocking)
      try {
        await sendEmailVerification(cred.user);
      } catch (verifErr) {
        console.warn('Verification dispatch:', verifErr);
      }
    } finally {
      activePasswordRef.current = null;
    }
  };

  // Pure Firebase Email & Password Sign In
  const signInWithEmail = async (email: string, password: string) => {
    const trimmedEmail = email.trim().toLowerCase();
    const expectedDomain = collegeDomain.toLowerCase();

    if (expectedDomain && !trimmedEmail.endsWith(`@${expectedDomain}`)) {
      throw new Error(`Only institutional accounts (@${collegeDomain}) are authorized.`);
    }

    activePasswordRef.current = password;
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const displayName = cred.user.displayName || trimmedEmail.split('@')[0] || 'Campus Student';
      await syncUserE2EEAndProfile(cred.user.uid, displayName, cred.user.email, password);
    } finally {
      activePasswordRef.current = null;
    }
  };

  // Pure Firebase Google SSO with institutional domain check
  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const userEmail = (cred.user.email || '').toLowerCase().trim();
    const expectedDomain = collegeDomain.toLowerCase();

    if (expectedDomain && !userEmail.endsWith(`@${expectedDomain}`)) {
      await firebaseSignOut(auth);
      throw new Error(`Access restricted to your institutional Google account (@${collegeDomain}).`);
    }
  };

  // Pure Firebase Password Reset
  const sendPasswordReset = async (email: string) => {
    const trimmedEmail = email.trim().toLowerCase();
    const expectedDomain = collegeDomain.toLowerCase();

    if (expectedDomain && !trimmedEmail.endsWith(`@${expectedDomain}`)) {
      throw new Error(`Please enter your institutional email (@${collegeDomain}).`);
    }

    await sendPasswordResetEmail(auth, trimmedEmail);
  };

  // Pure Firebase Sign Out
  const signOut = async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        signOut,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        collegeDomain,
        isFirebaseReady: isFirebaseConfigured
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
