"use client";

import { trackPlaylistAdded } from "@/lib/analytics";
import {
  activateSavedProviderAccount,
  fetchSavedProviderAccount,
  fetchSavedProviderAccounts,
  updateSavedProviderAccount,
  type SavedProviderAccountRow as Row,
} from "@/lib/provider-account-client";
import {
  isStaleStreamSessionStatus,
  signOutFully,
} from "@/lib/sign-out-client";
import { ProviderPlaylistConnectFields } from "@/components/ProviderPlaylistConnectFields";
import { isPlainM3uPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { providerLabelFromCreds } from "@/lib/provider-account-label";
import {
  resolveProviderCredsInput,
  type ProviderCredsConnectMode,
} from "@/lib/resolve-provider-creds-input";
import { SITE_NAME } from "@/lib/site-brand";
import { useAuth, writeAuthSessionBridge } from "@/store/auth";
import { usePrefs } from "@/store/preferences";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Radio,
  Save,
  Trash2,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type ProviderAccountsPanelProps = {
  /** Store-demo / screenshots: open the add playlist form on first paint. */
  demoOpenAdd?: boolean;
  /** Deep link / parent control: show add-playlist form. */
  openAddForm?: boolean;
  onAddFormOpenChange?: (open: boolean) => void;
  /** Store-demo: skip account list fetches (no signed-in API). */
  demoQuiet?: boolean;
};

export function ProviderAccountsPanel({
  demoOpenAdd = false,
  openAddForm = false,
  onAddFormOpenChange,
  demoQuiet = false,
}: ProviderAccountsPanelProps) {
  const router = useRouter();
  const { status } = useSession();
  const qc = useQueryClient();
  const setCreds = useAuth((s) => s.setCreds);
  const setAccount = useAuth((s) => s.setAccount);
  const activeSavedId = usePrefs((s) => s.activeSavedProviderAccountId);
  const setActiveSavedId = usePrefs((s) => s.setActiveSavedProviderAccountId);
  /** Active IPTV credentials from Zustand (may be session-cookie-only, not in DB). */
  const activeCreds = useAuth((s) => s.creds);

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(!demoQuiet);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add form state
  const [showAddForm, setShowAddForm] = useState(demoOpenAdd || openAddForm);
  const addFormVisible = showAddForm || openAddForm;
  const [addMode, setAddMode] = useState<ProviderCredsConnectMode>("xtream");
  const [addServer, setAddServer] = useState("");
  const [addUsername, setAddUsername] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addM3uUrl, setAddM3uUrl] = useState("");
  const [addLabel, setAddLabel] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const serverInputRef = useRef<HTMLInputElement>(null);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<ProviderCredsConnectMode>("xtream");
  const [editServer, setEditServer] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editM3uUrl, setEditM3uUrl] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (demoQuiet) return;
    if (status !== "authenticated") return;
    setLoading(true);
    setError(null);
    try {
      const { accounts, activeAccountId } = await fetchSavedProviderAccounts();
      setRows(accounts);
      if (activeAccountId) setActiveSavedId(activeAccountId);
    } catch (e) {
      setRows([]);
      setError(e instanceof Error ? e.message : "Network error loading accounts.");
    } finally {
      setLoading(false);
    }
  }, [demoQuiet, status, setActiveSavedId]);

  useEffect(() => {
    if (demoQuiet) return;
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [demoQuiet, load]);

  useEffect(() => {
    if (addFormVisible) {
      setTimeout(() => serverInputRef.current?.focus(), 50);
    }
  }, [addFormVisible]);

  const resetAddForm = useCallback(() => {
    setAddMode("xtream");
    setAddServer("");
    setAddUsername("");
    setAddPassword("");
    setAddM3uUrl("");
    setAddLabel("");
    setAddError(null);
    setAddSuccess(null);
    setShowPassword(false);
  }, []);

  const closeAddForm = useCallback(() => {
    setShowAddForm(false);
    onAddFormOpenChange?.(false);
    resetAddForm();
  }, [onAddFormOpenChange, resetAddForm]);

  const resetEditForm = useCallback(() => {
    setEditingId(null);
    setEditMode("xtream");
    setEditServer("");
    setEditUsername("");
    setEditPassword("");
    setEditM3uUrl("");
    setEditLabel("");
    setEditError(null);
    setEditSuccess(null);
    setShowEditPassword(false);
  }, []);

  const startEdit = useCallback(
    async (id: string) => {
      closeAddForm();
      setEditingId(id);
      setEditLoading(true);
      setEditError(null);
      setEditSuccess(null);
      setEditPassword("");
      setEditM3uUrl("");
      setEditMode("xtream");
      setShowEditPassword(false);
      try {
        const detail = await fetchSavedProviderAccount(id);
        setEditLabel(detail.label);
        if (detail.kind === "plain-m3u") {
          setEditMode("m3u");
          setEditM3uUrl(detail.playlistUrl);
          setEditServer("");
          setEditUsername("");
        } else {
          setEditMode("xtream");
          setEditServer(detail.server);
          setEditUsername(detail.username);
        }
      } catch (e) {
        setEditError(e instanceof Error ? e.message : "Could not load playlist.");
        setEditingId(null);
      } finally {
        setEditLoading(false);
      }
    },
    [closeAddForm]
  );

  if (status !== "authenticated") {
    return (
      <section id="playlists" className="card p-5 scroll-mt-24">
        <div className="flex items-center gap-2 mb-1">
          <Radio className="size-4 text-(--brand)" />
          <h3 className="text-base font-semibold">Saved playlists</h3>
        </div>
        <p className="text-sm text-(--text-dim) mb-4 leading-relaxed">
          Save multiple IPTV providers and switch between them without re-entering
          credentials. Requires a free{" "}
          <a href="/login" className="text-(--brand-2) hover:underline">
            {SITE_NAME} account
          </a>
          .
        </p>
        <a
          href="/login"
          className="inline-flex min-h-10 items-center px-4 rounded-lg btn-brand text-sm font-medium"
        >
          Sign in to manage playlists
        </a>
      </section>
    );
  }

  async function activate(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const { creds, account } = await activateSavedProviderAccount(id);
      setCreds(creds);
      if (account) setAccount(account);
      const merged = account ?? useAuth.getState().account;
      if (merged) writeAuthSessionBridge(creds, merged);
      setActiveSavedId(id);
      await qc.invalidateQueries();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Activate failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string, label: string) {
    if (!window.confirm(`Remove "${label}" from saved playlists?`)) return;
    setBusyId(id);
    setError(null);
    try {
      const r = await fetch(
        `${window.location.origin}/api/provider-accounts/${encodeURIComponent(id)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (!r.ok) {
        const data = (await r.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Delete failed.");
        return;
      }
      if (activeSavedId === id) setActiveSavedId(null);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;

    setEditError(null);
    setEditSuccess(null);

    const resolved = resolveProviderCredsInput({
      mode: editMode,
      server: editServer,
      username: editUsername,
      password: editPassword,
      m3uUrl: editM3uUrl,
      requirePassword: false,
    });
    if (!resolved.ok) {
      setEditError(resolved.error);
      return;
    }

    const label =
      editLabel.trim() || providerLabelFromCreds(resolved.creds);

    const patchCreds =
      resolved.creds.kind === "plain-m3u"
        ? resolved.creds
        : {
            kind: "xtream" as const,
            server: resolved.creds.server,
            username: resolved.creds.username,
            ...(editPassword ? { password: editPassword } : {}),
          };

    setEditBusy(true);
    try {
      await updateSavedProviderAccount(editingId, { label, creds: patchCreds });

      const isActive = activeSavedId === editingId;
      if (isActive) {
        const { creds: activatedCreds, account } =
          await activateSavedProviderAccount(editingId);
        setCreds(activatedCreds);
        if (account) setAccount(account);
        const merged = account ?? useAuth.getState().account;
        if (merged) writeAuthSessionBridge(activatedCreds, merged);
        await qc.invalidateQueries();
      }

      setEditSuccess("Playlist updated.");
      await load();
      await qc.invalidateQueries({ queryKey: ["saved-provider-accounts"] });

      setTimeout(() => {
        resetEditForm();
      }, 1200);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddSuccess(null);

    const resolved = resolveProviderCredsInput({
      mode: addMode,
      server: addServer,
      username: addUsername,
      password: addPassword,
      m3uUrl: addM3uUrl,
    });
    if (!resolved.ok) {
      setAddError(resolved.error);
      return;
    }

    const label =
      addLabel.trim() || providerLabelFromCreds(resolved.creds);

    setAddBusy(true);
    try {
      const r = await fetch(`${window.location.origin}/api/provider-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ label, creds: resolved.creds }),
      });
      const data = (await r.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!r.ok) {
        if (isStaleStreamSessionStatus(r.status)) {
          await signOutFully();
          setAddError(
            data.error ||
              "Your sign-in is no longer valid. Sign in again to save playlists."
          );
          router.replace("/login?stale=1");
          return;
        }
        setAddError(data.error || `Failed to add playlist (${r.status}).`);
        return;
      }

      const newId = data.id;
      trackPlaylistAdded(addMode === "m3u" ? "m3u" : "xtream");
      setAddSuccess("Playlist added successfully!");
      resetAddForm();

      await load();

      // Auto-activate if it's the first one, or activate the newly added one
      if (newId) {
        await activate(newId);
        await qc.invalidateQueries({ queryKey: ["saved-provider-accounts"] });
      }

      setTimeout(() => {
        closeAddForm();
      }, 1200);
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "Network error. Try again.");
    } finally {
      setAddBusy(false);
    }
  }

  return (
    <section id="playlists" className="card p-5 scroll-mt-24">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="flex items-center gap-2">
          <Radio className="size-4 text-(--brand)" />
          <h3 className="text-base font-semibold">Saved playlists</h3>
          {rows.length > 0 && (
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-(--brand)/12 text-(--brand)">
              {rows.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={
            addFormVisible
              ? closeAddForm
              : () => {
                  resetEditForm();
                  setShowAddForm(true);
                  onAddFormOpenChange?.(true);
                }
          }
          className="shrink-0 h-8 px-3 rounded-lg btn-brand text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          disabled={addBusy || editBusy}
        >
          {addFormVisible ? (
            <>
              <ChevronUp className="size-3.5" /> Cancel
            </>
          ) : (
            <>
              <Plus className="size-3.5" /> Add playlist
            </>
          )}
        </button>
      </div>
      <p className="text-sm text-(--text-dim) mb-4">
        Encrypted on this server. Switch between providers without re-entering credentials.
      </p>

      {/* ── "Save current connection" nudge ────────────────────────────────
          Shown when the user is authenticated but has no saved playlists yet
          AND there is an active IPTV session. This covers the common case where
          someone connected their provider before signing into Streamly, so the
          credentials are in a session cookie but not saved to the DB.        */}
      {!loading && rows.length === 0 && activeCreds && !addFormVisible && (
        <div className="mb-4 rounded-xl border border-(--brand)/25 bg-(--brand)/[0.05] px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-(--text)">
              You&rsquo;re connected but not saved
            </p>
            <p className="text-xs text-(--text-dim) mt-0.5 truncate">
              {isPlainM3uPlaylistCredentials(activeCreds)
                ? activeCreds.playlistUrl
                : `${activeCreds.username}@${activeCreds.server}`}{" "}
              — save this connection so you can
              switch playlists without re-entering credentials.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isPlainM3uPlaylistCredentials(activeCreds)) {
                setAddMode("m3u");
                setAddM3uUrl(activeCreds.playlistUrl);
              } else {
                setAddMode("xtream");
                setAddServer(activeCreds.server);
                setAddUsername(activeCreds.username);
              }
              setShowAddForm(true);
              onAddFormOpenChange?.(true);
            }}
            className="shrink-0 h-8 px-3 rounded-lg btn-brand text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Save className="size-3.5" />
            Save connection
          </button>
        </div>
      )}

      {addFormVisible && (
        <form
          onSubmit={(e) => void handleAddSubmit(e)}
          className="mb-5 rounded-xl border border-(--brand)/25 bg-(--brand)/[0.04] p-4 space-y-3"
        >
          <div className="text-sm font-semibold text-(--text) mb-0.5 flex items-center gap-2">
            <Plus className="size-3.5 text-(--brand)" />
            Add new playlist
          </div>

          {addError && (
            <div className="text-xs rounded-lg border border-(--danger)/25 bg-(--danger)/10 text-(--danger) px-3 py-2">
              {addError}
            </div>
          )}
          {addSuccess && (
            <div className="text-xs rounded-lg border border-green-500/25 bg-green-500/10 text-green-400 px-3 py-2 flex items-center gap-2">
              <Check className="size-3.5" /> {addSuccess}
            </div>
          )}

          <ProviderPlaylistConnectFields
            variant="settings"
            mode={addMode}
            onModeChange={(next) => {
              setAddMode(next);
              setAddError(null);
              setTimeout(() => serverInputRef.current?.focus(), 50);
            }}
            server={addServer}
            onServerChange={setAddServer}
            username={addUsername}
            onUsernameChange={setAddUsername}
            password={addPassword}
            onPasswordChange={setAddPassword}
            m3uUrl={addM3uUrl}
            onM3uUrlChange={setAddM3uUrl}
            disabled={addBusy}
            showPassword={showPassword}
            onToggleShowPassword={() => setShowPassword((v) => !v)}
            firstInputRef={serverInputRef}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-(--text-muted) mb-1 font-medium">
                Name{" "}
                <span className="text-(--text-muted) font-normal">(optional — auto-generated if blank)</span>
              </label>
              <input
                type="text"
                value={addLabel}
                onChange={(e) => setAddLabel(e.target.value)}
                placeholder="e.g. My IPTV"
                autoComplete="off"
                disabled={addBusy}
                className="w-full h-10 px-3 rounded-lg bg-(--bg-3) border border-(--line) text-sm focus:border-(--brand)/50 outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={addBusy}
            className="min-h-10 px-5 rounded-lg btn-brand text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
          >
            {addBusy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Verifying & saving…
              </>
            ) : (
              <>
                <Plus className="size-4" />
                Add playlist
              </>
            )}
          </button>
          <p className="text-xs text-(--text-muted)">
            Credentials are verified with your provider and encrypted before being stored.
          </p>
        </form>
      )}

      {error && (
        <div className="text-sm rounded-lg border border-(--danger)/25 bg-(--danger)/10 text-(--danger) px-3 py-2 mb-3">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-(--text-muted) py-4">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </div>
      ) : rows.length === 0 ? (
        <div className="text-center py-6 text-sm text-(--text-muted)">
          <Radio className="size-8 mx-auto mb-2 opacity-25" />
          <p>No saved playlists yet.</p>
          <p className="text-xs mt-1 opacity-75">
            Click <strong>Add playlist</strong> above to get started.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => {
            const isActive = activeSavedId === row.id;
            return (
              <li
                key={row.id}
                className={`flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                  isActive
                    ? "border-(--brand)/35 bg-(--brand)/[0.07]"
                    : "border-(--line) bg-(--bg-3)/60"
                }`}
              >
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  {isActive ? (
                    <span className="shrink-0 size-5 rounded-full bg-(--brand) flex items-center justify-center">
                      <Check className="size-3 text-white" />
                    </span>
                  ) : (
                    <span className="shrink-0 size-5 rounded-full border border-(--line-2) bg-(--bg-2)" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-(--text) truncate">
                      {row.label}
                    </div>
                    {isActive && (
                      <div className="text-[11px] text-(--brand) font-medium">Active</div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0 pl-7 sm:pl-0">
                  {!isActive && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void activate(row.id)}
                      className="h-8 px-3 rounded-lg btn-brand text-xs font-medium disabled:opacity-50"
                    >
                      {busyId === row.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        "Use"
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId !== null || editBusy || editLoading}
                    onClick={() => void startEdit(row.id)}
                    className="h-8 px-3 rounded-lg bg-(--bg-2) border border-(--line) text-xs hover:border-(--line-2) disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    {editLoading && editingId === row.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Pencil className="size-3.5" />
                    )}
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void remove(row.id, row.label)}
                    className="h-8 px-3 rounded-lg bg-(--danger)/12 border border-(--danger)/25 text-(--danger) text-xs hover:bg-(--danger)/18 disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>

                {editingId === row.id && (
                  <form
                    onSubmit={(e) => void handleEditSubmit(e)}
                    className="mt-3 pt-3 border-t border-(--line) space-y-3"
                  >
                    {editError && (
                      <div className="text-xs rounded-lg border border-(--danger)/25 bg-(--danger)/10 text-(--danger) px-3 py-2">
                        {editError}
                      </div>
                    )}
                    {editSuccess && (
                      <div className="text-xs rounded-lg border border-green-500/25 bg-green-500/10 text-green-400 px-3 py-2 flex items-center gap-2">
                        <Check className="size-3.5" /> {editSuccess}
                      </div>
                    )}

                    <ProviderPlaylistConnectFields
                      variant="settings"
                      mode={editMode}
                      onModeChange={(next) => {
                        setEditMode(next);
                        setEditError(null);
                      }}
                      server={editServer}
                      onServerChange={setEditServer}
                      username={editUsername}
                      onUsernameChange={setEditUsername}
                      password={editPassword}
                      onPasswordChange={setEditPassword}
                      m3uUrl={editM3uUrl}
                      onM3uUrlChange={setEditM3uUrl}
                      disabled={editBusy || editLoading}
                      passwordOptional
                      showPassword={showEditPassword}
                      onToggleShowPassword={() => setShowEditPassword((v) => !v)}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-(--text-muted) mb-1 font-medium">
                          Name
                        </label>
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          placeholder="e.g. My IPTV"
                          autoComplete="off"
                          disabled={editBusy || editLoading}
                          className="w-full h-10 px-3 rounded-lg bg-(--bg-3) border border-(--line) text-sm focus:border-(--brand)/50 outline-none disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={editBusy || editLoading}
                        className="min-h-9 px-4 rounded-lg btn-brand text-xs font-medium inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        {editBusy ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" />
                            Verifying & saving…
                          </>
                        ) : (
                          <>
                            <Save className="size-3.5" />
                            Save changes
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={editBusy}
                        onClick={resetEditForm}
                        className="min-h-9 px-4 rounded-lg bg-(--bg-2) border border-(--line) text-xs hover:border-(--line-2) disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
