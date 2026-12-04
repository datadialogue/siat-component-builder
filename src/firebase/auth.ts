import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { getFirebaseServices } from './config';
import type { UserProfile } from './types';

function toProfile(u: User): UserProfile {
  return {
    uid: u.uid,
    email: (u.email || '').toLowerCase(),
    displayName: u.displayName || u.email || 'Editor',
    photoURL: u.photoURL || null,
  };
}

async function syncUserDoc(profile: UserProfile): Promise<void> {
  const svc = getFirebaseServices();
  if (!svc) return;
  try {
    await setDoc(
      doc(svc.db, 'users', profile.uid),
      {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        photoURL: profile.photoURL,
        lastSeenAt: Date.now(),
      },
      { merge: true },
    );
  } catch {
    /* non-fatal */
  }
}

export async function signInWithGoogle(): Promise<UserProfile | null> {
  const svc = getFirebaseServices();
  if (!svc) {
    throw new Error('Firebase is not configured. Run "npm run firebase:setup" or set VITE_FIREBASE_* variables.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await signInWithPopup(svc.auth, provider);
    const profile = toProfile(res.user);
    await syncUserDoc(profile);
    return profile;
  } catch (err: any) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(svc.auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  const svc = getFirebaseServices();
  if (!svc) return;
  await signOut(svc.auth);
}

export function subscribeAuth(cb: (user: UserProfile | null) => void): () => void {
  const svc = getFirebaseServices();
  if (!svc) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(svc.auth, (u) => {
    if (!u) {
      cb(null);
      return;
    }
    const profile = toProfile(u);
    void syncUserDoc(profile);
    cb(profile);
  });
}
