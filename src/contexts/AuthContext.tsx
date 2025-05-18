
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';

interface AuthContextType {
  user: User | null;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app } from '@/lib/firebase'; // Assuming your firebase initialization is here

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const auth = getAuth(app); // Get the auth instance

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        // User is signed in
        setUser({ id: firebaseUser.uid, email: firebaseUser.email });
      } else {
        // User is signed out
        setUser(null);
      }
      setIsLoading(false);
    });
    return () => unsubscribe(); // Clean up the subscription
  }, [auth, router]); // Added router to dependency array as it's used in login/logout

  const login = async (email: string, password?: string): Promise<void> => {
    // isLoading state for the form submission itself is handled by the form's own state (form.formState.isSubmitting)
    // AuthContext.isLoading is for the overall auth state readiness.
    try {
      await signInWithEmailAndPassword(
        auth,
        email,
        password || '' // Provide an empty string if password is not required
      );
      // setUser is updated by onAuthStateChanged listener
      // onAuthStateChanged will also set isLoading to false.
      router.push('/'); // Redirect to home after successful login
    } catch (error) {
      console.error("Login failed:", error);
      // setUser(null); // No need to set user to null, onAuthStateChanged reflects the current state.
      // If login fails, Firebase auth state doesn't change, so onAuthStateChanged won't set user to null unless it already was.
      // The important part is that the user object in context remains null.
      throw error; // Re-throw the error to be handled by the component (e.g., LoginForm to show a toast)
    }
  };

  const logout = async (): Promise<void> => {
    await signOut(auth);
    // setUser is updated by onAuthStateChanged listener
    router.push('/'); // Redirect to login page (which is home for unauthenticated) after logout
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
