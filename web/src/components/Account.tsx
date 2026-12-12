"use client";

import { useEffect, useState } from "react";
import { auth, database, supportsGoogle, useCloud, type Report } from "@/lib/cloud";
import { selectStats, initialProgress, useGame } from "@/store/game";
import { Install } from "./Install";

const guestKey = "ubc-quest-v2";
function progress() {
  const state = useGame.getState();
  return {
    minutesAtPlaces: selectStats({ ...state, activeCheckIn: null }).minutesAtPlaces,
    ...Object.fromEntries(
      Object.keys(initialProgress)
        .filter((k) => !["activeCheckIn", "demoMode", "routeStart"].includes(k))
        .map((k) => [k, state[k as keyof typeof initialProgress]])
    ),
  };
}

// Keep each account's pending changes separate from the original guest save.
function connect(id: string) {
  const local = guestKey + ":" + id;
  const revisionKey = local + ":revision";
  const dirtyKey = local + ":dirty";
  let disposed = false;
  let pending = false;
  let unsubscribe = () => {};
  let last = "";
  let timer: ReturnType<typeof setTimeout>;
  let initialized = false;

  function listen() {
    last = JSON.stringify(progress());
    unsubscribe = useGame.subscribe(() => {
      const current = JSON.stringify(progress());
      if (current === last) return;
      last = current;
      localStorage.setItem(dirtyKey, "yes");
      clearTimeout(timer);
      timer = setTimeout(sync, 800);
    });
  }

  async function sync() {
    if (pending || disposed || useCloud.getState().session?.user.id !== id) return;
    pending = true;
    try {
      const db = database();
      const { data, error } = await db
        .from("quest_saves")
        .select("revision,progress")
        .eq("owner", id)
        .maybeSingle();
      if (disposed) return;
      if (error) throw error;
      const revision = Number(localStorage.getItem(revisionKey) ?? 0);
      const remote = data?.revision ?? 0;
      const dirty = localStorage.getItem(dirtyKey);
      if (remote !== revision && dirty) {
        useCloud.setState({
          ready: false,
          message: "Another device has a newer save. Choose which progress to keep.",
          conflict: (useLocal: boolean) => {
            if (disposed) return;
            if (useLocal) localStorage.setItem(revisionKey, String(remote));
            else localStorage.removeItem(dirtyKey);
            useCloud.setState({ conflict: undefined });
            void sync();
          },
        });
        return;
      }
      if (!initialized || remote !== revision) {
        unsubscribe();
        if (!initialized) {
          // An existing cloud save takes precedence over guest progress.
          const guest = progress();
          const cached = localStorage.getItem(local);
          useGame.persist.setOptions({ name: local });
          const base = cached ? JSON.parse(cached).state : data ? {} : guest;
          useGame.setState({ ...initialProgress, ...base, activeCheckIn: null, onboarded: true });
        }
        if (data && !dirty) {
          const allowed = Object.keys(progress()).filter((key) => key !== "minutesAtPlaces");
          const patch = Object.fromEntries(Object.entries(data.progress).filter(([k]) => allowed.includes(k)));
          useGame.setState(patch);
        }
        initialized = true;
        localStorage.setItem(revisionKey, String(remote));
        listen();
      }
      if (!data || dirty) {
        const save = { revision: remote + 1, progress: progress() };
        const sending = last;
        const result = data
          ? await db
              .from("quest_saves")
              .update(save)
              .eq("owner", id)
              .eq("revision", remote)
              .select("revision")
              .single()
          : await db
              .from("quest_saves")
              .insert({ ...save, owner: id })
              .select("revision")
              .single();
        if (result.error) throw result.error;
        localStorage.setItem(revisionKey, String(save.revision));
        if (last === sending) localStorage.removeItem(dirtyKey);
      }
      if (!disposed) useCloud.setState({ ready: true, message: "Synced with your account" });
    } catch {
      if (!disposed) useCloud.setState({ message: "Sync unavailable. Your progress is saved on this device." });
    } finally {
      pending = false;
    }
  }
  void sync();
  const poll = setInterval(sync, 30000);
  return () => {
    disposed = true;
    unsubscribe();
    clearInterval(poll);
    clearTimeout(timer);
    if (initialized) {
      const guest = JSON.parse(localStorage.getItem(guestKey) ?? "{}").state;
      useGame.persist.setOptions({ name: guestKey });
      useGame.setState({ ...initialProgress, ...guest, activeCheckIn: null });
    }
    useCloud.setState({ ready: false, message: "", conflict: undefined });
  };
}

export function AccountSync() {
  const id = useCloud((s) => s.session?.user.id);
  const refresh = useCloud((s) => s.refresh);
  useEffect(() => {
    const change = auth?.onAuthStateChange((_event, session) => useCloud.setState({ session }));
    return () => change?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => (id ? connect(id) : undefined), [id]);
  useEffect(() => {
    if (!auth) return;
    let disposed = false;
    const load = async () => {
      const { data, error } = await database().rpc("quest_pulse");
      if (disposed) return;
      const reports = error ? [] : (data as Report[]);
      useCloud.setState({ reports: Object.fromEntries(reports.map((r) => [r.scope, r])) });
    };
    void load();
    const poll = setInterval(load, 60000);
    return () => {
      disposed = true;
      clearInterval(poll);
    };
  }, [refresh, id]);
  return null;
}

export function Account() {
  const [googleEnabled, setGoogleEnabled] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    supportsGoogle(controller.signal).then(setGoogleEnabled).catch(() => {});
    return () => controller.abort();
  }, []);
  const session = useCloud((s) => s.session);
  const conflict = useCloud((s) => s.conflict);
  const message = useCloud((s) => s.message);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function signIn(google: boolean) {
    if (!auth) return;
    setBusy(true);
    try {
      const origin = window.location.origin;
      const result = google
        ? await auth.signInWithOAuth({ provider: "google", options: { redirectTo: origin } })
        : await auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: origin } });
      setNotice(result.error?.message ?? (google ? "Opening Google…" : "Open the sign-in link on this device."));
    } catch {
      setNotice("Sign-in unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="q-card space-y-3">
      <strong className="text-sm">{session?.user.email ?? "Guest profile"}</strong>
      {!auth ? (
        <p className="q-note">Progress and favourites are saved in this browser.</p>
      ) : session ? (
        <>
          <p className="q-note">{message || "Syncing…"}</p>
          {conflict && (
            <div className="flex gap-2">
              <button
                className="q-chip"
                onClick={() => {
                  if (window.confirm("Replace your cloud save with this device’s progress?")) conflict(true);
                }}
              >
                Keep device save
              </button>
              <button
                className="q-chip"
                onClick={() => {
                  if (window.confirm("Replace this device’s pending changes with your cloud save?"))
                    conflict(false);
                }}
              >
                Keep cloud save
              </button>
            </div>
          )}
          <button
            className="q-link"
            onClick={async () => {
              if (!auth) return;
              const result = await auth.signOut({ scope: "local" });
              setNotice(result.error?.message ?? "");
            }}
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          {googleEnabled && (
            <button className="q-field" disabled={busy} onClick={() => signIn(true)}>
              Continue with Google
            </button>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void signIn(false);
            }}
          >
            <input
              className="q-field"
              type="email"
              required
              placeholder="Email"
              aria-label="Email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="q-chip shrink-0" disabled={busy}>
              Email link
            </button>
          </form>
          <p className="q-note">
            A new account imports your guest progress. Returning users load their personal save.
          </p>
        </>
      )}
      {notice && (
        <p role="status" className="q-note">
          {notice}
        </p>
      )}
      <Install />
    </div>
  );
}
