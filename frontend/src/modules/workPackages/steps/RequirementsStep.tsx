import { Fragment } from "react";
import { useCurrentUser } from "../../../auth/useCurrentUser";
import { Badge, Button, Card, Checkbox, TextArea } from "../../../components/ui";
import { toCanonicalLetters, toDisplayLetters } from "../../../domain/appendix";
import { sortCodes, uid } from "../../../domain/factory";
import { buildRequirements, finalizeEdits, finalRequirementIds, orderedRequirements } from "../../../domain/render";
import type { TemplateLibrary } from "../../../domain/templates";
import type { Requirement } from "../../../domain/types";
import { ItemRow } from "../../../features/deviations/ItemRow";
import { useWorkPackage } from "../useWorkPackage";

export function RequirementsStep({ wpId, lib }: { wpId: string; lib: TemplateLibrary }) {
  const { wp, updateWp, readOnly } = useWorkPackage(wpId);
  const me = useCurrentUser();
  if (!wp) return null;
  const user = me.data?.name ?? "";
  const deleted = wp.deletedAppendices ?? [];
  const ids = finalRequirementIds(wp, lib);
  const counts = { edited: 0, deleted: 0, added: 0 } as Record<string, number>;
  wp.requirements.forEach((r) => { if (r.status !== "template") counts[r.status]++; });
  const pending = wp.requirements.filter((r) => r.status !== "template" && !r.reason.trim());

  const patch = (key: string) => (changes: Partial<Requirement>) => updateWp((w) => {
    const r = w.requirements.find((x) => x.key === key);
    if (r) Object.assign(r, changes);
    w.requirementsReviewed = false;
  });
  const remove = (key: string) => () => updateWp((w) => { w.requirements = w.requirements.filter((r) => r.key !== key); });
  const add = (code: string, kind: "FR" | "TR") => updateWp((w) => {
    const req: Requirement = { key: `ADD-${uid()}`, templateCode: code, kind, originalId: "", templateText: "", text: "The solution shall ",
      status: "added", reason: "", confirmed: false, editedBy: user, editedAt: new Date().toISOString() };
    const lastIdx = w.requirements.map((r) => r.templateCode === code && r.kind === kind).lastIndexOf(true);
    w.requirements.splice(lastIdx + 1, 0, req);
    w.requirementsReviewed = false;
  });

  return (
    <>
      <Card title="2. Requirements" actions={
        <>
          <Badge tone="amber">Edited {counts.edited}</Badge>
          <Badge tone="red">Deleted {counts.deleted}</Badge>
          <Badge tone="green">Added {counts.added}</Badge>
        </>
      }>
        <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>
          Use the pencil to edit a requirement and the trash icon to delete it. Every change needs a reason and is tracked as a deviation
          from the template – saved automatically when you leave the field. Final IDs are renumbered automatically; appendix letters follow the appendix (re-lettered after deletions).
        </p>
      </Card>

      {sortCodes(wp.templateCodes).map((code) => {
        const t = lib.templates.find((x) => x.code === code);
        if (!t) return null;
        return (
          <Card key={code} title={`${code} · ${t.name}`}>
            {(["FR", "TR"] as const).map((kind) => (
              <Fragment key={kind}>
                <div className="row between" style={{ margin: "0.5rem 0" }}>
                  <h4 style={{ margin: 0 }}>{kind === "FR" ? "2.1 Functional requirements" : "2.2 Technical requirements"}</h4>
                  {!readOnly && <Button size="sm" variant="secondary" onClick={() => add(code, kind)}>+ Add {kind}</Button>}
                </div>
                <div className="item-list mb">
                  {orderedRequirements(wp, code, kind).map((r) => (
                    <ItemRow key={r.key} item={r} user={user} readOnly={readOnly}
                      idLabel={<><strong>{ids[r.key] ?? "–"}</strong>{r.originalId && <small className="muted">template {r.originalId}</small>}</>}
                      view={<div>{toDisplayLetters(r.text, deleted)}</div>}
                      editor={<TextArea rows={3} value={toDisplayLetters(r.text, deleted)} autoFocus
                        onChange={(v) => patch(r.key)({ text: toCanonicalLetters(v, deleted) })} />}
                      changed={(i) => i.text.trim() !== i.templateText.trim()}
                      resetFields={{ text: r.templateText }}
                      actions={{ patch: patch(r.key), remove: remove(r.key) }} />
                  ))}
                </div>
              </Fragment>
            ))}
          </Card>
        );
      })}

      <Card title="Rendered requirements">
        {(["FR", "TR"] as const).map((kind) => (
          <div key={kind} className="table-wrap mb">
            <table className="data">
              <thead><tr><th style={{ width: 110 }}>ID</th><th>{kind === "FR" ? "2.1 Functional Requirements" : "2.2 Technical Requirements"}</th></tr></thead>
              <tbody>
                {buildRequirements(wp, lib, kind).map((r, i) => r.header
                  ? <tr key={i} className="group"><td colSpan={2}>{r.text}</td></tr>
                  : <tr key={i}><td><strong>{r.id}</strong></td><td>{r.text}</td></tr>)}
              </tbody>
            </table>
          </div>
        ))}
        {pending.length > 0 && <div className="banner warn mb">{pending.length} change(s) still need a reason before this section can be marked as done.</div>}
        <div className="done-bar">
          <Checkbox checked={wp.requirementsReviewed} disabled={readOnly || pending.length > 0} label="Done – all functional and technical requirements reviewed"
            onChange={(on) => updateWp((w) => {
              if (on) finalizeEdits(w.requirements, (i) => i.text.trim() !== i.templateText.trim(), (i) => ({ text: i.templateText }));
              w.requirementsReviewed = on;
            })} />
        </div>
      </Card>
    </>
  );
}
