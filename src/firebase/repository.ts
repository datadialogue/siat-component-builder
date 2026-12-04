import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseServices } from './config';
import type {
  CloudComponent,
  ComponentRevision,
  PublishedComponent,
  Team,
  UserProfile,
  WorkspaceRef,
} from './types';
import type { Common, Doc } from '../lib/types';

function requireDb() {
  const svc = getFirebaseServices();
  if (!svc) throw new Error('Firebase is not configured.');
  return svc.db;
}

/** Normalize emails for case-insensitive matching in Firestore rules and queries. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Firestore rejects `undefined` values anywhere in nested objects. Strip them safely. */
export function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/* ==================== TEAMS ==================== */

export function subscribeTeams(
  user: UserProfile,
  onData: (teams: Team[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const q = query(collection(db, 'teams'), where('memberEmails', 'array-contains', normalizeEmail(user.email)));
  return onSnapshot(
    q,
    (snap) => {
      const teams: Team[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      // Automatically bind this user's uid to any team they were invited to by email.
      for (const team of teams) {
        if (!team.memberUids?.includes(user.uid)) {
          void updateDoc(doc(db, 'teams', team.id), { memberUids: arrayUnion(user.uid) }).catch(() => {});
        }
      }
      onData(teams);
    },
    (err) => onError?.(err),
  );
}

export async function createTeam(user: UserProfile, name: string, inviteEmails: string[] = []): Promise<Team> {
  const db = requireDb();
  const ref = doc(collection(db, 'teams'));
  const now = Date.now();
  const emails = Array.from(
    new Set([normalizeEmail(user.email), ...inviteEmails.map(normalizeEmail).filter((e) => e.includes('@'))]),
  );
  const team: Team = {
    id: ref.id,
    name: name.trim(),
    ownerId: user.uid,
    ownerEmail: normalizeEmail(user.email),
    memberEmails: emails,
    memberUids: [user.uid],
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(ref, stripUndefined(team));
  return team;
}

export async function addTeamMember(teamId: string, email: string): Promise<void> {
  const db = requireDb();
  const norm = normalizeEmail(email);
  if (!norm || !norm.includes('@')) throw new Error('Enter a valid email address.');
  await updateDoc(doc(db, 'teams', teamId), {
    memberEmails: arrayUnion(norm),
    updatedAt: Date.now(),
  });
}

export async function removeTeamMember(teamId: string, email: string): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'teams', teamId), {
    memberEmails: arrayRemove(normalizeEmail(email)),
    updatedAt: Date.now(),
  });
}

export async function renameTeam(teamId: string, name: string): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'teams', teamId), {
    name: name.trim(),
    updatedAt: Date.now(),
  });
}

export async function deleteTeam(teamId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'teams', teamId));
}

/* ==================== PERSISTENT COMPONENTS ==================== */

export function subscribeComponents(
  user: UserProfile,
  workspace: WorkspaceRef,
  onData: (items: CloudComponent[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const col = collection(db, 'components');
  const q =
    workspace.kind === 'personal'
      ? query(
          col,
          where('workspaceKind', '==', 'personal'),
          where('ownerId', '==', user.uid),
          orderBy('updatedAt', 'desc'),
        )
      : query(
          col,
          where('workspaceKind', '==', 'team'),
          where('workspaceId', '==', workspace.teamId),
          orderBy('updatedAt', 'desc'),
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudComponent, 'id'>) }));
      onData(list);
    },
    (err) => onError?.(err),
  );
}

export interface SaveComponentInput {
  id?: string;
  name: string;
  location: string;
  tags: string[];
  doc: Doc;
  globals?: Common;
  note?: string;
  existing?: CloudComponent | null;
}

