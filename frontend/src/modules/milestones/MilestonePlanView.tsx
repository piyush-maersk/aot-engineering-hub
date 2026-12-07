import { Fragment, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalcIcon, LockIcon, TrashIcon, UndoIcon } from "../../components/icons";
import { Badge, Button, Card, EmptyState, Select, TextInput } from "../../components/ui";
import { milestonePlanExport } from "../../domain/exportModel";
import { newActivity } from "../../domain/factory";
import {
  addDays, bandOf, barRange, barStatus, BANDS, computeDueDates, ganttWindow, isCalculated, isOverdue, MILESTONES, milestoneName,
  ruleLabel, STATUS_PROGRESS,
} from "../../domain/milestones";
import { milestonePlanProgress, milestoneRag } from "../../domain/progress";
import { fmtDate } from "../../domain/render";
import { MS_STATUSES, type MilestoneActivity, type MsStatus } from "../../domain/types";
import { ExportControls } from "../../features/exports/ExportControls";
import { useProjectStore } from "../../store/projectStore";

const STATUS_TONE: Record<MsStatus, "green" | "amber" | "grey" | undefined> = {
  Complete: "green", "In Progress": undefined, "Not Started": "grey", "Not Applicable": "grey",
};

export function MilestonePlanView() {
  const { projectId = "" } = useParams();
  const { doc, update, saveState } = useProjectStore();
  const readOnly = saveState === "readonly";
  const [view, setView] = useState<"table" | "gantt">("table");
  const [milestone, setMilestone] = useState("All");
  const [search, setSearch] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);

  const activities = doc?.artefacts.milestonePlan.activities ?? [];
  const overview = doc?.artefacts.overview;
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => (milestone === "All" || a.milestone === milestone) && (!overdueOnly || isOverdue(a)) &&
      (!q || [a.activity, a.responsible, a.supportedBy, a.comments].some((v) => v?.toLowerCase().includes(q))));
  }, [activities, milestone, search, overdueOnly]);

  if (!doc || !overview) return null;
  const targets = overview.engineeringMilestones;
  const bm = overview.businessMilestones;
  const overall = milestonePlanProgress(activities);
  const missingDates = !bm.loiAward || !bm.gld || !targets["MS1.2"] || !targets.MS2 || !targets.MS4;

  const patch = (id: string, changes: Partial<MilestoneActivity>) => update((x) => {
    const a = x.artefacts.milestonePlan.activities.find((r) => r.id === id);
    if (a) Object.assign(a, changes);
  });
  const setDue = (a: MilestoneActivity, value: string) =>
    patch(a.id, isCalculated(a) ? { dueDate: value, dueOverridden: true } : { dueDate: value });
  const resetDue = (a: MilestoneActivity) => {
    const calculated = computeDueDates(activities.map((x) => (x.id === a.id ? { ...x, dueOverridden: false } : x)), overview)[a.id] ?? "";
    patch(a.id, { dueOverridden: false, dueDate: calculated });
  };
  const add = (ms: string) => update((x) => {
    const list = x.artefacts.milestonePlan.activities;
    const created = newActivity(list, ms);
    const last = list.map((r) => r.milestone === ms).lastIndexOf(true);
    const firstLater = list.findIndex((r) => MILESTONES.findIndex((m) => m.key === r.milestone) > MILESTONES.findIndex((m) => m.key === ms));
    list.splice(last >= 0 ? last + 1 : firstLater >= 0 ? firstLater : list.length, 0, created);
  });
  const remove = (a: MilestoneActivity) => {
    const dependants = activities.filter((x) => x.rule?.type === "after" && x.rule.ref === a.id);
    const warn = dependants.length ? `\n\n${dependants.map((d) => `#${d.number}`).join(", ")} are calculated from this activity and will become manual.` : "";
    if (!confirm(`Delete #${a.number} "${a.activity}"?${warn}`)) return;
    update((x) => {
      x.artefacts.milestonePlan.activities = x.artefacts.milestonePlan.activities.filter((r) => r.id !== a.id);
      for (const r of x.artefacts.milestonePlan.activities) if (r.rule?.type === "after" && r.rule.ref === a.id) r.rule = { type: "manual" };
    });
  };

  const msSummary = MILESTONES.map((m) => {
    const rows = activities.filter((a) => a.milestone === m.key && STATUS_PROGRESS[a.status] !== null);
    const progress = rows.length ? rows.reduce((s, a) => s + (STATUS_PROGRESS[a.status] ?? 0), 0) / rows.length : 0;
    return { ...m, rows: rows.length, progress, target: targets[m.key] ?? "", rag: milestoneRag(targets[m.key] ?? "", progress) };
  });

  return (
    <div className="stack" style={{ gap: "1rem" }}>
      {missingDates && (
        <div className="banner">
          <span>Due dates are prefilled from the project timelines (LOI/ Award, Site access, GLD and MS1.1 – MS6). Some dates are still empty.</span>
          <Link to={`/projects/${projectId}/info`} className="btn secondary sm">Enter timeline dates</Link>
        </div>
      )}

      <Card title="Milestones" actions={<span className="muted">Overall {Math.round(overall.progress)}% · {overall.done}/{overall.tasks} complete · {overall.overdue} overdue</span>}>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
          {msSummary.map((m) => (
            <div key={m.key} className={`card flat clickable ${milestone === m.key ? "selected" : ""}`} style={{ padding: "0.7rem" }}
              onClick={() => setMilestone(milestone === m.key ? "All" : m.key)}>
              <div className="row between"><strong style={{ color: "var(--navy)" }}>{m.key}</strong><span className={`dot ${m.rag}`} title={`RAG: ${m.rag}`} /></div>
              <div className="muted" style={{ fontSize: "0.75rem", minHeight: 30 }}>{m.name.replace(m.key, "").trim()}</div>
              <div className="progress sm"><span style={{ width: `${m.progress}%` }} /></div>
              <div className="row between" style={{ fontSize: "0.75rem", marginTop: 4 }}>
                <span>{m.rows ? `${Math.round(m.progress)}%` : "–"}</span>
                <span className="muted">{m.target ? fmtDate(m.target) : "no date"}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="row between">
        <div className="row">
          <div className="segmented" role="radiogroup" aria-label="View">
            <button className={view === "table" ? "on" : ""} onClick={() => setView("table")}>Table</button>
            <button className={view === "gantt" ? "on" : ""} onClick={() => setView("gantt")}>Gantt</button>
          </div>
          <Select value={milestone} onChange={setMilestone} options={[{ value: "All", label: "All milestones" }, ...MILESTONES.map((m) => ({ value: m.key, label: m.name }))]} style={{ width: 260 }} aria-label="Milestone" />
          <input placeholder="Search activity, responsible, comments…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 250 }} />
          <label className="check"><input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only</label>
        </div>
        <ExportControls compact projectId={projectId} build={() => milestonePlanExport(doc)} disabled={!activities.length} />
      </div>

      {activities.length === 0 ? (
        <Card><EmptyState title="Milestone plan is empty" action={!readOnly && <Button onClick={() => add("MS1.1")}>Add first activity</Button>} /></Card>
      ) : view === "gantt" ? (
        <Gantt activities={visible} />
      ) : (
        <div className="table-wrap" style={{ maxHeight: "72vh" }}>
          <table className="data plan">
            <thead>
              <tr>
                <th style={{ width: 36 }}>#</th>
                <th style={{ minWidth: 230 }}>Activity</th>
                <th style={{ minWidth: 130 }}>Responsible</th>
                <th style={{ minWidth: 150 }}>Supported by</th>
                <th style={{ width: 80 }}>Duration (days)</th>
                <th style={{ minWidth: 170 }}>Due Date</th>
                <th>Planned Complete</th>
                <th>Actual Complete</th>
                <th style={{ minWidth: 140 }}>Status</th>
                <th style={{ minWidth: 200 }}>Comments</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {BANDS.map((band) => {
                const bandRows = visible.filter((a) => bandOf(a.milestone) === band.label);
                const showBand = milestone === "All" ? true : (band.milestones as readonly string[]).includes(milestone);
                if (!showBand) return null;
                return (
                  <Fragment key={band.key}>
                    <tr className="phase"><td colSpan={11}>{band.label}</td></tr>
                    {(band.milestones as readonly string[]).filter((m) => milestone === "All" || m === milestone).map((ms) => {
                      const rows = bandRows.filter((a) => a.milestone === ms);
                      return (
                        <Fragment key={ms}>
                          <tr className="group">
                            <td colSpan={11}>
                              <div className="row between">
                                <span>{milestoneName(ms)}{targets[ms] ? <span className="muted" style={{ fontWeight: 400 }}> · {ms} date {fmtDate(targets[ms])}</span> : null}</span>
                                {!readOnly && <Button variant="ghost" size="sm" onClick={() => add(ms)}>+ Add activity</Button>}
                              </div>
                            </td>
                          </tr>
                          {rows.map((a) => (
                            <ActivityRow key={a.id} a={a} all={activities} readOnly={readOnly}
                              patch={(c) => patch(a.id, c)} setDue={(v) => setDue(a, v)} resetDue={() => resetDue(a)} remove={() => remove(a)} />
                          ))}
                        </Fragment>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <small className="muted">
        <CalcIcon width={12} height={12} /> calculated from the timelines or another activity ·{" "}
        <LockIcon width={12} height={12} /> changed manually (use reset to return to the calculated date) · Hypercare rows use GLD + 30 days when Automation is YES, + 7 days when NO.
      </small>
    </div>
  );
}

function ActivityRow({ a, all, readOnly, patch, setDue, resetDue, remove }: {
  a: MilestoneActivity; all: MilestoneActivity[]; readOnly: boolean;
  patch: (c: Partial<MilestoneActivity>) => void; setDue: (v: string) => void; resetDue: () => void; remove: () => void;
}) {
  const overview = useProjectStore((s) => s.doc?.artefacts.overview);
  const overdue = isOverdue(a);
  const calculated = isCalculated(a);
  const rule = overview ? ruleLabel(a.rule, all, overview) : "";
  return (
    <tr className={overdue ? "overdue" : undefined}>
      <td className="num">{a.number}</td>
      <td><TextInput className="input-sm" value={a.activity} disabled={readOnly} onChange={(v) => patch({ activity: v })} /></td>
      <td><TextInput className="input-sm" value={a.responsible} disabled={readOnly} onChange={(v) => patch({ responsible: v })} /></td>
      <td><TextInput className="input-sm" value={a.supportedBy} disabled={readOnly} onChange={(v) => patch({ supportedBy: v })} /></td>
      <td><TextInput className="input-sm" value={a.durationDays} disabled={readOnly} inputMode="numeric" onChange={(v) => patch({ durationDays: v.replace(/[^\d]/g, "") })} /></td>
      <td>
        <div className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
          <input type="date" className="input-sm" value={a.dueDate} disabled={readOnly} onChange={(e) => setDue(e.target.value)}
            style={overdue ? { borderColor: "var(--red)", color: "var(--red)" } : undefined} />
          {calculated && !a.dueOverridden && <span className="rule-icon" title={`Calculated: ${rule}`}><CalcIcon /></span>}
          {calculated && a.dueOverridden && (
            <>
              <span className="rule-icon locked" title={`Changed manually. Calculated rule: ${rule}`}><LockIcon /></span>
              {!readOnly && <button className="icon-btn" title={`Reset to calculated (${rule})`} onClick={resetDue}><UndoIcon /></button>}
            </>
          )}
        </div>
        <small className="muted rule-label">{calculated ? rule : "manual entry"}</small>
      </td>
      <td><input type="date" className="input-sm" value={a.plannedCompleteDate} disabled={readOnly} onChange={(e) => patch({ plannedCompleteDate: e.target.value })} /></td>
      <td><input type="date" className="input-sm" value={a.actualCompleteDate} disabled={readOnly}
        onChange={(e) => patch({ actualCompleteDate: e.target.value, ...(e.target.value && a.status !== "Complete" ? { status: "Complete" as const } : {}) })} /></td>
      <td>
        <div className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
          <Select className="input-sm" value={a.status} disabled={readOnly} onChange={(v) => patch({ status: v })} options={MS_STATUSES} />
          {overdue && <Badge tone="red">late</Badge>}
          {!overdue && a.status === "Complete" && <Badge tone={STATUS_TONE.Complete}>✓</Badge>}
        </div>
      </td>
      <td><TextInput className="input-sm" value={a.comments} disabled={readOnly} onChange={(v) => patch({ comments: v })} /></td>
      <td>{!readOnly && <button className="icon-btn danger" title="Delete activity" onClick={remove}><TrashIcon /></button>}</td>
    </tr>
  );
}

const BAR_CLASS: Record<string, string> = {
  Complete: "complete", "In Progress": "progress", "Not Started": "planned", Overdue: "overdue", "Not Applicable": "na",
};

/** Weekly Gantt, like the AOT milestone plan workbook: one column per week, month labels on top. */
function Gantt({ activities }: { activities: MilestoneActivity[] }) {
  const win = ganttWindow(activities);
  if (!win) return <Card><EmptyState title="No dates yet">Enter the timeline dates in Project Information – the Gantt fills in automatically.</EmptyState></Card>;
  const weeks = Array.from({ length: win.weeks }, (_, i) => addDays(win.start, 7 * i));
  const today = new Date().toISOString().slice(0, 10);
  const months: { label: string; span: number }[] = [];
  for (const w of weeks) {
    const label = new Date(`${w}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
    if (months.at(-1)?.label === label) months.at(-1)!.span++;
    else months.push({ label, span: 1 });
  }
  return (
    <div className="table-wrap gantt-wrap" style={{ maxHeight: "72vh" }}>
      <table className="gantt">
        <thead>
          <tr><th className="sticky-col" rowSpan={2}>#</th><th className="sticky-col2" rowSpan={2}>Activity</th>
            {months.map((m, i) => <th key={i} colSpan={m.span} className="month">{m.label}</th>)}</tr>
          <tr>{weeks.map((w) => <th key={w} className={`week ${w <= today && today < addDays(w, 7) ? "today" : ""}`}>{w.slice(8, 10)}</th>)}</tr>
        </thead>
        <tbody>
          {BANDS.map((band) => {
            const rows = activities.filter((a) => bandOf(a.milestone) === band.label);
            if (!rows.length) return null;
            return (
              <Fragment key={band.key}>
                <tr className="band"><td colSpan={weeks.length + 2}>{band.label}</td></tr>
                {rows.map((a) => {
                  const r = barRange(a);
                  const cls = BAR_CLASS[barStatus(a)] ?? "planned";
                  return (
                    <tr key={a.id}>
                      <td className="sticky-col num">{a.number}</td>
                      <td className="sticky-col2" title={`${milestoneName(a.milestone)} · due ${fmtDate(a.dueDate)}`}>{a.activity}</td>
                      {weeks.map((w) => {
                        const on = r && w <= r.end && addDays(w, 6) >= r.start;
                        return <td key={w} className={`cell ${w <= today && today < addDays(w, 7) ? "today" : ""}`}>{on && <span className={`bar ${cls}`} title={`${a.activity}: ${fmtDate(r!.start)} – ${fmtDate(r!.end)} (${a.status})`} />}</td>;
                      })}
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <div className="gantt-legend">
        <span><i className="bar planned" /> Not Started</span><span><i className="bar progress" /> In Progress</span>
        <span><i className="bar complete" /> Complete</span><span><i className="bar overdue" /> Overdue</span><span><i className="bar na" /> Not Applicable</span>
      </div>
    </div>
  );
}
