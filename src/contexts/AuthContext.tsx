
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs, runTransaction, getDoc, setDoc, type FirestoreError } from 'firebase/firestore';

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

        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          const userDocRef = querySnapshot.docs[0].ref;
          const userDocId = querySnapshot.docs[0].id;
          console.log(`[AuthContext] User document found in Firestore, ID: ${userDocId}. Attempting to update "Ultimo Ingreso" via transaction...`);
            
          try {
            await runTransaction(db, async (transaction) => {
              const userDocSnap = await transaction.get(userDocRef);

              if (!userDocSnap.exists()) {
                console.warn(`[AuthContext] Document for user ${authUserUid} (Doc ID: ${userDocRef.id}) NOT found inside transaction. This is unexpected if outer query found it. Attempting to create.`);
                // Create the document with "Ultimo Ingreso" as an empty array first
                transaction.set(userDocRef, {
                  userID: authUserUid,
                  Nombre: "Usuario (Creado en TX)", 
                  "Ultimo Ingreso": [] 
                });
                // Then, update to add the serverTimestamp
                transaction.update(userDocRef, {
                  "Ultimo Ingreso": arrayUnion(serverTimestamp())
                });
                console.log(`[AuthContext] New user document CREATED and "Ultimo Ingreso" updated via transaction for ${authUserUid}.`);
              } else {
                const currentData = userDocSnap.data();
                const ultimoIngresoField = currentData['Ultimo Ingreso'];
                console.log(`[AuthContext] Document ${userDocRef.id} exists. Current 'Ultimo Ingreso' value:`, ultimoIngresoField);
                console.log(`[AuthContext] Type of current 'Ultimo Ingreso':`, typeof ultimoIngresoField, '; IsArray:', Array.isArray(ultimoIngresoField));

                if (!Array.isArray(ultimoIngresoField)) {
                  console.warn(`[AuthContext] "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocRef.id}) is not an array or does not exist. Initializing as empty array.`);
                  // Make it an empty array first
                  transaction.update(userDocRef, { "Ultimo Ingreso": [] });
                }
                // Now, add the new serverTimestamp to the (potentially just created/reset) array
                transaction.update(userDocRef, {
                  "Ultimo Ingreso": arrayUnion(serverTimestamp())
                });
                console.log(`[AuthContext] "Ultimo Ingreso" updated (or initialized and updated) via transaction for user: ${authUserUid}.`);
              }
            });
            console.log(`[AuthContext] Transaction to update "Ultimo Ingreso" for ${authUserUid} (Doc ID: ${userDocRef.id}) committed successfully.`);
          } catch (firestoreError) {
            const fsError = firestoreError as FirestoreError;
            console.error(`[AuthContext] Error executing transaction for "Ultimo Ingreso" (Doc ID: ${userDocRef.id}):`, fsError);
            if (fsError.code === 'invalid-argument' && (fsError.message.includes('serverTimestamp() is not currently supported inside arrays') || fsError.message.includes('arrayUnion() called with invalid data'))) {
                 console.warn("------------------------------------------------------------------------------------------");
                 console.warn("DETECCION DE ERROR COMÚN DE FIREBASE (DENTRO DE TRANSACCIÓN):");
                 console.warn("El error 'serverTimestamp() is not currently supported inside arrays' o 'arrayUnion() called with invalid data' DENTRO DE UNA TRANSACCIÓN al usar arrayUnion() es muy problemático.");
                 console.warn("Esto usualmente significa que el campo 'Ultimo Ingreso' en tu base de datos Firestore NO es un array de Timestamps o está en un estado que arrayUnion no puede manejar con serverTimestamp().");
                 console.warn("RECOMENDACIÓN URGENTE: Ve a tu consola de Firebase -> Firestore Database -> Colección 'Usuarios' -> Documento afectado (mencionado en el error original).");
                 console.warn("VERIFICA el tipo del campo 'Ultimo Ingreso'. Si no es un array de Timestamps (o si no existe), ELIMINA EL CAMPO 'Ultimo Ingreso' de ese documento e intenta iniciar sesión de nuevo.");
                 console.warn("La aplicación intentará recrearlo correctamente. Si el problema persiste, considera una estructura de datos diferente o contacta a soporte de Firebase.");
                 console.warn("------------------------------------------------------------------------------------------");
            } else if (fsError.code === 'aborted') {
                console.warn('[AuthContext] Firestore transaction aborted, likely due to contention. User may need to retry login if "Ultimo Ingreso" update failed.');
            }
          }
        } else {
          console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. Intentando crear nuevo documento...`);
          const newUserDocRef = doc(collection(db, 'Usuarios')); 
          try {
            console.log(`[AuthContext] Attempting to create new document for user ${authUserUid} (ID: ${newUserDocRef.id}). Initializing "Ultimo Ingreso" as empty array.`);
            // Step 1: Create document with empty array for "Ultimo Ingreso"
            await setDoc(newUserDocRef, {
                userID: authUserUid,
                Nombre: "Usuario Nuevo (Actualizar Nombre)", 
                "Ultimo Ingreso": [] 
            });
            // Step 2: Update the new document to add the serverTimestamp
            await updateDoc(newUserDocRef, {
                "Ultimo Ingreso": arrayUnion(serverTimestamp())
            });
            console.log(`[AuthContext] New document created for ${authUserUid} (ID: ${newUserDocRef.id}) and "Ultimo Ingreso" updated with initial login timestamp (2-step method).`);
          } catch (newUserError) {
             const fsNewUserError = newUserError as FirestoreError;
             console.error(`[AuthContext] Error creating new user document or updating 'Ultimo Ingreso' for ${authUserUid} (ID: ${newUserDocRef.id}):`, fsNewUserError);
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

