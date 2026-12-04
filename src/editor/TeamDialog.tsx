import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, Users, Plus, Trash2, UserPlus } from 'lucide-react';
import { useCloudStore } from '../cloudStore';
import { inputCls } from './ui';

export function TeamDialog() {
  const open = useCloudStore((s) => s.teamDialogOpen);
  const setOpen = useCloudStore((s) => s.setTeamDialogOpen);
  const user = useCloudStore((s) => s.user);
  const teams = useCloudStore((s) => s.teams);
  const createTeam = useCloudStore((s) => s.createTeam);
  const addTeamMember = useCloudStore((s) => s.addTeamMember);
  const removeTeamMember = useCloudStore((s) => s.removeTeamMember);
  const deleteTeam = useCloudStore((s) => s.deleteTeam);
  const setWorkspace = useCloudStore((s) => s.setWorkspace);

  const [newName, setNewName] = useState('');
  const [newEmails, setNewEmails] = useState('');
  const [inviteByTeam, setInviteByTeam] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || busy) return;
    setBusy(true);
    const emails = newEmails
      .split(/[,\n\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const created = await createTeam(newName.trim(), emails);
    setBusy(false);
    if (created) {
      setNewName('');
      setNewEmails('');
    }
  };

  const handleInvite = async (teamId: string) => {
    const email = (inviteByTeam[teamId] || '').trim();
    if (!email) return;
    await addTeamMember(teamId, email);
    setInviteByTeam((m) => ({ ...m, [teamId]: '' }));
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-2 z-50 flex flex-col overflow-hidden rounded-xl bg-white shadow-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[85vh] sm:w-[min(560px,94vw)] sm:-translate-x-1/2 sm:-translate-y-1/2">
          <div className="flex items-center gap-2 border-b border-zinc-200 px-5 py-3.5">
            <Users className="size-4 text-[#cc0633]" aria-hidden="true" />
            <Dialog.Title className="text-base font-semibold text-zinc-900">Teams</Dialog.Title>
            <Dialog.Description className="sr-only">
              Create shared team workspaces and manage who can edit and push components.
            </Dialog.Description>
            <Dialog.Close className="ml-auto rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-600" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
            <form onSubmit={handleCreate} className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
              <div className="text-xs font-semibold tracking-wide text-zinc-600 uppercase">Create a new team</div>
              <div>
                <label htmlFor="team-name" className="mb-1 block text-xs font-medium text-zinc-700">Team name</label>
                <input
                  id="team-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. SIAT Web Editors"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label htmlFor="team-emails" className="mb-1 block text-xs font-medium text-zinc-700">
                  Member Google emails <span className="font-normal text-zinc-500">(optional, comma-separated)</span>
                </label>
                <input
                  id="team-emails"
                  value={newEmails}
                  onChange={(e) => setNewEmails(e.target.value)}
                  placeholder="colleague@sfu.ca, designer@gmail.com"
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#cc0633] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#a6192e] disabled:opacity-50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {busy ? 'Creating…' : 'Create team'}
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold tracking-wide text-zinc-600 uppercase">Your teams ({teams.length})</h3>
              {teams.length === 0 && (
                <p className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
                  You are not in any teams yet. Create one above to collaborate on persistent components.
                </p>
              )}
              {teams.map((team) => {
                const isOwner = user?.uid === team.ownerId;
                return (
                  <div key={team.id} className="rounded-lg border border-zinc-200 p-4">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-zinc-900">{team.name}</h4>
                      <button
                        type="button"
                        onClick={() => { setWorkspace({ kind: 'team', teamId: team.id, teamName: team.name }); setOpen(false); }}
                        className="ml-auto rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Switch to team
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          aria-label={`Delete team ${team.name}`}
                          onClick={() => { if (confirm(`Delete team "${team.name}"?`)) void deleteTeam(team.id); }}
                          className="rounded-md p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {team.memberEmails.map((email) => (
                        <div key={email} className="flex items-center justify-between rounded-md bg-zinc-50 px-2.5 py-1.5 text-xs">
                          <span className="truncate text-zinc-700">
                            {email}
                            {email === team.ownerEmail && <span className="ml-1.5 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700">Owner</span>}
                          </span>
                          {email !== team.ownerEmail && (
                            <button
                              type="button"
                              aria-label={`Remove ${email} from ${team.name}`}
                              onClick={() => void removeTeamMember(team.id, email)}
                              className="text-zinc-500 hover:text-red-700"
                            >
                              <X className="size-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <form
                      className="mt-3 flex gap-1.5"
                      onSubmit={(e) => { e.preventDefault(); void handleInvite(team.id); }}
                    >
                      <input
                        type="email"
                        aria-label={`Add member email to ${team.name}`}
                        value={inviteByTeam[team.id] || ''}
                        onChange={(e) => setInviteByTeam((m) => ({ ...m, [team.id]: e.target.value }))}
                        placeholder="Add member by email…"
                        className={inputCls}
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-800"
                      >
                        <UserPlus className="size-3.5" aria-hidden="true" />Add
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
