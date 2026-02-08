
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  signOut, 
  type User as FirebaseUser,
  setPersistence,
  browserSessionPersistence 
} from 'firebase/auth';
import { initializeFirebase } from '@/firebase'; 
import { doc, updateDoc, serverTimestamp, collection, query, where, getDocs, runTransaction, type FirestoreError, setDoc, getDoc } from 'firebase/firestore';

const { auth, firestore: db } = initializeFirebase();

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
  
  const fetchUserAppData = async (firebaseUser: FirebaseUser) => {
    const userDocRef = doc(db, "Usuarios", firebaseUser.uid);
    const userDocSnap = await getDoc(userDocRef);
    if (userDocSnap.exists()) {
      const userDoc = userDocSnap.data();
      return {
        id: firebaseUser.uid,
        email: firebaseUser.email!,
        name: userDoc.Nombre || firebaseUser.email!
      };
    }
    // If doc doesn't exist yet, it will be created on first login.
    return { id: firebaseUser.uid, email: firebaseUser.email! };
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userData = await fetchUserAppData(firebaseUser);
        setUser(userData);
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email: string, password?: string): Promise<void> => {
    console.log("[AuthContext] Attempting login for email:", email);
    try {
      await setPersistence(auth, browserSessionPersistence);
      console.log("[AuthContext] Session persistence set to 'SESSION'.");

      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password || ''
      );
      
      console.log("[AuthContext] Login successful for email:", email);

      if (userCredential.user) {
        const authUserUid = userCredential.user.uid;
        console.log('[AuthContext] Authenticated user UID:', authUserUid);

        const userData = await fetchUserAppData(userCredential.user);
        setUser(userData);

        const userDocRef = doc(db, 'Usuarios', authUserUid);
        console.log(`[AuthContext] Preparing transaction for user document: ${userDocRef.path}`);
        
        await runTransaction(db, async (transaction) => {
          const userDocSnap = await transaction.get(userDocRef);

          if (userDocSnap.exists()) {
            console.log(`[AuthContext] User document found. Updating 'Ultimo Ingreso'.`);
            const currentData = userDocSnap.data();
            let ultimoIngresoMap = currentData['Ultimo Ingreso'];

            if (typeof ultimoIngresoMap === 'object' && ultimoIngresoMap !== null && !Array.isArray(ultimoIngresoMap)) {
              const existingKeys = Object.keys(ultimoIngresoMap).filter(k => k.startsWith('id_'));
              const existingIds = existingKeys.map(k => parseInt(k.substring(3), 10)).filter(n => !isNaN(n));
              const nextIdNumber = existingIds.length > 0 ? Math.max(0, ...existingIds) + 1 : 1;
              const newKey = `id_${nextIdNumber}`;
              transaction.update(userDocRef, {
                [`Ultimo Ingreso.${newKey}`]: serverTimestamp()
              });
            } else {
              transaction.update(userDocRef, {
                "Ultimo Ingreso": {
                  "id_1": serverTimestamp()
                }
              });
            }
          } else {
            console.log(`[AuthContext] User document not found. Creating new document for user ${authUserUid}.`);
            transaction.set(userDocRef, {
                id: authUserUid, // Crucial for security rules
                userID: authUserUid,
                Nombre: email,
                "Ultimo Ingreso": {
                    "id_1": serverTimestamp() 
                }
            });
          }
        });
        console.log(`[AuthContext] Transaction for ${authUserUid} committed successfully.`);
      } else {
        console.warn("[AuthContext] userCredential.user is null after successful login.");
      }
      router.push('/');
    } catch (error) {
      const firebaseError = error as FirestoreError;
      console.error("[AuthContext] Login or Firestore update failed:", firebaseError);
      
      if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(firebaseError.code)) {
        // Error de credenciales, ya manejado en LoginForm
      } else {
        console.error(`[AuthContext] Error específico de Firestore durante la transacción (o setPersistence): ${firebaseError.message}`);
      }
      throw firebaseError; 
    }
  };

  const logout = async (): Promise<void> => {
    await signOut(auth);
    router.push('/'); 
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
