"use client";

import { useState } from "react";
import { useGame } from "@/store/game";
import { auth, database, useCloud } from "@/lib/cloud";

const tones: Record<string, [string, string]> = {
  Quiet: ["#16a34a", "Lots of seats"],
  Moderate: ["#eab308", "Some seats"],
  Busy: ["#f97316", "Few seats"],
  Packed: ["#e11d48", "Packed"],
  Empty: ["#16a34a", "Empty"],
  Studying: ["#eab308", "Studying"],
  "In class": ["#e11d48", "In class"],
  Locked: ["#64748b", "Locked"],
};
function StatusLabel({ value }: { value: string }) {
  const tone = tones[value];
  return (
    <span className="inline-flex items-center gap-1.5">
      {tone && (
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: tone[0] }} />
      )}
      {tone?.[1] ?? value}
    </span>
  );
}
export function Pulse({
  scope,
  compact,
  food,
  onSignIn,
  hideEmpty,
}: {
  scope: string;
  compact?: boolean;
  food?: boolean;
  onSignIn?: () => void;
  hideEmpty?: boolean;
}) {
  const report = useCloud((s) => s.reports[scope]);
  const ready = useCloud((s) => s.ready);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const classroom = scope.includes(":room:");
  const options = classroom
    ? ["Empty", "Studying", "In class", "Locked"]
    : food
    ? ["No line", "5 min", "10 min", "15+ min"]
    : ["Quiet", "Moderate", "Busy", "Packed"];
  const status = report ? (
    <>
      <StatusLabel value={report.status} /> · {report.votes} recent {report.votes === 1 ? "report" : "reports"}
    </>
  ) : (
    "No recent reports"
  );
  if (compact) return !report && hideEmpty ? null : <span className="q-note block">{status}</span>;
  if (!auth)
    return (
      <p className="q-note">
        {classroom ? "Schedule unknown · Check the room before settling in." : "Community reports are offline."}
      </p>
    );
  async function send(value: string) {
    if (busy) return;
    if (!ready || !value) {
      onSignIn?.();
      useGame.getState().setPanel("profile");
      return;
    }
    setBusy(true);
    setNote("Sending…");
    const owner = useCloud.getState().session?.user.id;
    try {
      const { data, error } = await database().rpc("quest_report", { location_key: scope, answer: value });
      if (error) throw error;
      useCloud.setState((s) => ({ refresh: s.refresh + 1 }));
      if (owner !== useCloud.getState().session?.user.id) return;
      if (data >= 0) {
        const reports = useGame.getState().reports + 1;
        useGame.setState({ reports });
        if ([1, 25, 100].includes(reports))
          useGame.getState().pushToast({
            title: reports === 1 ? "Campus scout" : reports === 25 ? "Local guide" : "Community hero",
            body: "Badge unlocked · " + reports + " reports",
            tone: "unlock",
          });
      }
      if (data > 0) {
        useGame.getState().awardXp(data, "Community report");
        useGame.getState().pushToast({ title: "+" + data + " XP · Thanks for helping!", tone: "xp" });
      }
      setNote(
        data < 0
          ? "Already reported recently. Try again in 30 minutes."
          : "Saved · " + (tones[value]?.[1] ?? value) + (data > 0 ? " · +" + data + " XP" : "")
      );
    } catch {
      setNote("Couldn’t submit. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold">
        {food ? "How long is the line?" : classroom ? "What’s happening here?" : "How busy is it?"}
      </p>
      <p className="q-note" aria-live="polite">
        {status}
      </p>
      <div className={food ? "flex flex-wrap gap-1" : "grid grid-cols-2 gap-2"}>
        {options.map((option) => (
          <button
            className="q-chip border border-line bg-surface-solid! hover:bg-accent-soft! px-2! min-h-11!"
            disabled={busy}
            key={option}
            onClick={() => send(option)}
          >
            <StatusLabel value={option} />
          </button>
        ))}
      </div>
      <p className="q-note" role="status">
        {note ||
          (ready ? (
            "+10 XP per report · up to 5 per day"
          ) : (
            <button className="q-link min-h-8" onClick={() => send("")}>
              Sign in to report and earn XP →
            </button>
          ))}
      </p>
    </div>
  );
}
