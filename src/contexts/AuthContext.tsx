
"use client";

import type { User, CreateUserFormData } from '@/types';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useEffect } from 'react';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  signOut, 
  type User as FirebaseUser,
  setPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
} from 'firebase/auth';
import { initializeApp } from 'firebase/app';
import { app, db, firebaseConfig } from '@/lib/firebase'; 
import { doc, serverTimestamp, collection, setDoc, getDoc, addDoc } from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

interface AuthContextType {
  user: User | null;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
  createEmployee: (data: CreateUserFormData) => Promise<void>;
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

  const fetchUserAppData = async (firebaseUser: FirebaseUser): Promise<User> => {
    const userDocRef = doc(db, "Usuarios", firebaseUser.uid);
    
    try {
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const userDoc = userDocSnap.data();
        return {
          id: firebaseUser.uid,
          email: firebaseUser.email!,
          name: userDoc.Nombre || userDoc.name || firebaseUser.email!,
          cedula: userDoc.Cedula,
          role: userDoc.Rol === 'admin' ? 'admin' : 'employee',
        };
      } else {
         // This case might happen if user record exists in Auth but not Firestore.
         // This could be due to a partial sign-up or data deletion.
         // Secure default is to treat them as a non-privileged user.
         console.warn(`User document for UID ${firebaseUser.uid} not found in Firestore. Defaulting to 'employee' role.`);
         return { id: firebaseUser.uid, email: firebaseUser.email!, role: 'employee' };
      }
    } catch (error) {
       // This will be triggered if security rules deny the read.
       // The error is now re-thrown as a FirestorePermissionError
       const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'get',
       });
       errorEmitter.emit('permission-error', permissionError);
       console.error(`Permission denied fetching user document for ${firebaseUser.uid}. Defaulting to 'employee' role. Error:`, error);
       // Secure default is to treat them as a non-privileged user.
       return { id: firebaseUser.uid, email: firebaseUser.email!, role: 'employee' };
    }
  };


  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setIsLoading(true);
      if (firebaseUser) {
        const userData = await fetchUserAppData(firebaseUser);
        setUser(userData);
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [auth]);

  const login = async (email: string, password?: string): Promise<void> => {
    try {
      await setPersistence(auth, browserSessionPersistence);
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password || ''
      );
      
      const firebaseUser = userCredential.user;

      if (firebaseUser) {
        // Fetch app-specific user data to get name and role for auditing
        const appUser = await fetchUserAppData(firebaseUser);

        // Log the login action to the audit trail
        const auditPayload = {
            action: 'user_login',
            userId: appUser.id,
            userName: appUser.name || appUser.email,
            userRole: appUser.role,
            timestamp: serverTimestamp(),
            details: {
                loginEmail: email
            }
        };

        // Fire-and-forget the audit log. A failed log shouldn't block login.
        addDoc(collection(db, "Auditoria"), auditPayload).catch(err => {
            console.error("Failed to write login audit log:", err);
        });
      }
      
      router.push('/');

    } catch (error) {
      const firebaseError = error as any; // Cast to any to access .code
      console.error("[AuthContext] Login failed:", firebaseError);
      throw firebaseError; 
    }
  };

  const logout = async (): Promise<void> => {
    // Log the logout action before signing out
    if (user) {
        const auditPayload = {
            action: 'user_logout',
            userId: user.id,
            userName: user.name || user.email,
            userRole: user.role,
            timestamp: serverTimestamp(),
            details: {
                logoutEmail: user.email
            }
        };
        // Fire-and-forget. A failed log shouldn't block logout.
        addDoc(collection(db, "Auditoria"), auditPayload).catch(err => {
            console.error("Failed to write logout audit log:", err);
        });
    }
    
    await signOut(auth);
    router.push('/'); 
  };
  
  const createEmployee = async (data: CreateUserFormData): Promise<void> => {
    if (!user || user.role !== 'admin') {
      throw new Error("Solo los administradores pueden crear nuevos usuarios.");
    }
    const secondaryAppName = `secondary-auth-${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, data.email, data.password);
      const newFirebaseUser = userCredential.user;

      if (!newFirebaseUser) {
        throw new Error("No se pudo crear el usuario en Firebase Authentication.");
      }

      const userDocRef = doc(db, "Usuarios", newFirebaseUser.uid);
      
      const newUserDocData = {
        Nombre: data.name,
        Cedula: data.cedula,
        Email: data.email,
        Rol: 'employee',
        FechaCreacion: serverTimestamp(),
        CreadoPor: {
          adminId: user.id,
          adminEmail: user.email,
          timestamp: new Date()
        }
      };

      await setDoc(userDocRef, newUserDocData)
        .catch(async (serverError) => {
            const permissionError = new FirestorePermissionError({
                path: userDocRef.path,
                operation: 'create',
                requestResourceData: newUserDocData,
            });
            errorEmitter.emit('permission-error', permissionError);
            throw serverError;
        });

      // Log the creation action to the audit trail
      const auditPayload = {
          action: 'create_employee',
          userId: user.id,
          userName: user.name || user.email,
          userRole: user.role,
          timestamp: serverTimestamp(),
          details: {
              newEmployeeId: newFirebaseUser.uid,
              newEmployeeEmail: data.email,
              newEmployeeName: data.name,
              newEmployeeCedula: data.cedula
          }
      };
      await addDoc(collection(db, "Auditoria"), auditPayload);
      
      await signOut(secondaryAuth);
      
    } catch (error) {
      await signOut(secondaryAuth); 
      console.error("Error creating employee:", error);
      throw error; 
    }
  };


  return (
    <AuthContext.Provider value={{ user, login, logout, createEmployee, isLoading }}>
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
