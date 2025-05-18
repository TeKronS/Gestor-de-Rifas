
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; // Import db
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs, runTransaction, getDoc, setDoc, type FirestoreError, deleteField } from 'firebase/firestore'; // Firestore functions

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
          console.log('[AuthContext] User document found in Firestore, ID:', userDocId);
          console.log('[AuthContext] Attempting to update "Ultimo Ingreso" field via transaction...');
            
          try {
            await runTransaction(db, async (transaction) => {
              const userDocSnap = await transaction.get(userDocRef); // Re-get within transaction

              if (!userDocSnap.exists()) {
                // This case should ideally not be hit if the outer query found a doc,
                // but as a robust measure:
                console.warn(`[AuthContext] Document for user ${authUserUid} (Doc ID: ${userDocRef.id}) NOT found inside transaction, though found outside. This is unexpected. Will attempt to create.`);
                // Step 1: Create document with an empty array for "Ultimo Ingreso"
                transaction.set(userDocRef, {
                  userID: authUserUid,
                  "Ultimo Ingreso": [] // Initialize as empty array
                });
                // Step 2: Add the serverTimestamp to the now-existing empty array
                transaction.update(userDocRef, {
                  "Ultimo Ingreso": arrayUnion(serverTimestamp())
                });
                console.log(`[AuthContext] New user document created for ${authUserUid} and initial "Ultimo Ingreso" timestamp added.`);
              } else {
                const userData = userDocSnap.data();
                const existingLogins = userData['Ultimo Ingreso'];

                if (Array.isArray(existingLogins)) {
                  console.log('[AuthContext] "Ultimo Ingreso" is an array. Appending new timestamp via arrayUnion.');
                  transaction.update(userDocRef, { "Ultimo Ingreso": arrayUnion(serverTimestamp()) });
                } else {
                  // Field exists but is not an array, or field does not exist on an existing document
                  if (existingLogins !== undefined) { 
                    console.warn(`[AuthContext] Field "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocRef.id}) exists but is not an array. It will be reset to an array with the current timestamp. Current value:`, existingLogins);
                  } else { 
                    console.log(`[AuthContext] Field "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocRef.id}) does not exist. It will be created as an array with the current timestamp.`);
                  }
                  // Step 1: Ensure the field is an empty array (overwrites if wrong type, creates if non-existent)
                  transaction.update(userDocRef, { "Ultimo Ingreso": [] });
                  // Step 2: Add the serverTimestamp to the now-guaranteed empty array
                  transaction.update(userDocRef, { "Ultimo Ingreso": arrayUnion(serverTimestamp()) });
                }
                console.log(`[AuthContext] "Ultimo Ingreso" (via transaction) updated for user: ${authUserUid}, Document ID: ${userDocRef.id}`);
              }
            });
            console.log(`[AuthContext] Transaction to update "Ultimo Ingreso" for ${authUserUid} committed successfully.`);
          } catch (firestoreError) {
            const fsError = firestoreError as FirestoreError;
            console.error('[AuthContext] Error executing transaction for "Ultimo Ingreso":', fsError);
            if (fsError.message.includes("serverTimestamp() is not currently supported inside arrays")) {
                 console.warn("------------------------------------------------------------------------------------------");
                 console.warn("DETECCION DE ERROR COMÚN DE FIREBASE:");
                 console.warn("El error 'serverTimestamp() is not currently supported inside arrays' significa que estás intentando usar serverTimestamp() directamente dentro de un array literal en una operación set() o update().");
                 console.warn("La forma correcta de agregar un serverTimestamp a un array es usar arrayUnion(serverTimestamp()) sobre un campo que ya es un array (o que se creará como tal).");
                 console.warn("Si el campo necesita ser inicializado o corregido de un tipo incorrecto, primero establécelo como un array vacío ([]) y LUEGO usa arrayUnion(serverTimestamp()).");
                 console.warn("El código actual intenta hacer esto. Si el error persiste, revisa cuidadosamente la lógica de la transacción y el estado del documento en Firestore.");
                 console.warn("------------------------------------------------------------------------------------------");
            }
          }
        } else {
          console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. No se actualizó "Ultimo Ingreso". Verifica que el documento exista y que el campo 'userID' contenga el UID correcto.`);
          // Consider creating the document here if that's the desired logic for new users logging in for the first time
          // who might not have a 'Usuarios' document yet.
          const newUserDocRef = doc(db, 'Usuarios', authUserUid); // Or generate a new ID if preferred
          try {
            console.log(`[AuthContext] Attempting to create new document for user ${authUserUid} as it was not found.`);
            await setDoc(newUserDocRef, {
                userID: authUserUid,
                Nombre: "Usuario Nuevo (Actualizar Nombre)", // Placeholder, consider how to get actual name
                "Ultimo Ingreso": [serverTimestamp()] // This might hit the "not supported inside arrays" error on direct set.
                                                      // Safer: "Ultimo Ingreso": [] then update with arrayUnion in a separate step or transaction if needed.
                                                      // For simplicity here, trying direct set. If it fails, a 2-step is needed.
            });
            console.log(`[AuthContext] New document created for ${authUserUid} with initial login timestamp.`);
          } catch (newUserError) {
             console.error(`[AuthContext] Error creating new user document for ${authUserUid}:`, newUserError);
             if ((newUserError as FirestoreError).message.includes("serverTimestamp() is not currently supported inside arrays")) {
                console.warn(`[AuthContext] Creating new user doc with [serverTimestamp()] failed. Retrying with 2-step init for user ${authUserUid}.`);
                await setDoc(newUserDocRef, { userID: authUserUid, Nombre: "Usuario Nuevo (Actualizar Nombre)", "Ultimo Ingreso": [] });
                await updateDoc(newUserDocRef, { "Ultimo Ingreso": arrayUnion(serverTimestamp()) });
                console.log(`[AuthContext] New user document for ${authUserUid} created with 2-step 'Ultimo Ingreso' init.`);
             }
          }
        }
      } else {
        console.warn("[AuthContext] userCredential.user is null after successful login. This should not happen.");
      }

      router.push('/');
    } catch (error) {
      console.error("Login failed in AuthContext:", error);
      // Propagate the error so LoginForm can handle it (e.g., show toast)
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
