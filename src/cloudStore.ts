import { create } from 'zustand';
import { isFirebaseConfigured, firebaseConfig } from './firebase/config';
import { signInWithGoogle, signOutUser, subscribeAuth } from './firebase/auth';
import {
  addTeamMember as repoAddTeamMember,
  createTeam as repoCreateTeam,
  deleteCloudComponent,
  deleteTeam as repoDeleteTeam,
  listComponentRevisions,
  publishCloudComponent,
  removeTeamMember as repoRemoveTeamMember,
  renameTeam as repoRenameTeam,
  saveCloudComponent,
  subscribeComponents,
  subscribeTeams,
} from './firebase/repository';
import type {
  CloudComponent,
  ComponentRevision,
  Team,
  UserProfile,
  WorkspaceRef,
} from './firebase/types';
import { hydrate, newDoc, useStore } from './store';
import { renderDoc } from './export/render';
import { newInstanceId } from './export/state';
import { uid } from './lib/path';

const LS_LOCAL_COMPONENTS = 'sfub:instances:v2';
const LS_LEGACY_SAVED = 'sfub:saved:v1';
const LS_LOCAL_REVS = 'sfub:revisions:v2';
const LS_WORKSPACE = 'sfub:workspace-ref:v1';

function readLocalComponents(): CloudComponent[] {
  try {
    const raw = localStorage.getItem(LS_LOCAL_COMPONENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    // Migrate legacy v1 saved items once
    const legacy = JSON.parse(localStorage.getItem(LS_LEGACY_SAVED) || '[]');
    if (Array.isArray(legacy) && legacy.length) {
      const migrated: CloudComponent[] = legacy.map((it: any) => ({
        id: it.id || uid(),
        workspaceId: 'personal',
        workspaceKind: 'personal',
        ownerId: 'local',
        ownerEmail: '',
        name: it.name || it.doc?.name || it.doc?.component || 'Component',
        baseComponent: it.doc?.component || 'hero',
        location: '',
        tags: [],
        doc: hydrate(it.doc),
        version: 1,
        publishedVersion: null,
        publishedAt: null,
        createdAt: it.updated || Date.now(),
        updatedAt: it.updated || Date.now(),
        updatedBy: 'local',
        updatedByName: 'Local browser',
      }));
      localStorage.setItem(LS_LOCAL_COMPONENTS, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    /* ignore */
  }
  return [];
}

function writeLocalComponents(items: CloudComponent[]): void {
  try {
    localStorage.setItem(LS_LOCAL_COMPONENTS, JSON.stringify(items));
  } catch {
    /* quota or private mode */
  }
}

function readLocalRevisions(id: string): ComponentRevision[] {
  try {
    const all = JSON.parse(localStorage.getItem(LS_LOCAL_REVS) || '{}');
    return Array.isArray(all[id]) ? all[id] : [];
  } catch {
    return [];
  }
}

function appendLocalRevision(id: string, rev: ComponentRevision): void {
  try {
    const all = JSON.parse(localStorage.getItem(LS_LOCAL_REVS) || '{}');
    const prev: ComponentRevision[] = Array.isArray(all[id]) ? all[id] : [];
    all[id] = [rev, ...prev.filter((r) => r.version !== rev.version)].slice(0, 25);
    localStorage.setItem(LS_LOCAL_REVS, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

function readSavedWorkspace(): WorkspaceRef {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_WORKSPACE) || 'null');
    if (raw?.kind === 'team' && raw.teamId && raw.teamName) return raw;
  } catch {
    /* ignore */
  }
  return { kind: 'personal' };
}

export interface SaveOptions {
  name?: string;
  location?: string;
  tags?: string[];
  asNew?: boolean;
  note?: string;
}

interface CloudState {
  firebaseConfigured: boolean;
  projectId: string;
  authLoading: boolean;
  user: UserProfile | null;
  teams: Team[];
  workspace: WorkspaceRef;
  components: CloudComponent[];
  componentsLoading: boolean;
  activeComponentId: string | null;
  activeLocation: string;
  activeTags: string[];
  dirty: boolean;
  saving: boolean;
  publishing: boolean;
  revisions: ComponentRevision[];
  revisionsLoading: boolean;
  error: string | null;
  announcement: string;
  teamDialogOpen: boolean;
  saveDialogOpen: boolean;

  init: () => () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  setWorkspace: (ws: WorkspaceRef) => void;
  setActiveMeta: (patch: { location?: string; tags?: string[] }) => void;
  setTeamDialogOpen: (open: boolean) => void;
  setSaveDialogOpen: (open: boolean) => void;
  clearError: () => void;
  announce: (msg: string) => void;

  openComponent: (item: CloudComponent) => void;
  startNewInstance: (baseComponentId: string, opts?: { name?: string; location?: string }) => void;
  saveActive: (opts?: SaveOptions) => Promise<CloudComponent | null>;
  duplicateComponent: (item: CloudComponent) => Promise<CloudComponent | null>;
  deleteComponent: (id: string) => Promise<void>;
  publishActive: (note?: string) => Promise<CloudComponent | null>;
  loadRevisions: (componentId: string) => Promise<void>;
  restoreRevision: (rev: ComponentRevision) => void;

  createTeam: (name: string, inviteEmails?: string[]) => Promise<Team | null>;
  addTeamMember: (teamId: string, email: string) => Promise<void>;
  removeTeamMember: (teamId: string, email: string) => Promise<void>;
  renameTeam: (teamId: string, name: string) => Promise<void>;
  deleteTeam: (teamId: string) => Promise<void>;
}

let unsubAuth: (() => void) | null = null;
let unsubTeams: (() => void) | null = null;
let unsubComps: (() => void) | null = null;
let unsubDoc: (() => void) | null = null;
let lastLoadedDocRef: unknown = null;

function bindWorkspaceData(user: UserProfile | null, workspace: WorkspaceRef) {
  unsubComps?.();
  unsubComps = null;

  if (!user || !isFirebaseConfigured) {
    useCloudStore.setState({
      components: readLocalComponents(),
      componentsLoading: false,
    });
    return;
  }

  useCloudStore.setState({ componentsLoading: true, error: null });
  unsubComps = subscribeComponents(
    user,
    workspace,
    (items) => {
      useCloudStore.setState({ components: items, componentsLoading: false });
    },
    (err) => {
      useCloudStore.setState({
        componentsLoading: false,
        error: `Could not load cloud components: ${err.message}`,
      });
    },
  );
}

export const useCloudStore = create<CloudState>((set, get) => ({
  firebaseConfigured: isFirebaseConfigured,
  projectId: firebaseConfig.projectId,
  authLoading: isFirebaseConfigured,
  user: null,
  teams: [],
  workspace: readSavedWorkspace(),
  components: readLocalComponents(),
  componentsLoading: false,
  activeComponentId: null,
  activeLocation: '',
  activeTags: [],
  dirty: false,
  saving: false,
  publishing: false,
  revisions: [],
  revisionsLoading: false,
  error: null,
  announcement: '',
  teamDialogOpen: false,
  saveDialogOpen: false,

  init: () => {
    unsubAuth?.();
    unsubTeams?.();
    unsubComps?.();
    unsubDoc?.();

    // Watch builder doc changes to track dirty state on the currently opened saved component
    unsubDoc = useStore.subscribe((s) => {
      const cs = get();
      if (cs.activeComponentId && s.doc !== lastLoadedDocRef) {
        if (!cs.dirty) set({ dirty: true });
      }
    });

    if (!isFirebaseConfigured) {
      set({ authLoading: false, components: readLocalComponents() });
      return () => {
        unsubDoc?.();
      };
    }

    unsubAuth = subscribeAuth((user) => {
      unsubTeams?.();
      unsubTeams = null;

      if (!user) {
        set({
          user: null,
          authLoading: false,
          teams: [],
          workspace: { kind: 'personal' },
          activeComponentId: null,
          dirty: false,
        });
        bindWorkspaceData(null, { kind: 'personal' });
        return;
      }

      const ws = get().workspace;
      set({ user, authLoading: false, error: null });
      bindWorkspaceData(user, ws);

      unsubTeams = subscribeTeams(
        user,
        (teams) => {
          const curWs = get().workspace;
          if (curWs.kind === 'team') {
            const match = teams.find((t) => t.id === curWs.teamId);
            if (!match) {
              const fallback: WorkspaceRef = { kind: 'personal' };
              set({ teams, workspace: fallback });
              bindWorkspaceData(user, fallback);
              return;
            }
            if (match.name !== curWs.teamName) {
              set({ teams, workspace: { kind: 'team', teamId: match.id, teamName: match.name } });
              return;
            }
          }
          set({ teams });
        },
        (err) => set({ error: `Could not load teams: ${err.message}` }),
      );
    });

    return () => {
      unsubAuth?.();
      unsubTeams?.();
      unsubComps?.();
      unsubDoc?.();
    };
  },

  announce: (msg) => {
    set({ announcement: '' });
    setTimeout(() => set({ announcement: msg }), 20);
  },

  clearError: () => set({ error: null }),
  setTeamDialogOpen: (open) => set({ teamDialogOpen: open }),
  setSaveDialogOpen: (open) => set({ saveDialogOpen: open }),

  signIn: async () => {
    set({ error: null });
    try {
      const profile = await signInWithGoogle();
      if (profile) get().announce(`Signed in as ${profile.displayName}`);
    } catch (err: any) {
      set({ error: err?.message || 'Sign-in failed.' });
    }
  },

  signOut: async () => {
    set({ error: null });
    try {
      await signOutUser();
      get().announce('Signed out.');
    } catch (err: any) {
      set({ error: err?.message || 'Sign-out failed.' });
    }
  },

  setWorkspace: (workspace) => {
    try {
      localStorage.setItem(LS_WORKSPACE, JSON.stringify(workspace));
    } catch {
      /* ignore */
    }
    set({ workspace, activeComponentId: null, activeLocation: '', activeTags: [], dirty: false, revisions: [] });
    bindWorkspaceData(get().user, workspace);
    get().announce(
      workspace.kind === 'personal' ? 'Switched to Personal workspace' : `Switched to ${workspace.teamName} team workspace`,
    );
  },

  setActiveMeta: (patch) =>
    set((s) => ({
      activeLocation: patch.location !== undefined ? patch.location : s.activeLocation,
      activeTags: patch.tags !== undefined ? patch.tags : s.activeTags,
      dirty: s.activeComponentId ? true : s.dirty,
    })),

  openComponent: (item) => {
    const hydrated = hydrate(item.doc);
    useStore.getState().loadDoc(hydrated, item.id);
    lastLoadedDocRef = useStore.getState().doc;
    set({
      activeComponentId: item.id,
      activeLocation: item.location || '',
      activeTags: item.tags || [],
      dirty: false,
      revisions: [],
      error: null,
    });
    get().announce(`Opened ${item.name}`);
  },

  startNewInstance: (baseComponentId, opts) => {
    const fresh = newDoc(baseComponentId);
    if (opts?.name?.trim()) fresh.name = opts.name.trim();
    useStore.getState().loadDoc(fresh, null);
    lastLoadedDocRef = useStore.getState().doc;
    set({
      activeComponentId: null,
      activeLocation: opts?.location?.trim() || '',
      activeTags: [],
      dirty: false,
      revisions: [],
      error: null,
    });
    get().announce(`Started new ${fresh.name} component`);
  },

  saveActive: async (opts = {}) => {
    const { user, workspace, components, activeComponentId, activeLocation, activeTags } = get();
    const { doc, globals } = useStore.getState();
    const existing = !opts.asNew && activeComponentId
      ? components.find((c) => c.id === activeComponentId) ?? null
      : null;

    const cleanName = (opts.name ?? doc.name ?? doc.component).trim() || doc.component;
    const location = (opts.location ?? activeLocation).trim();
    const tags = opts.tags ?? activeTags;
    const docToSave = {
      ...doc,
      name: cleanName,
      instanceId: opts.asNew ? newInstanceId() : doc.instanceId,
    };

    set({ saving: true, error: null });

    try {
      if (user && isFirebaseConfigured) {
        const saved = await saveCloudComponent(user, workspace, {
          id: existing?.id,
          name: cleanName,
          location,
          tags,
          doc: docToSave,
          globals,
          note: opts.note,
          existing,
        });
        useStore.setState({ doc: docToSave, savedId: saved.id });
        lastLoadedDocRef = useStore.getState().doc;
        set({
          saving: false,
          activeComponentId: saved.id,
          activeLocation: saved.location,
          activeTags: saved.tags,
          dirty: false,
        });
        get().announce(`Saved ${saved.name} (v${saved.version})`);
        return saved;
      }

      // Local browser fallback when signed out or before Firebase is configured
      const now = Date.now();
      const id = existing?.id ?? uid();
      const version = (existing?.version ?? 0) + 1;
      const saved: CloudComponent = {
        id,
        workspaceId: 'personal',
        workspaceKind: 'personal',
        ownerId: 'local',
        ownerEmail: '',
        name: cleanName,
        baseComponent: docToSave.component,
        location,
        tags,
        doc: docToSave,
        globals,
        version,
        publishedVersion: existing?.publishedVersion ?? null,
        publishedAt: existing?.publishedAt ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        updatedBy: 'local',
        updatedByName: 'Local browser',
      };
      const next = [saved, ...components.filter((c) => c.id !== id)];
      writeLocalComponents(next);
      appendLocalRevision(id, {
        id: `v${version}`,
        version,
        name: cleanName,
        note: opts.note?.trim() || (existing ? `Saved v${version}` : 'Initial save'),
        doc: docToSave,
        globals,
        published: false,
        createdAt: now,
        createdBy: 'local',
        createdByName: 'Local browser',
      });
      useStore.setState({ doc: docToSave, savedId: id });
      lastLoadedDocRef = useStore.getState().doc;
      set({
        saving: false,
        components: next,
        activeComponentId: id,
        activeLocation: location,
        activeTags: tags,
        dirty: false,
      });
      get().announce(`Saved ${saved.name} locally (v${saved.version})`);
      return saved;
    } catch (err: any) {
      set({ saving: false, error: err?.message || 'Failed to save component.' });
      return null;
    }
  },

  duplicateComponent: async (item) => {
    const { user, workspace, components } = get();
    const copyName = `${item.name} (copy)`;
    const copyDoc = { ...structuredClone(item.doc), instanceId: newInstanceId(), name: copyName };
    set({ saving: true, error: null });
    try {
      if (user && isFirebaseConfigured) {
        const saved = await saveCloudComponent(user, workspace, {
          name: copyName,
          location: item.location,
          tags: item.tags,
          doc: copyDoc,
          globals: item.globals,
          note: `Duplicated from ${item.name}`,
          existing: null,
        });
        set({ saving: false });
        get().openComponent(saved);
        get().announce(`Duplicated as ${saved.name}`);
        return saved;
      }

      const now = Date.now();
      const id = uid();
      const saved: CloudComponent = {
        ...structuredClone(item),
        id,
        name: copyName,
        doc: copyDoc,
        version: 1,
        publishedVersion: null,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const next = [saved, ...components];
      writeLocalComponents(next);
      set({ saving: false, components: next });
      get().openComponent(saved);
      get().announce(`Duplicated as ${saved.name}`);
      return saved;
    } catch (err: any) {
      set({ saving: false, error: err?.message || 'Failed to duplicate component.' });
      return null;
    }
  },

  deleteComponent: async (id) => {
    const { user, components, activeComponentId } = get();
    const target = components.find((c) => c.id === id);
    set({ error: null });
    try {
      if (user && isFirebaseConfigured) {
        await deleteCloudComponent(id);
      } else {
        const next = components.filter((c) => c.id !== id);
        writeLocalComponents(next);
        set({ components: next });
      }
      if (activeComponentId === id) {
        set({ activeComponentId: null, dirty: false, revisions: [] });
      }
      get().announce(target ? `Deleted ${target.name}` : 'Deleted component');
    } catch (err: any) {
      set({ error: err?.message || 'Failed to delete component.' });
    }
  },

  publishActive: async (note) => {
    const { user } = get();
    if (!user || !isFirebaseConfigured) {
      set({ error: 'Sign in with Google to push live updates to Firebase.' });
      return null;
    }

    set({ publishing: true, error: null });
    try {
      // Save latest edits first if new or dirty
      let target = get().components.find((c) => c.id === get().activeComponentId) ?? null;
      if (!target || get().dirty) {
        target = await get().saveActive({ note: note || 'Saved before push' });
      }
      if (!target) {
        set({ publishing: false });
        return null;
      }

      const globals = useStore.getState().globals;
      const rendered = renderDoc(target.doc, { preview: false, includeState: true, globals });
      if (rendered.error) throw new Error(rendered.error);

      const published = await publishCloudComponent(user, target, rendered.html, note);
      set({ publishing: false });
      get().announce(`Pushed ${published.name} v${published.version} live!`);
      return published;
    } catch (err: any) {
      set({ publishing: false, error: err?.message || 'Failed to push update.' });
      return null;
    }
  },

  loadRevisions: async (componentId) => {
    const { user } = get();
    set({ revisionsLoading: true });
    try {
      const revs =
        user && isFirebaseConfigured
          ? await listComponentRevisions(componentId)
          : readLocalRevisions(componentId);
      set({ revisions: revs, revisionsLoading: false });
    } catch {
      set({ revisions: [], revisionsLoading: false });
    }
  },

  restoreRevision: (rev) => {
    const hydrated = hydrate(rev.doc);
    useStore.getState().loadDoc(hydrated, get().activeComponentId);
    set({ dirty: true });
    get().announce(`Restored version ${rev.version}. Click Save to persist.`);
  },

  createTeam: async (name, inviteEmails = []) => {
    const { user } = get();
    if (!user || !isFirebaseConfigured) return null;
    set({ error: null });
    try {
      const team = await repoCreateTeam(user, name, inviteEmails);
      get().setWorkspace({ kind: 'team', teamId: team.id, teamName: team.name });
      get().announce(`Created team ${team.name}`);
      return team;
    } catch (err: any) {
      set({ error: err?.message || 'Failed to create team.' });
      return null;
    }
  },

  addTeamMember: async (teamId, email) => {
    set({ error: null });
    try {
      await repoAddTeamMember(teamId, email);
      get().announce(`Added ${email} to team`);
    } catch (err: any) {
      set({ error: err?.message || 'Failed to add member.' });
    }
  },

  removeTeamMember: async (teamId, email) => {
    set({ error: null });
    try {
      await repoRemoveTeamMember(teamId, email);
      get().announce(`Removed ${email} from team`);
    } catch (err: any) {
      set({ error: err?.message || 'Failed to remove member.' });
    }
  },

  renameTeam: async (teamId, name) => {
    set({ error: null });
    try {
      await repoRenameTeam(teamId, name);
      get().announce(`Renamed team to ${name}`);
    } catch (err: any) {
      set({ error: err?.message || 'Failed to rename team.' });
    }
  },

  deleteTeam: async (teamId) => {
    set({ error: null });
    try {
      await repoDeleteTeam(teamId);
      if (get().workspace.kind === 'team' && (get().workspace as any).teamId === teamId) {
        get().setWorkspace({ kind: 'personal' });
      }
      get().announce('Deleted team');
    } catch (err: any) {
      set({ error: err?.message || 'Failed to delete team.' });
    }
  },
}));
