
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs, type FirestoreError } from 'firebase/firestore'; // Firestore functions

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
    console.log("[AuthContext] Attempting login for email:", email);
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
        const q = query(usersCollectionRef, where("userID", "==", authUserUid));
        console.log(`[AuthContext] Querying 'Usuarios' collection for document where 'userID' == '${authUserUid}'`);

        try {
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            const userDocRef = querySnapshot.docs[0].ref;
            const userDocId = querySnapshot.docs[0].id;
            console.log('[AuthContext] User document found in Firestore, ID:', userDocId);
            console.log('[AuthContext] Attempting to update "Ultimo Ingreso" field...');
            
            await updateDoc(userDocRef, {
              "Ultimo Ingreso": arrayUnion(serverTimestamp())
            });

            console.log('[AuthContext] Timestamp de "Ultimo Ingreso" actualizado exitosamente en Firestore para el usuario:', authUserUid, 'Document ID:', userDocId);
          } else {
            console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. No se actualizó el timestamp de "Ultimo Ingreso". Verifica que el documento exista y que el campo 'userID' contenga el UID correcto.`);
          }
        } catch (firestoreError) {
          const fsError = firestoreError as FirestoreError;
          console.error('[AuthContext] Error al buscar o actualizar el documento del usuario en Firestore:', fsError);
          if (fsError.code === 'invalid-argument' && fsError.message.includes('arrayUnion() called with invalid data. serverTimestamp()')) {
            console.warn("------------------------------------------------------------------------------------------");
            console.warn("DETECCION DE ERROR COMÚN DE FIREBASE:");
            console.warn("El error 'arrayUnion() called with invalid data. serverTimestamp() can only be used with update() and set()' usualmente significa que el campo 'Ultimo Ingreso' en tu base de datos Firestore NO es un array de Timestamps.");
            console.warn("Por favor, ve a tu consola de Firebase -> Firestore Database -> Colección 'Usuarios' -> Documento afectado (mencionado en el error original).");
            console.warn("Asegúrate de que el campo 'Ultimo Ingreso' sea de tipo 'array' y que sus elementos sean de tipo 'timestamp'.");
            console.warn("Si el campo 'Ultimo Ingreso' tiene un tipo de dato incorrecto (ej. array de strings, o un string simple), debes corregirlo o eliminarlo para que Firebase lo cree correctamente.");
            console.warn("La forma más sencilla de corregir esto para el documento afectado es eliminar el campo 'Ultimo Ingreso' y dejar que Firebase lo cree automáticamente en el próximo inicio de sesión.");
            console.warn("------------------------------------------------------------------------------------------");
          }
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

