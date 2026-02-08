
"use client";

import type { User } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  signOut, 
  type User as FirebaseUser,
  setPersistence, // Importar setPersistence
  browserSessionPersistence // Importar browserSessionPersistence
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
    const q = query(collection(db, "Usuarios"), where("userID", "==", firebaseUser.uid));
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      const userDoc = querySnapshot.docs[0].data();
      return {
        id: firebaseUser.uid,
        email: firebaseUser.email!,
        name: userDoc.Nombre || firebaseUser.email!
      };
    }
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
      // Establecer la persistencia de la sesión a 'SESSION'
      // Esto significa que el usuario se deslogueará cuando cierre la pestaña/navegador.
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

        // Fetch user data including name
        const userData = await fetchUserAppData(userCredential.user);
        setUser(userData);

        const usersCollectionRef = collection(db, 'Usuarios');
        const q = query(usersCollectionRef, where("userID", "==", authUserUid));
        console.log(`[AuthContext] Querying 'Usuarios' collection for document where 'userID' == '${authUserUid}'`);
        
        const querySnapshot = await getDocs(q);

        await runTransaction(db, async (transaction) => {
          let userDocRef;
          let userDocSnap;
          let userDocId = '';

          if (!querySnapshot.empty) {
            userDocRef = querySnapshot.docs[0].ref;
            userDocId = querySnapshot.docs[0].id;
            console.log(`[AuthContext] User document found in Firestore, ID: ${userDocId}. Attempting to update "Ultimo Ingreso" map via transaction...`);
            userDocSnap = await transaction.get(userDocRef);
          } else {
            console.warn(`[AuthContext] No document found in 'Usuarios' with 'userID' == ${authUserUid}. A new document will be created.`);
            // Si no se encuentra, crearemos una referencia para un nuevo documento.
            // Firestore generará un ID único para el nuevo documento.
            userDocRef = doc(collection(db, 'Usuarios')); 
            userDocId = userDocRef.id; // ID generado localmente antes de la creación
            // No hay userDocSnap aquí porque el documento no existe todavía
          }

          if (userDocSnap && userDocSnap.exists()) {
            const currentData = userDocSnap.data();
            let ultimoIngresoMap = currentData['Ultimo Ingreso'];

            if (typeof ultimoIngresoMap === 'object' && ultimoIngresoMap !== null && !Array.isArray(ultimoIngresoMap)) {
              console.log(`[AuthContext] "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocId}) is a map. Calculating next ID.`);
              const existingKeys = Object.keys(ultimoIngresoMap).filter(k => k.startsWith('id_'));
              const existingIds = existingKeys.map(k => parseInt(k.substring(3), 10)).filter(n => !isNaN(n));
              const nextIdNumber = existingIds.length > 0 ? Math.max(0, ...existingIds) + 1 : 1;
              const newKey = `id_${nextIdNumber}`;
              console.log(`[AuthContext] Appending new entry to "Ultimo Ingreso" with key: ${newKey}.`);
              transaction.update(userDocRef, {
                [`Ultimo Ingreso.${newKey}`]: serverTimestamp()
              });
            } else {
              console.warn(`[AuthContext] "Ultimo Ingreso" for user ${authUserUid} (Doc ID: ${userDocId}) is not a map or does not exist. Initializing as a new map with id_1.`);
              transaction.update(userDocRef, {
                "Ultimo Ingreso": {
                  "id_1": serverTimestamp()
                }
              });
            }
          } else { // El documento no existe, hay que crearlo
            console.log(`[AuthContext] Document for user ${authUserUid} (New ID: ${userDocId}) does not exist. Creating new document with initial "Ultimo Ingreso" map entry.`);
            transaction.set(userDocRef, {
                userID: authUserUid,
                Nombre: email, // Default name to email
                "Ultimo Ingreso": {
                    "id_1": serverTimestamp() 
                }
            });
          }
          console.log(`[AuthContext] Transaction to update/create "Ultimo Ingreso" map for ${authUserUid} (Doc ID: ${userDocId}) prepared.`);
        });
        console.log(`[AuthContext] Transaction to update/create "Ultimo Ingreso" for ${authUserUid} committed successfully.`);
      } else {
        console.warn("[AuthContext] userCredential.user is null after successful login. This should not happen.");
      }
      router.push('/');
    } catch (error) {
      const firebaseError = error as FirestoreError; // Usar FirestoreError para tipado
      console.error("[AuthContext] Login or Firestore update failed:", firebaseError);
      
      if (firebaseError.code === 'invalid-argument' && firebaseError.message.includes('serverTimestamp() is not currently supported inside arrays')) {
        console.warn("------------------------------------------------------------------------------------------");
        console.warn("DETECCION DE ERROR COMÚN DE FIREBASE (DENTRO DE TRANSACCIÓN):");
        console.warn("El error 'serverTimestamp() is not currently supported inside arrays' o 'arrayUnion() called with invalid data' DENTRO DE UNA TRANSACCIÓN al usar arrayUnion() es muy problemático.");
        console.warn("Esto usualmente significa que el campo 'Ultimo Ingreso' en tu base de datos Firestore NO es un array de Timestamps o está en un estado que arrayUnion no puede manejar con serverTimestamp().");
        console.warn("RECOMENDACIÓN URGENTE: Ve a tu consola de Firebase -> Firestore Database -> Colección 'Usuarios' -> Documento afectado (mencionado en el error original).");
        console.warn("VERIFICA el tipo del campo 'Ultimo Ingreso'. Si no es un array de Timestamps (o si no existe), ELIMINA EL CAMPO 'Ultimo Ingreso' de ese documento e intenta iniciar sesión de nuevo.");
        console.warn("La aplicación intentará recrearlo correctamente. Si el problema persiste, considera una estructura de datos diferente o contacta a soporte de Firebase.");
        console.warn("------------------------------------------------------------------------------------------");
      } else if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(firebaseError.code)) {
        // Error de credenciales, ya manejado en LoginForm
      } else {
        // Otro tipo de error no relacionado con credenciales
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
