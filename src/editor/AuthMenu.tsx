import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Cloud, CloudOff, LogIn, LogOut, Users, User, Plus, Check, Settings2 } from 'lucide-react';
import { useCloudStore } from '../cloudStore';
import { cx } from './ui';

export function AuthMenu() {
  const firebaseConfigured = useCloudStore((s) => s.firebaseConfigured);
  const authLoading = useCloudStore((s) => s.authLoading);
  const user = useCloudStore((s) => s.user);
  const teams = useCloudStore((s) => s.teams);
  const workspace = useCloudStore((s) => s.workspace);
  const signIn = useCloudStore((s) => s.signIn);
  const signOut = useCloudStore((s) => s.signOut);
  const setWorkspace = useCloudStore((s) => s.setWorkspace);
  const setTeamDialogOpen = useCloudStore((s) => s.setTeamDialogOpen);
  const [open, setOpen] = useState(false);

  if (!firebaseConfigured) {
    return (
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Cloud sync status: Local mode"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <CloudOff className="size-3.5 text-zinc-500" aria-hidden="true" />
            <span className="hidden lg:inline">Local</span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 w-80 rounded-xl border border-zinc-200 bg-white p-4 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-900">Firebase not configured yet</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              You can save multiple component instances locally in this browser right now. To enable Google Sign-In, team workspaces, cloud sync, and live AEM updates:
            </p>
            <pre className="mt-2.5 overflow-x-auto rounded-md bg-zinc-950 px-2.5 py-2 font-mono text-[11px] text-zinc-200">npm run firebase:setup</pre>
            <p className="mt-2 text-[11px] text-zinc-500">
              See <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">docs/FIREBASE_SETUP.md</code> for automated Google Cloud &amp; Firebase steps.
            </p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }

  if (authLoading) {
    return (
      <span className="inline-flex h-8 items-center px-2 text-xs text-zinc-500" aria-live="polite">
        <Cloud className="size-4 animate-pulse" aria-hidden="true" />
      </span>
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => void signIn()}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 shadow-xs transition hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        <LogIn className="size-3.5 text-[#cc0633]" aria-hidden="true" />
        <span>Sign in</span>
      </button>
    );
  }

  const wsLabel = workspace.kind === 'personal' ? 'Personal' : workspace.teamName;
  const initials = user.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Account and workspace (${wsLabel})`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          {user.photoURL ? (
            <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-5 rounded-full object-cover" />
          ) : (
            <span className="flex size-5 items-center justify-center rounded-full bg-[#cc0633] text-[10px] font-bold text-white" aria-hidden="true">
              {initials}
            </span>
          )}
          <span className="hidden max-w-28 truncate lg:inline">{wsLabel}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} collisionPadding={8} className="z-50 w-72 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl">
          <div className="flex items-center gap-2.5 border-b border-zinc-100 px-2 py-2">
            {user.photoURL ? (
              <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full object-cover" />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-full bg-[#cc0633] text-xs font-bold text-white" aria-hidden="true">
                {initials}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-zinc-900">{user.displayName}</div>
              <div className="truncate text-xs text-zinc-500">{user.email}</div>
            </div>
          </div>

          <div className="mt-2 px-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Workspace</div>
          <div role="radiogroup" aria-label="Workspace" className="mt-1 space-y-0.5">
            <button
              type="button"
              role="radio"
              aria-checked={workspace.kind === 'personal'}
              onClick={() => { setWorkspace({ kind: 'personal' }); setOpen(false); }}
              className={cx(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition',
                workspace.kind === 'personal' ? 'bg-zinc-100 font-semibold text-zinc-900' : 'text-zinc-700 hover:bg-zinc-50',
              )}
            >
              <User className="size-3.5 text-zinc-500" aria-hidden="true" />
              <span className="flex-1 truncate">Personal</span>
              {workspace.kind === 'personal' && <Check className="size-3.5 text-[#cc0633]" aria-hidden="true" />}
            </button>

            {teams.map((t) => {
              const active = workspace.kind === 'team' && workspace.teamId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => { setWorkspace({ kind: 'team', teamId: t.id, teamName: t.name }); setOpen(false); }}
                  className={cx(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition',
                    active ? 'bg-zinc-100 font-semibold text-zinc-900' : 'text-zinc-700 hover:bg-zinc-50',
                  )}
                >
                  <Users className="size-3.5 text-zinc-500" aria-hidden="true" />
                  <span className="flex-1 truncate">{t.name}</span>
                  <span className="text-[11px] text-zinc-500">{t.memberEmails.length}</span>
                  {active && <Check className="size-3.5 text-[#cc0633]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="mt-2 space-y-0.5 border-t border-zinc-100 pt-2">
            <button
              type="button"
              onClick={() => { setOpen(false); setTeamDialogOpen(true); }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              {teams.length ? <Settings2 className="size-3.5 text-zinc-500" aria-hidden="true" /> : <Plus className="size-3.5 text-zinc-500" aria-hidden="true" />}
              <span>{teams.length ? 'Manage or create teams' : 'Create a team'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); void signOut(); }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-zinc-700 transition hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
