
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
      
      if (userCredential.user) {
        const authUserUid = userCredential.user.uid;
        const usersCollectionRef = collection(db, 'Usuarios');
        // Busca un documento en 'Usuarios' donde el campo 'userID' coincida con el UID del usuario autenticado.
        // Asegúrate de que el campo 'userID' exista en tus documentos y almacene el UID de autenticación.
        const q = query(usersCollectionRef, where("userID", "==", authUserUid)); 

        try {
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            // Se encontró el documento del usuario.
            const userDocRef = querySnapshot.docs[0].ref;
            // Actualiza el campo "Ultimo Ingreso". 
            // Asegúrate de que "Ultimo Ingreso" sea un array de timestamps en Firestore.
            await updateDoc(userDocRef, {
              "Ultimo Ingreso": arrayUnion(serverTimestamp()) 
            });
            console.log('Timestamp de último ingreso actualizado en Firestore para el usuario:', authUserUid);
          } else {
            console.warn(`No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. No se actualizó el timestamp de último ingreso.`);
          }
        } catch (firestoreError) {
          console.error('Error al buscar o actualizar el documento del usuario en Firestore:', firestoreError);
          // Decide si este error debe impedir el inicio de sesión o solo registrarse.
          // Por ahora, se registra y el inicio de sesión procede.
        }
      }

      router.push('/');
    } catch (error) {
      console.error("Login failed:", error);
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
