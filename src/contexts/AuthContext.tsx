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
  }, [auth]);

  const login = async (email: string, password?: string): Promise<void> => {
    setIsLoading(true);
    try {
      // Use signInWithEmailAndPassword from Firebase Auth
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password || '' // Provide an empty string if password is not required for a specific method
      );
      // setUser is updated by onAuthStateChanged listener
      router.push('/'); // Redirect to home after login
    } catch (error) {
      console.error("Login failed:", error);
      setUser(null); // Ensure user is null on login failure
      throw error; // Re-throw the error to be handled by the component
    }
    setIsLoading(false);
  };

  const logout = async (): Promise<void> => {
    await signOut(auth);
    // setUser is updated by onAuthStateChanged listener
    router.push('/login'); // Redirect to login page after logout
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
