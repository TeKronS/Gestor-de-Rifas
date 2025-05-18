
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User as FirebaseUser } from 'firebase/auth';
import { app, db } from '@/lib/firebase'; 
import { doc, updateDoc, arrayUnion, serverTimestamp, collection, query, where, getDocs, runTransaction, getDoc, setDoc, type FirestoreError, deleteField } from 'firebase/firestore';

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

        await runTransaction(db, async (transaction) => {
          if (!querySnapshot.empty) {
            const userDocRef = querySnapshot.docs[0].ref;
            const userDocId = querySnapshot.docs[0].id;
            console.log(`[AuthContext] User document found in Firestore, ID: ${userDocId}. Attempting to update "Ultimo Ingreso" map via transaction...`);
            
            const userDocSnap = await transaction.get(userDocRef);
            if (!userDocSnap.exists()) {
              // Esto no debería suceder si la query externa lo encontró, pero es una salvaguarda.
              console.warn(`[AuthContext] Document ${userDocId} NOT found inside transaction. Creating new document for ${authUserUid}.`);
              transaction.set(userDocRef, { // Usar userDocRef que ya tiene el ID correcto de la query
                userID: authUserUid,
                Nombre: "Usuario (Creado en TX)", 
                "Ultimo Ingreso": { "id_1": serverTimestamp() } 
              });
              console.log(`[AuthContext] New user document CREATED and "Ultimo Ingreso" map initialized via transaction for ${authUserUid}.`);
              return;
            }

            const currentData = userDocSnap.data();
            let ultimoIngresoMap = currentData['Ultimo Ingreso'];

            // Verificar si "Ultimo Ingreso" es un mapa. Si no, o no existe, se inicializa.
            if (typeof ultimoIngresoMap !== 'object' || ultimoIngresoMap === null || Array.isArray(ultimoIngresoMap)) {
              console.warn(`[AuthContext] "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocId}) is not a map or does not exist. Initializing as a new map with id_1.`);
              transaction.update(userDocRef, {
                "Ultimo Ingreso": {
                  "id_1": serverTimestamp()
                }
              });
            } else {
              // "Ultimo Ingreso" es un mapa, calcular el siguiente ID
              const existingKeys = Object.keys(ultimoIngresoMap).filter(k => k.startsWith('id_'));
              const existingIds = existingKeys.map(k => parseInt(k.substring(3), 10)).filter(n => !isNaN(n));
              const nextIdNumber = existingIds.length > 0 ? Math.max(0, ...existingIds) + 1 : 1; // Math.max(0, ...) para evitar -Infinity si el array está vacío
              const newKey = `id_${nextIdNumber}`;

              console.log(`[AuthContext] "Ultimo Ingreso" is a map. Appending new entry with key: ${newKey}.`);
              // Usar dot notation para agregar/actualizar un campo dentro del mapa
              // Esto crea el campo si no existe dentro del mapa 'Ultimo Ingreso'
              transaction.update(userDocRef, {
                [`Ultimo Ingreso.${newKey}`]: serverTimestamp()
              });
            }
            console.log(`[AuthContext] Transaction to update "Ultimo Ingreso" map for ${authUserUid} (Doc ID: ${userDocId}) prepared.`);

          } else {
            // El documento del usuario no existe, crearlo.
            console.warn(`[AuthContext] No se encontró un documento en 'Usuarios' con 'userID' == ${authUserUid}. Creando nuevo documento (dentro de transacción)...`);
            const newUserDocRef = doc(collection(db, 'Usuarios')); // Firestore generará un ID único para el nuevo documento
            transaction.set(newUserDocRef, {
                userID: authUserUid,
                Nombre: "Usuario Nuevo (Actualizar Nombre)", 
                "Ultimo Ingreso": {
                    "id_1": serverTimestamp() // Primera entrada para el nuevo usuario
                }
            });
            console.log(`[AuthContext] New document for ${authUserUid} (ID: ${newUserDocRef.id}) will be created with initial "Ultimo Ingreso" map entry.`);
          }
        });
        console.log(`[AuthContext] Transaction to update/create "Ultimo Ingreso" for ${authUserUid} committed successfully.`);

      } else {
        console.warn("[AuthContext] userCredential.user is null after successful login. This should not happen.");
      }
      router.push('/');
    } catch (error) {
      const firebaseError = error as FirebaseError;
      console.error("[AuthContext] Login or Firestore update failed:", firebaseError);
      // Manejo de errores de login (credenciales, etc.)
      let errorMessage = "Ocurrió un problema al intentar iniciar sesión o actualizar datos. Por favor, inténtelo de nuevo.";
      if (firebaseError.code) {
        switch (firebaseError.code) {
            case 'auth/invalid-credential':
            case 'auth/user-not-found':
            case 'auth/wrong-password':
                errorMessage = "El email o la contraseña son incorrectos. Por favor, verifique sus credenciales.";
                break;
            // Aquí puedes añadir más casos de errores específicos de Firebase Auth si lo necesitas
        }
      }
      // Se podría lanzar el error original para que LoginForm lo maneje si tiene un try/catch
      // O manejarlo aquí con un toast, pero LoginForm ya tiene un toast para errores de login.
      // Por ahora, solo se loguea el error de Firestore si ocurre dentro de la transacción y no es un error de login.
      if (!['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(firebaseError.code)) {
        // Error específico de Firestore durante la transacción.
        console.error(`[AuthContext] Error específico de Firestore durante la transacción: ${firebaseError.message}`);
      }
      throw firebaseError; // Relanzar para que LoginForm lo capture y muestre toast de credenciales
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
