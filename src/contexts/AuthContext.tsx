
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
              const userDocSnap = await transaction.get(userDocRef); // Re-get within transaction

              if (!userDocSnap.exists()) {
                // This case should ideally not be hit if the outer query found a doc,
                // but as a robust measure:
                console.warn(`[AuthContext] Document for user ${authUserUid} (Doc ID: ${userDocRef.id}) NOT found inside transaction. This is unexpected. Will attempt to create with arrayUnion.`);
                transaction.set(userDocRef, {
                  userID: authUserUid,
                  Nombre: "Usuario Transacción (Actualizar Nombre)", // Placeholder
                  "Ultimo Ingreso": arrayUnion(serverTimestamp()) // Let arrayUnion create it
                });
                console.log(`[AuthContext] New user document CREATED via transaction for ${authUserUid} and 'Ultimo Ingreso' initiated with arrayUnion.`);
              } else {
                const currentData = userDocSnap.data();
                console.log(`[AuthContext] Document ${userDocRef.id} exists. Current 'Ultimo Ingreso' value:`, currentData['Ultimo Ingreso']);
                console.log(`[AuthContext] Type of current 'Ultimo Ingreso':`, typeof currentData['Ultimo Ingreso'], '; IsArray:', Array.isArray(currentData['Ultimo Ingreso']));
                
                // According to Firestore docs, arrayUnion should overwrite the field with an array
                // if it's not an array, or create it if it doesn't exist.
                transaction.update(userDocRef, {
                  "Ultimo Ingreso": arrayUnion(serverTimestamp())
                });
                console.log(`[AuthContext] "Ultimo Ingreso" update (using direct arrayUnion) initiated via transaction for user: ${authUserUid}, Document ID: ${userDocRef.id}`);
              }
            });
            console.log(`[AuthContext] Transaction to update "Ultimo Ingreso" for ${authUserUid} (Doc ID: ${userDocRef.id}) committed successfully.`);
          } catch (firestoreError) {
            const fsError = firestoreError as FirestoreError;
            console.error(`[AuthContext] Error executing transaction for "Ultimo Ingreso" (Doc ID: ${userDocRef.id}):`, fsError);
            if (fsError.code === 'invalid-argument' && fsError.message.includes('serverTimestamp() is not currently supported inside arrays')) {
                 console.warn("------------------------------------------------------------------------------------------");
                 console.warn("DETECCION DE ERROR COMÚN DE FIREBASE (DENTRO DE TRANSACCIÓN):");
                 console.warn("El error 'serverTimestamp() is not currently supported inside arrays' DENTRO DE UNA TRANSACCIÓN al usar arrayUnion() es muy problemático.");
                 console.warn("Esto usualmente significa que el campo 'Ultimo Ingreso' en tu base de datos Firestore NO es un array de Timestamps o está en un estado que arrayUnion no puede manejar con serverTimestamp().");
                 console.warn("RECOMENDACIÓN URGENTE: Ve a tu consola de Firebase -> Firestore Database -> Colección 'Usuarios' -> Documento afectado (mencionado en el error original).");
                 console.warn("VERIFICA el tipo del campo 'Ultimo Ingreso'. Si no es un array de Timestamps (o si no existe), ELIMINA EL CAMPO 'Ultimo Ingreso' de ese documento e intenta iniciar sesión de nuevo.");
                 console.warn("La aplicación intentará recrearlo correctamente. Si el problema persiste, considera una estructura de datos diferente o contacta a soporte de Firebase.");
                 console.warn("------------------------------------------------------------------------------------------");
            }
          }
        } else {
          console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con el campo 'userID' igual a: ${authUserUid}. Intentando crear nuevo documento...`);
          const newUserDocRef = doc(collection(db, 'Usuarios')); // Firestore generará un ID único
          try {
            console.log(`[AuthContext] Attempting to create new document for user ${authUserUid} as it was not found (ID: ${newUserDocRef.id}).`);
            await setDoc(newUserDocRef, {
                userID: authUserUid,
                Nombre: "Usuario Nuevo (Actualizar Nombre)", // Placeholder
                "Ultimo Ingreso": [serverTimestamp()] // Intento directo, puede fallar si las reglas son muy estrictas o hay problemas con esta sintaxis
            });
            console.log(`[AuthContext] New document created for ${authUserUid} (ID: ${newUserDocRef.id}) with initial login timestamp (direct array method).`);
          } catch (newUserError) {
             const fsNewUserError = newUserError as FirestoreError;
             console.error(`[AuthContext] Error creating new user document for ${authUserUid} (ID: ${newUserDocRef.id}):`, fsNewUserError);
             if (fsNewUserError.message.includes("serverTimestamp() is not currently supported inside arrays")) {
                console.warn(`[AuthContext] Creating new user doc (ID: ${newUserDocRef.id}) with [serverTimestamp()] failed. Retrying with 2-step init for user ${authUserUid}.`);
                // Fallback a 2-step para nuevo documento si el array directo falla
                await setDoc(newUserDocRef, { userID: authUserUid, Nombre: "Usuario Nuevo (Actualizar Nombre)", "Ultimo Ingreso": [] });
                await updateDoc(newUserDocRef, { "Ultimo Ingreso": arrayUnion(serverTimestamp()) });
                console.log(`[AuthContext] New user document for ${authUserUid} (ID: ${newUserDocRef.id}) created with 2-step 'Ultimo Ingreso' init.`);
             }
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

