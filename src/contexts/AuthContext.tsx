
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore'; // Firestore functions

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
        setUser({ id: firebaseUser.uid, email: firebaseUser.email as string });
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });
    return () => unsubscribe(); 
  }, [auth]);

  const login = async (email: string, password?: string): Promise<void> => {
    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password || '' 
      );
      
      console.log("[AuthContext] Login successful for email:", email);

      if (userCredential.user) {
        const authUserUid = userCredential.user.uid;
        console.log('[AuthContext] Authenticated user UID:', authUserUid);

        const usersCollectionRef = collection(db, 'Usuarios');
        // Busca un documento en 'Usuarios' donde el campo 'userID' coincida con el UID del usuario autenticado.
        // Asegúrate de que el campo 'userID' exista en tus documentos y almacene el UID de autenticación.
        const q = query(usersCollectionRef, where("userID", "==", authUserUid)); 
        console.log(`[AuthContext] Querying 'Usuarios' collection for document where 'userID' == '${authUserUid}'`);

        try {
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const userDocRef = querySnapshot.docs[0].ref;
            console.log('[AuthContext] User document found in Firestore, ID:', querySnapshot.docs[0].id);
            console.log('[AuthContext] Attempting to update "Ultimo Ingreso" field...');
            await updateDoc(userDocRef, {
              "Ultimo Ingreso": arrayUnion(serverTimestamp()) 
            });
            console.log('[AuthContext] Timestamp de "Ultimo Ingreso" actualizado exitosamente en Firestore para el usuario:', authUserUid);
          } else {
            console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. No se actualizó el timestamp de "Ultimo Ingreso". Verifica que el documento exista y que el campo 'userID' contenga el UID correcto.`);
          }
        } catch (firestoreError) {
          console.error('[AuthContext] Error al buscar o actualizar el documento del usuario en Firestore:', firestoreError);
          // Decide si este error debe impedir el inicio de sesión o solo registrarse.
          // Por ahora, se registra y el inicio de sesión procede.
        }
      } else {
        console.warn("[AuthContext] userCredential.user is null after successful login. This should not happen.");
      }

      router.push('/');
    } catch (error) {
      console.error("Login failed in AuthContext:", error);
      throw error; 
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
