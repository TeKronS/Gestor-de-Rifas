
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs, runTransaction, getDoc, setDoc, type FirestoreError } from 'firebase/firestore'; // Firestore functions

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
  const auth = getAuth(app); 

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
            console.log('[AuthContext] Attempting to update "Ultimo Ingreso" field via transaction...');
            
            await runTransaction(db, async (transaction) => {
              const userDocSnap = await transaction.get(userDocRef);
              let newLoginTimesArray;

              if (!userDocSnap.exists()) {
                // Esto no debería ocurrir si la query anterior encontró un documento, pero es una salvaguarda.
                console.warn(`[AuthContext] Document for user ${authUserUid} (Doc ID: ${userDocRef.id}) not found inside transaction. Creating it.`);
                newLoginTimesArray = [serverTimestamp()];
                transaction.set(userDocRef, {
                    userID: authUserUid, // Asegúrate de que este campo se establezca si creas el documento
                    "Ultimo Ingreso": newLoginTimesArray
                });
              } else {
                  const userData = userDocSnap.data();
                  const existingLogins = userData['Ultimo Ingreso'];

                  if (existingLogins && Array.isArray(existingLogins)) {
                      console.log('[AuthContext] "Ultimo Ingreso" is an array. Appending new timestamp.');
                      newLoginTimesArray = [...existingLogins, serverTimestamp()];
                  } else {
                      if (existingLogins) {
                          console.warn(`[AuthContext] Field "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocRef.id}) exists but is not an array. It will be overwritten. Current value:`, existingLogins);
                      } else {
                          console.log('[AuthContext] "Ultimo Ingreso" field does not exist or is null. Initializing as new array.');
                      }
                      newLoginTimesArray = [serverTimestamp()];
                  }
                  transaction.update(userDocRef, { "Ultimo Ingreso": newLoginTimesArray });
              }
            });
            console.log(`[AuthContext] "Ultimo Ingreso" (via transaction) actualizado para el usuario: ${authUserUid}, Document ID: ${userDocRef.id}`);

          } else {
            console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. No se actualizó "Ultimo Ingreso". Verifica que el documento exista y que el campo 'userID' contenga el UID correcto.`);
            // Opcionalmente, podrías crear el documento aquí si esa es la lógica deseada.
            // Ejemplo:
            // const newUserDocRef = doc(db, 'Usuarios', authUserUid); // O un ID autogenerado
            // await setDoc(newUserDocRef, { 
            //   userID: authUserUid, 
            //   "Ultimo Ingreso": [serverTimestamp()],
            //   Nombre: "Usuario Nuevo" // Y otros campos por defecto
            // });
            // console.log(`[AuthContext] Documento creado para el nuevo usuario ${authUserUid} con "Ultimo Ingreso" inicial.`);
          }
        } catch (firestoreError) {
          const fsError = firestoreError as FirestoreError;
          console.error('[AuthContext] Error al buscar o actualizar el documento del usuario en Firestore (transacción):', fsError);
           if (fsError.code === 'invalid-argument' && fsError.message.includes('arrayUnion() called with invalid data. serverTimestamp()')) {
            console.warn("------------------------------------------------------------------------------------------");
            console.warn("DETECCION DE ERROR COMÚN DE FIREBASE (Aunque ya no usamos arrayUnion directamente, el problema de tipo de datos subyacente puede ser similar):");
            console.warn("El error original indicaba que el campo 'Ultimo Ingreso' en tu base de datos Firestore NO es un array de Timestamps.");
            console.warn("La lógica actual intenta corregir esto sobrescribiendo el campo si no es un array. Si el error persiste, revisa manualmente el tipo de dato en Firestore.");
            console.warn("Por favor, ve a tu consola de Firebase -> Firestore Database -> Colección 'Usuarios' -> Documento afectado.");
            console.warn("Asegúrate de que el campo 'Ultimo Ingreso' sea de tipo 'array' y que sus elementos sean de tipo 'timestamp'.");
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

