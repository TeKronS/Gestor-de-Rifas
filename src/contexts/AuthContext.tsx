
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp } from 'firebase/firestore'; // Firestore functions

interface AuthContextType {
  user: User | null;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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
  }, [auth]); // Removed router from dependency array as it's used in login/logout methods directly

  const login = async (email: string, password?: string): Promise<void> => {
    // isLoading state for the form submission itself is handled by the form's own state (form.formState.isSubmitting)
    // AuthContext.isLoading is for the overall auth state readiness.
    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password || '' // Provide an empty string if password is not required
      );
      
      // Update Firestore "Usuarios" collection with last login timestamp
      if (userCredential.user) {
        const userDocRef = doc(db, 'Usuarios', userCredential.user.uid);
        try {
          await updateDoc(userDocRef, {
            // Use quotes because the field name has a space
            "Ultimo ingreso": arrayUnion(serverTimestamp()) 
          });
          console.log('Timestamp de último ingreso actualizado en Firestore.');
        } catch (firestoreError) {
          console.error('Error al actualizar timestamp en Firestore:', firestoreError);
          // Decide if this error should prevent login or just be logged.
          // For now, we log it and let the login proceed.
        }
      }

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

