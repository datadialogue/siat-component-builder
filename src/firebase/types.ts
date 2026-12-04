import type { Common, Doc } from '../lib/types';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
}

export interface Team {
  id: string;
  name: string;
  ownerId: string;
  ownerEmail: string;
  /** Lowercased emails allowed to read/write this team's components. */
  memberEmails: string[];
  /** UIDs of members who have signed in. */
  memberUids: string[];
  createdAt: number;
  updatedAt: number;
}

export type WorkspaceRef =
  | { kind: 'personal' }
  | { kind: 'team'; teamId: string; teamName: string };

/**
 * A persistent, reusable component instance stored in Firestore (or local storage when offline).
 * Users can create many instances of the same base component (e.g. multiple Hero banners or Card Grids)
 * with different data, locations, and publish history.
 */
export interface CloudComponent {
  id: string;
  /** 'personal' or teamId */
  workspaceId: string;
  workspaceKind: 'personal' | 'team';
  ownerId: string;
  ownerEmail: string;
  /** Instance name, e.g. "Homepage Hero" or "Undergrad Program Cards" */
  name: string;
  /** Base component id from registry, e.g. "hero", "card-grid" */
  baseComponent: string;
  /** Where this component is used on the site, e.g. "/siat/undergraduate" */
  location: string;
  /** Optional tags for filtering */
  tags: string[];
  /** Full builder document */
  doc: Doc;
  /** Global settings snapshot */
  globals?: Common;
  /** Monotonically increasing save revision */
  version: number;
  /** Last pushed/published revision, or null if never pushed */
  publishedVersion: number | null;
  publishedAt: number | null;
  publishedBy?: string;
  createdAt: number;
  updatedAt: number;
  updatedBy: string;
  updatedByName: string;
}

export interface ComponentRevision {
  id: string;
  version: number;
  name: string;
  note: string;
  doc: Doc;
  globals?: Common;
  published: boolean;
  createdAt: number;
  createdBy: string;
  createdByName: string;
}

export interface PublishedComponent {
  id: string;
  name: string;
  baseComponent: string;
  location: string;
  workspaceId: string;
  workspaceKind: 'personal' | 'team';
  ownerId: string;
  version: number;
  html: string;
  updatedAt: number;
  updatedBy: string;
}

export interface CloudPage {
  id: string;
  workspaceId: string;
  workspaceKind: 'personal' | 'team';
  ownerId: string;
  name: string;
  sections: Doc[];
  updatedAt: number;
  updatedBy: string;
}
