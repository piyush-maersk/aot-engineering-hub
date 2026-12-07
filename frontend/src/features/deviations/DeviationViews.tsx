import { Fragment, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTemplateLibrary } from "../../api/queries";
import { Badge, Card, EmptyState, Loading, Select, fmtDateTime } from "../../components/ui";
import { deviationsExport } from "../../domain/exportModel";
import { liveDeviations, type LiveDeviation } from "../../domain/render";
import type { DeviationEntry } from "../../domain/types";
import { ExportControls } from "../exports/ExportControls";
import { useProjectStore } from "../../store/projectStore";

const TONE = { Edited: "amber", Deleted: "red", Added: "green" } as const;

function TextDiff({ before, after }: { before: string; after: string }) {
  return (
    <div className="diff">
      {before && <div className="diff-old"><small>Template</small>{before}</div>}
      {after && <div className="diff-new"><small>New</small>{after}</div>}
    </div>
  );
}

export function DeviationTable({ entries, showWp }: { entries: DeviationEntry[]; showWp?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!entries.length) return <EmptyState title="No registered deviations">Deviations are registered when a work package is previewed or exported.</EmptyState>;
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr><th>ID</th>{showWp && <th>WP</th>}<th>Section</th><th>Item</th><th>Change</th><th style={{ minWidth: 220 }}>Reason</th><th>Changed by</th><th>Registered</th><th /></tr></thead>
        <tbody>
          {entries.map((e) => (
            <Fragment key={e.id}>
              <tr className={e.status === "Reverted" ? "reverted" : undefined}>
                <td><strong>{e.id}</strong></td>
                {showWp && <td>{e.wpId}</td>}
                <td>{e.section}</td>
                <td>{e.itemRef}</td>
                <td><Badge tone={TONE[e.changeType]}>{e.changeType}</Badge>{e.status === "Reverted" && <> <Badge tone="grey">Reverted</Badge></>}</td>
                <td>{e.reason}</td>
                <td>{e.changedBy}</td>
                <td><small>{fmtDateTime(e.registeredAt)}<br />{e.registeredVia} · {e.registeredBy}</small></td>
                <td><button className="btn ghost sm" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? "Hide" : "Text"}</button></td>
              </tr>
              {open === e.id && (
                <tr><td colSpan={showWp ? 9 : 8} style={{ background: "var(--blue-50)" }}><TextDiff before={e.templateText} after={e.newText} /></td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PendingList({ live, registered }: { live: LiveDeviation[]; registered: DeviationEntry[] }) {
  const pending = live.filter((d) => {
    const e = registered.find((x) => x.key.endsWith(`:${d.key}`) && x.status === "Active");
    return !e || e.newText !== d.newText || e.reason !== d.reason || e.changeType !== d.changeType;
  });
  if (!pending.length) return <div className="muted">All current changes are registered.</div>;
  return (
    <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
      {pending.map((d) => (
        <li key={d.key}>
          <Badge tone={TONE[d.changeType]}>{d.changeType}</Badge> {d.section} · {d.itemRef}{" "}
          {d.missingReason ? <span style={{ color: "var(--red)" }}>– reason missing</span> : d.unconfirmed ? <span style={{ color: "#8a5d00" }}>– not confirmed as done</span> : <span className="muted">– registered on next preview/export</span>}
        </li>
      ))}
    </ul>
  );
}

/** Work package step: flagged changes of this WP + its registered deviations. */
export function WorkPackageDeviations({ wpId }: { wpId: string }) {
  const doc = useProjectStore((s) => s.doc);
  const lib = useTemplateLibrary();
  if (!doc || !lib.data) return <Loading />;
  const wp = doc.artefacts.workPackages.find((w) => w.id === wpId);
  if (!wp) return null;
  const entries = doc.artefacts.deviationRegister.filter((e) => e.wpId === wpId);
  return (
    <>
      <Card title="Flagged changes (not yet registered)">
        <PendingList live={liveDeviations(wp, lib.data)} registered={entries} />
      </Card>
      <Card title={`Deviation tracker – ${wpId}`} actions={<Badge>{entries.filter((e) => e.status === "Active").length} active</Badge>}>
        <DeviationTable entries={entries} />
      </Card>
    </>
  );
}

/** Project tab: all registered deviations across work packages. */
export function DeviationsView() {
  const { projectId = "" } = useParams();
  const doc = useProjectStore((s) => s.doc);
  const [wpFilter, setWpFilter] = useState("All");
  const [status, setStatus] = useState("Active");
  const [section, setSection] = useState("All");
  const entries = useMemo(() => (doc?.artefacts.deviationRegister ?? []).filter((e) =>
    (wpFilter === "All" || e.wpId === wpFilter) && (status === "All" || e.status === status) && (section === "All" || e.section === section)),
  [doc, wpFilter, status, section]);
  if (!doc) return null;
  const all = doc.artefacts.deviationRegister;
  const sections = [...new Set(all.map((e) => e.section))].sort();

  return (
    <Card title="Deviation tracker" actions={
      <ExportControls compact projectId={projectId} build={() => deviationsExport(doc, entries)} disabled={!entries.length} />
    }>
      <p className="muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>
        Every change to the template text of a work package (Scope of Work, Functional and Technical Requirements, Deliverables) with its reason.
        Changes are flagged in the editor and registered here when the work package is previewed or exported.
      </p>
      <div className="row mb">
        <Select value={wpFilter} onChange={setWpFilter} options={[{ value: "All", label: "All work packages" }, ...doc.artefacts.workPackages.map((w) => ({ value: w.id, label: w.id }))]} style={{ width: 190 }} />
        <Select value={section} onChange={setSection} options={[{ value: "All", label: "All sections" }, ...sections.map((s) => ({ value: s, label: s }))]} style={{ width: 230 }} />
        <Select value={status} onChange={setStatus} options={[{ value: "Active", label: "Active" }, { value: "Reverted", label: "Reverted" }, { value: "All", label: "Active + reverted" }]} style={{ width: 170 }} />
        {doc.artefacts.workPackages.length > 0 && <span className="muted">Open a work package: {doc.artefacts.workPackages.map((w) => <Link key={w.id} to={`../work-packages/${w.id}/deviations`} style={{ marginRight: 8 }}>{w.id}</Link>)}</span>}
      </div>
      <DeviationTable entries={entries} showWp />
    </Card>
  );
}
