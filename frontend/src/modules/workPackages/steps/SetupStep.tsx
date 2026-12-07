import { Badge, Card, Field, TextInput } from "../../../components/ui";
import { syncTemplates } from "../../../domain/factory";
import { TEMPLATE_TYPICAL_USE, type TemplateLibrary } from "../../../domain/templates";
import { useWorkPackage } from "../useWorkPackage";

export function SetupStep({ wpId, lib }: { wpId: string; lib: TemplateLibrary }) {
  const { wp, updateWp, readOnly } = useWorkPackage(wpId);
  if (!wp) return null;
  const changedIn = (code?: string) =>
    [...wp.requirements, ...wp.scopeItems].some((r) => (!code || r.templateCode === code) && r.status !== "template");

  const toggle = (code: string) => {
    const on = wp.templateCodes.includes(code);
    if (wp.mode === "SEPARATE") {
      if (on) return;
      if (changedIn() && !confirm("Switching template discards the scope and requirement changes of the current template. Continue?")) return;
      updateWp((w) => syncTemplates(w, lib, [code]));
      return;
    }
    if (on && changedIn(code) && !confirm(`Remove ${code}? Its scope and requirement changes will be discarded.`)) return;
    updateWp((w) => syncTemplates(w, lib, on ? w.templateCodes.filter((c) => c !== code) : [...w.templateCodes, code]));
  };

  const setMode = (mode: "SEPARATE" | "COMBINED") => {
    if (mode === wp.mode) return;
    if (mode === "SEPARATE" && wp.templateCodes.length > 1) {
      alert("SEPARATE mode holds exactly one template. Remove templates until one is left, or create separate work packages from the list.");
      return;
    }
    updateWp((w) => {
      w.mode = mode;
      syncTemplates(w, lib, w.templateCodes);
    });
  };

  return (
    <>
      <Card title="A1 · Generation mode">
        <div className="chip-select">
          {(["SEPARATE", "COMBINED"] as const).map((m) => (
            <div key={m} className={`opt ${wp.mode === m ? "on" : ""}`} onClick={() => !readOnly && setMode(m)}>
              <strong>{m}</strong>
              <small>{m === "SEPARATE" ? "One complete work package for one template." : "One work package merging all selected templates; FR/TR IDs use the template code (FR-WAN-01…)."}</small>
            </div>
          ))}
        </div>
        {wp.mode === "COMBINED" && (
          <Field label="COMBINED_TITLE" className="mt" hint="Used in the title and the file name">
            <TextInput value={wp.combinedTitle} disabled={readOnly} onChange={(v) => updateWp((w) => { w.combinedTitle = v; })} />
          </Field>
        )}
      </Card>
      <Card title="A2 · Selected Page-2 templates" actions={<Badge tone="grey">Processed in order T1 → T8</Badge>}>
        <div className="chip-select">
          {lib.templates.map((t) => {
            const on = wp.templateCodes.includes(t.code);
            return (
              <div key={t.code} className={`opt ${on ? "on" : ""}`} onClick={() => !readOnly && toggle(t.code)}>
                <div className="row between"><strong>{t.code} · {t.name}</strong><input type="checkbox" readOnly checked={on} /></div>
                <small>{TEMPLATE_TYPICAL_USE[t.code]}</small>
                <div className="muted" style={{ fontSize: "0.72rem", marginTop: 4 }}>Source: {t.sourceFile}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
