import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  type User,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  getIdTokenResult,
  reload,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { auth } from '../lib/firebase';

export interface AuthActionResult {
  success: boolean;
  message: string;
}

interface AuthContextType {
  firebaseUser: User | null;
  userDisplayName: string;
  authLoading: boolean;
  isAuthenticated: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  register: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  logout: () => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  resendVerificationEmail: () => Promise<AuthActionResult>;
  refreshAuthUser: () => Promise<AuthActionResult>;
  updateDisplayName: (displayName: string) => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getSafeAuthErrorMessage(error: unknown, action: 'login' | 'register' | 'reset' | 'verify' | 'logout' | 'profile'): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/email-already-in-use':
        return 'Unable to create account with this email address. Try signing in or resetting your password.';
      case 'auth/weak-password':
        return 'Password is too weak. Please choose a stronger password (at least 8 characters recommended).';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a few minutes before trying again.';
      case 'auth/user-disabled':
        return 'This account has been disabled. Please contact SareeAura support.';
      case 'auth/network-request-failed':
        return 'Network error. Please check your internet connection and try again.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled yet. Please enable it in Firebase Console.';
      case 'auth/requires-recent-login':
        return 'For your security, please sign out and sign back in before completing this action.';
      case 'auth/invalid-api-key':
      case 'auth/configuration-not-found':
        return 'Authentication service is not configured correctly. Please contact support.';
      default:
        break;
    }
  }

  switch (action) {
    case 'login':
      return 'Could not sign you in right now. Please try again.';
    case 'register':
      return 'Could not create your account right now. Please try again.';
    case 'reset':
      return 'Could not send a password reset email right now. Please try again.';
    case 'verify':
      return 'Could not send the verification email right now. Please try again later.';
    case 'logout':
      return 'Could not sign you out right now. Please try again.';
    case 'profile':
      return 'Could not update your profile right now. Please try again.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userDisplayName, setUserDisplayName] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const syncUserClaims = useCallback(async (user: User | null, forceRefresh = false) => {
    if (!user) {
      setUserDisplayName('');
      setIsEmailVerified(false);
      setIsAdmin(false);
      return;
    }

    setUserDisplayName(user.displayName || '');
    setIsEmailVerified(Boolean(user.emailVerified));

    try {
      // Admin privilege is strictly read from server-issued Firebase custom claims (fail-closed).
      const tokenResult = await getIdTokenResult(user, forceRefresh);
      setIsAdmin(tokenResult.claims.admin === true);
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Ensure session persistence across refreshes and browser restarts.
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fallback silently to Firebase default persistence if browser blocks local storage.
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      await syncUserClaims(user, false);
      if (active) {
        setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [syncUserClaims]);

  const register = async (name: string, email: string, password: string): Promise<AuthActionResult> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      return { success: false, message: 'Please enter your full name.' };
    }
    if (!cleanEmail) {
      return { success: false, message: 'Please enter your email address.' };
    }
    if (password.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters long.' };
    }

    try {
      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(credential.user, { displayName: cleanName });

      let verificationSent = false;
      try {
        await sendEmailVerification(credential.user);
        verificationSent = true;
      } catch {
        // Account is created; user can resend verification from Account page.
      }

      setFirebaseUser(auth.currentUser ?? credential.user);
      await syncUserClaims(auth.currentUser ?? credential.user, false);

      return {
        success: true,
        message: verificationSent
          ? 'Account created! We have sent a verification link to your email address.'
          : 'Account created! You can request a verification link from your Account page.',
      };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'register') };
    }
  };

  const login = async (email: string, password: string): Promise<AuthActionResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return { success: false, message: 'Please enter both your email address and password.' };
    }

    try {
      const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      setFirebaseUser(credential.user);
      await syncUserClaims(credential.user, true);

      return {
        success: true,
        message: credential.user.emailVerified
          ? 'Welcome back to SareeAura!'
          : 'Signed in successfully. Please verify your email address from your account page.',
      };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'login') };
    }
  };

  const logout = async (): Promise<AuthActionResult> => {
    try {
      await signOut(auth);
      setFirebaseUser(null);
      setUserDisplayName('');
      setIsEmailVerified(false);
      setIsAdmin(false);
      return { success: true, message: 'You have been signed out safely.' };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'logout') };
    }
  };

  const resetPassword = async (email: string): Promise<AuthActionResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, message: 'Please enter your email address.' };
    }

    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return {
        success: true,
        message: 'If an account exists for this email address, a password reset link has been sent.',
      };
    } catch (error) {
      // Avoid disclosing whether an email exists in Firebase Auth.
      if (error instanceof FirebaseError && error.code === 'auth/user-not-found') {
        return {
          success: true,
          message: 'If an account exists for this email address, a password reset link has been sent.',
        };
      }
      return { success: false, message: getSafeAuthErrorMessage(error, 'reset') };
    }
  };

  const resendVerificationEmail = async (): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    if (!current) {
      return { success: false, message: 'Please sign in first to request a verification email.' };
    }
    if (current.emailVerified) {
      setIsEmailVerified(true);
      return { success: true, message: 'Your email address is already verified.' };
    }

    try {
      await sendEmailVerification(current);
      return {
        success: true,
        message: 'Verification email sent! Please check your inbox and spam folder.',
      };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'verify') };
    }
  };

  const refreshAuthUser = async (): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    if (!current) {
      return { success: false, message: 'No signed-in account found.' };
    }

    try {
      await reload(current);
      const refreshed = auth.currentUser;
      setFirebaseUser(refreshed);
      await syncUserClaims(refreshed, true);

      return {
        success: true,
        message: refreshed?.emailVerified
          ? 'Your email address is verified!'
          : 'Email is not verified yet. Please click the link sent to your inbox.',
      };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'verify') };
    }
  };

  const updateDisplayName = async (displayName: string): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    const cleanName = displayName.trim();

    if (!current) {
      return { success: false, message: 'Please sign in to update your profile.' };
    }
    if (cleanName.length < 2) {
      return { success: false, message: 'Name must be at least 2 characters long.' };
    }

    try {
      await updateProfile(current, { displayName: cleanName });
      setUserDisplayName(cleanName);
      setFirebaseUser(auth.currentUser ?? current);
      return { success: true, message: 'Your name has been updated.' };
    } catch (error) {
      return { success: false, message: getSafeAuthErrorMessage(error, 'profile') };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userDisplayName,
        authLoading,
        isAuthenticated: Boolean(firebaseUser),
        isEmailVerified,
        isAdmin,
        register,
        login,
        logout,
        resetPassword,
        resendVerificationEmail,
        refreshAuthUser,
        updateDisplayName,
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
