import { useState } from "react";
import type { Backend, Device, Role } from "./types";

// Grown-up screen, used once per phone. Words are fine here.
type Mode = "choose" | "create" | "join" | "created";

export function Setup({ backend, notice, onDone }: { backend: Backend; notice?: string; onDone: (d: Device) => void }) {
  const [mode, setMode] = useState<Mode>("choose");
  const [alias, setAlias] = useState("");
  const [code, setCode] = useState("");
  const [role, setRole] = useState<Role>("adult");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Device | null>(null);

  const aliasOk = alias.trim().length >= 1;

  async function create() {
    setBusy(true); setError("");
    try {
      const r = await backend.createRoom(alias.trim());
      const d: Device = { roomId: r.roomId, code: r.code, role: "adult", alias: alias.trim() };
      setCreated(d); setMode("created");
    } catch { setError("Could not create the room. Check the internet connection and try again."); }
    finally { setBusy(false); }
  }

  async function join() {
    setBusy(true); setError("");
    try {
      const r = await backend.joinRoom(code, role, alias.trim());
      if (!r) setError("That code didn't work. Check it and try again.");
      else onDone({ roomId: r.roomId, code: code.trim().toUpperCase(), role, alias: alias.trim() });
    } catch (e) {
      setError(e instanceof Error && e.message === "too_many_tries"
        ? "Too many wrong tries. Wait a few minutes and try again."
        : "Could not join. Check the internet connection and try again.");
    } finally { setBusy(false); }
  }

  const aliasField = (
    <label className="field">
      <span>Initials or a nickname</span>
      <input data-testid="alias" value={alias} maxLength={12} autoComplete="off" autoCapitalize="characters"
        onChange={(e) => setAlias(e.target.value)} placeholder="for example TA-1" />
      <small>Please do not use real names. This is shown to the other grown-ups.</small>
    </label>
  );

  return (
    <main className="setup" data-testid="setup">
      <h1>Silent Help</h1>
      {notice && <p className="notice" data-testid="notice">{notice}</p>}

      {mode === "choose" && (
        <div className="stack">
          <p>Set up this device.</p>
          <button className="primary" data-testid="choose-create" onClick={() => setMode("create")}>Create a room</button>
          <button className="secondary" data-testid="choose-join" onClick={() => setMode("join")}>Join a room with a code</button>
        </div>
      )}

      {mode === "create" && (
        <div className="stack">
          <p>You will get a code to share with the other grown-ups and the child's device.</p>
          {aliasField}
          <button className="primary" data-testid="create" disabled={!aliasOk || busy} onClick={create}>{busy ? "Creating..." : "Create room"}</button>
          <button className="link" onClick={() => setMode("choose")}>Back</button>
        </div>
      )}

      {mode === "created" && created && (
        <div className="stack">
          <p>Room created. Share this code:</p>
          <div className="code" data-testid="room-code">{created.code}</div>
          <button className="primary" data-testid="continue" onClick={() => onDone(created)}>Continue</button>
        </div>
      )}

      {mode === "join" && (
        <div className="stack">
          <label className="field">
            <span>Room code</span>
            <input data-testid="code" value={code} maxLength={6} autoComplete="off" autoCapitalize="characters" inputMode="text"
              onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="6 characters" />
          </label>
          <fieldset className="roles">
            <legend>This device is for</legend>
            <label><input type="radio" name="role" data-testid="role-adult" checked={role === "adult"} onChange={() => setRole("adult")} /> A grown-up</label>
            <label><input type="radio" name="role" data-testid="role-kid" checked={role === "kid"} onChange={() => setRole("kid")} /> A child</label>
          </fieldset>
          {aliasField}
          <button className="primary" data-testid="join" disabled={code.trim().length < 6 || !aliasOk || busy} onClick={join}>{busy ? "Joining..." : "Join room"}</button>
          <button className="link" onClick={() => setMode("choose")}>Back</button>
        </div>
      )}

      {error && <p className="error" role="alert" data-testid="error">{error}</p>}
    </main>
  );
}
