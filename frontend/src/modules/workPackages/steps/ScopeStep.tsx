import { useCurrentUser } from "../../../auth/useCurrentUser";
import { Badge, Button, Card, Checkbox, TextArea } from "../../../components/ui";
import { COMBINED_CODE, SCOPE_FIELDS, sortCodes, uid } from "../../../domain/factory";
import { buildScope, finalizeEdits, visibleScopeItems } from "../../../domain/render";
import type { TemplateLibrary } from "../../../domain/templates";
import type { ScopeItem } from "../../../domain/types";
import { ItemRow } from "../../../features/deviations/ItemRow";
import { useWorkPackage } from "../useWorkPackage";

const FIELD_LABEL = Object.fromEntries(SCOPE_FIELDS.map((f) => [f.field, f.label]));

export function ScopeStep({ wpId, lib }: { wpId: string; lib: TemplateLibrary }) {
  const { wp, updateWp, readOnly } = useWorkPackage(wpId);
  const me = useCurrentUser();
  if (!wp) return null;
  const user = me.data?.name ?? "";
  const items = visibleScopeItems(wp);
  const pending = items.filter((s) => s.status !== "template" && !s.reason.trim());

  const patch = (key: string) => (changes: Partial<ScopeItem>) => updateWp((w) => {
    const s = w.scopeItems.find((x) => x.key === key);
    if (s) Object.assign(s, changes);
    w.scopeReviewed = false;
  });
  const remove = (key: string) => () => updateWp((w) => { w.scopeItems = w.scopeItems.filter((x) => x.key !== key); });
  const addExclusion = (code: string) => updateWp((w) => {
    w.scopeItems.push({ key: `${code}-exclusion-${uid()}`, templateCode: code, field: "exclusions", templateText: "", text: "",
      status: "added", reason: "", confirmed: false, editedBy: user, editedAt: new Date().toISOString() });
    w.scopeReviewed = false;
  });

  const groups = wp.mode === "COMBINED"
    ? [...sortCodes(wp.templateCodes).map((c) => ({ code: c, title: `${c} · ${lib.templates.find((t) => t.code === c)?.name}` })),
      { code: COMBINED_CODE, title: "Standards (COMBINED – fixed text)" }]
    : sortCodes(wp.templateCodes).map((c) => ({ code: c, title: `${c} · ${lib.templates.find((t) => t.code === c)?.name}` }));

  return (
    <>
      <Card title="1. Scope of Work" actions={<Badge tone="grey">Pencil = edit · Trash = delete · every change needs a reason</Badge>}>
        <p className="muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>
          Template text is shown as-is. Any change is a deviation from the template and needs a reason. Changes and reasons are saved
          automatically when you leave the field and appear in the deviation tracker straight away. Tick “Done” at the end of the page when the section is complete.
        </p>
        {groups.map((g) => (
          <div key={g.code} className="mb">
            {groups.length > 1 && <h4>{g.title}</h4>}
            <div className="item-list">
              {SCOPE_FIELDS.flatMap(({ field }) => items.filter((s) => s.templateCode === g.code && s.field === field)).map((s) => (
                <ItemRow key={s.key} item={s} user={user} readOnly={readOnly}
                  idLabel={<strong>{FIELD_LABEL[s.field]}</strong>}
                  view={<div style={{ whiteSpace: "pre-wrap" }}>{s.text || <span className="muted">(empty)</span>}</div>}
                  editor={<TextArea rows={4} value={s.text} onChange={(v) => patch(s.key)({ text: v })} placeholder="Scope text" autoFocus />}
                  changed={(i) => i.text.trim() !== i.templateText.trim()}
                  resetFields={{ text: s.templateText }}
                  actions={{ patch: patch(s.key), remove: remove(s.key) }} />
              ))}
            </div>
            {g.code !== COMBINED_CODE && !readOnly && (
              <Button size="sm" variant="secondary" className="mt" onClick={() => addExclusion(g.code)}>+ Add exclusion</Button>
            )}
          </div>
        ))}
      </Card>

      <Card title="Rendered “1. Scope of Work”">
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th style={{ width: 150 }}>Classification</th><th>Description</th></tr></thead>
            <tbody>
              {buildScope(wp, lib).map((r) => <tr key={r.label}><td><strong>{r.label}</strong></td><td style={{ whiteSpace: "pre-wrap" }}>{r.lines.join("\n")}</td></tr>)}
            </tbody>
          </table>
        </div>
        {pending.length > 0 && <div className="banner warn mt">{pending.length} change(s) still need a reason before this section can be marked as done.</div>}
        <div className="mt done-bar">
          <Checkbox checked={wp.scopeReviewed} disabled={readOnly || pending.length > 0} label="Done – scope of work reviewed"
            onChange={(on) => updateWp((w) => {
              if (on) finalizeEdits(w.scopeItems, (i) => i.text.trim() !== i.templateText.trim(), (i) => ({ text: i.templateText }));
              w.scopeReviewed = on;
            })} />
        </div>
      </Card>
    </>
  );
}