export async function saveCloudComponent(
  user: UserProfile,
  workspace: WorkspaceRef,
  input: SaveComponentInput,
): Promise<CloudComponent> {
  const db = requireDb();
  const now = Date.now();
  const ref = input.id ? doc(db, 'components', input.id) : doc(collection(db, 'components'));
  const prevVersion = input.existing?.version ?? 0;
  const nextVersion = prevVersion + 1;
  const cleanName = input.name.trim() || input.doc.name || input.doc.component;
  const cleanDoc: Doc = { ...input.doc, name: cleanName };

  const item: CloudComponent = {
    id: ref.id,
    workspaceKind: workspace.kind,
    workspaceId: workspace.kind === 'personal' ? 'personal' : workspace.teamId,
    ownerId: input.existing?.ownerId ?? user.uid,
    ownerEmail: input.existing?.ownerEmail ?? normalizeEmail(user.email),
    name: cleanName,
    baseComponent: cleanDoc.component,
    location: input.location.trim(),
    tags: input.tags.map((t) => t.trim()).filter(Boolean),
    doc: cleanDoc,
    globals: input.globals,
    version: nextVersion,
    publishedVersion: input.existing?.publishedVersion ?? null,
    publishedAt: input.existing?.publishedAt ?? null,
    publishedBy: input.existing?.publishedBy,
    createdAt: input.existing?.createdAt ?? now,
    updatedAt: now,
    updatedBy: normalizeEmail(user.email),
    updatedByName: user.displayName,
  };

  await setDoc(ref, stripUndefined(item));

  // Save a revision entry so editors can track updates and restore older content.
  const revRef = doc(db, 'components', ref.id, 'revisions', `v${nextVersion}`);
  const rev: ComponentRevision = {
    id: revRef.id,
    version: nextVersion,
    name: cleanName,
    note: input.note?.trim() || (prevVersion === 0 ? 'Initial save' : `Saved v${nextVersion}`),
    doc: cleanDoc,
    globals: input.globals,
    published: false,
    createdAt: now,
    createdBy: normalizeEmail(user.email),
    createdByName: user.displayName,
  };
  await setDoc(revRef, stripUndefined(rev));

  return item;
}

export async function deleteCloudComponent(componentId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'components', componentId));
  // Best-effort cleanup of public published snapshot
  await deleteDoc(doc(db, 'published', componentId)).catch(() => {});
}

export async function listComponentRevisions(componentId: string, max = 25): Promise<ComponentRevision[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'components', componentId, 'revisions'),
    orderBy('version', 'desc'),
    limit(max),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ComponentRevision, 'id'>) }));
}

/* ==================== PUBLISH / PUSH LIVE ==================== */

export async function publishCloudComponent(
  user: UserProfile,
  component: CloudComponent,
  html: string,
  note?: string,
): Promise<CloudComponent> {
  const db = requireDb();
  const now = Date.now();

  const pub: PublishedComponent = {
    id: component.id,
    name: component.name,
    baseComponent: component.baseComponent,
    location: component.location,
    workspaceId: component.workspaceId,
    workspaceKind: component.workspaceKind,
    ownerId: component.ownerId,
    version: component.version,
    html,
    updatedAt: now,
    updatedBy: normalizeEmail(user.email),
  };

  // Write publicly readable snapshot for Live Embeds
  await setDoc(doc(db, 'published', component.id), stripUndefined(pub));

  // Mark component metadata as published at this version
  const updated: CloudComponent = {
    ...component,
    publishedVersion: component.version,
    publishedAt: now,
    publishedBy: normalizeEmail(user.email),
    updatedAt: now,
    updatedBy: normalizeEmail(user.email),
    updatedByName: user.displayName,
  };
  await setDoc(doc(db, 'components', component.id), stripUndefined(updated));

  // Mark this revision as published
  const revRef = doc(db, 'components', component.id, 'revisions', `v${component.version}`);
  await setDoc(
    revRef,
    stripUndefined({
      id: revRef.id,
      version: component.version,
      name: component.name,
      note: note?.trim() || `Pushed v${component.version}`,
      doc: component.doc,
      globals: component.globals,
      published: true,
      createdAt: now,
      createdBy: normalizeEmail(user.email),
      createdByName: user.displayName,
    }),
    { merge: true },
  );

  return updated;
}
