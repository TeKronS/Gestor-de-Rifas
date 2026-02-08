'use client';

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore'
import { firebaseConfig } from './config';

// IMPORTANT: DO NOT MODIFY THIS FUNCTION
export function initializeFirebase() {
  if (getApps().length) {
    return getSdks(getApp());
  }

  try {
    // This will work in a Firebase Hosting environment where config is auto-injected.
    const firebaseApp = initializeApp();
    return getSdks(firebaseApp);
  } catch (e) {
    // If auto-init fails (e.g., in local dev), fall back to the config file.
    // The config file is populated from environment variables.
    console.warn("Automatic Firebase initialization failed, falling back to local config from environment variables.", e);
    if (firebaseConfig.projectId) {
      const firebaseApp = initializeApp(firebaseConfig as any);
      return getSdks(firebaseApp);
    } else {
      console.error("Firebase project ID and other configuration are missing. Ensure your .env.local file is set up correctly.");
      throw new Error("Firebase configuration is missing.");
    }
  }
}

export function getSdks(firebaseApp: FirebaseApp) {
  return {
    firebaseApp,
    auth: getAuth(firebaseApp),
    firestore: getFirestore(firebaseApp)
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
