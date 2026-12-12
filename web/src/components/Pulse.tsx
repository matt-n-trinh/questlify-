"use client";

import { useState } from "react";
import { useGame } from "@/store/game";
import { auth, database, useCloud } from "@/lib/cloud";

export function Pulse({ scope, compact, food }: { scope: string; compact?: boolean; food?: boolean }) {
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
  const status = report
    ? report.status + " · " + report.votes + " recent " + (report.votes === 1 ? "report" : "reports")
    : "No recent reports";
  if (compact)
    return (
      <span className={report?.status === "Empty" ? "block text-xs text-success" : "q-note block"}>{status}</span>
    );
  if (!auth)
    return (
      <p className="q-note">
        {classroom ? "Schedule unknown · Check the room before settling in." : "Community reports are offline."}
      </p>
    );
  async function send(value: string) {
    if (busy) return;
    if (!ready) {
      useGame.getState().setPanel("profile");
      return;
    }
    setBusy(true);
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
      setNote(data < 0 ? "Already reported recently. Try again in 30 minutes." : "Thanks! Report saved.");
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
      <div className="flex flex-wrap gap-1">
        {options.map((option) => (
          <button className="q-chip px-2!" disabled={busy} key={option} onClick={() => send(option)}>
            {option}
          </button>
        ))}
      </div>
      <p className="q-note" role="status">
        {note || (ready ? "+10 XP per report · up to 5 per day" : "Sign in to report and earn XP")}
      </p>
    </div>
  );
}
