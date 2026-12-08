import { useEffect, useMemo, useRef } from "react";
import { useDocuments } from "../../../api/queries";
import { useCurrentUser } from "../../../auth/useCurrentUser";
import { Badge, Card } from "../../../components/ui";
import { FORMAT_LABEL, workPackageExport } from "../../../domain/exportModel";
import { exportIssues, finalizeWorkPackageEdits, liveDeviations, registerDeviations, remainingPlaceholders } from "../../../domain/render";
import type { TemplateLibrary } from "../../../domain/templates";
import { BlocksPreview } from "../../../features/exports/BlocksPreview";
import { ExportControls } from "../../../features/exports/ExportControls";
import { useProjectStore } from "../../../store/projectStore";
import { useWorkPackage } from "../useWorkPackage";

export function PreviewStep({ wpId, projectId, lib }: { wpId: string; projectId: string; lib: TemplateLibrary }) {
  const { wp, doc, readOnly } = useWorkPackage(wpId);
  const update = useProjectStore((s) => s.update);
  const docs = useDocuments(projectId);
  const me = useCurrentUser();
  const user = me.data?.name ?? "";
  const registeredOnOpen = useRef(false);

  const register = (via: string) => {
    if (!wp || readOnly) return;
    // Commit rows that were left open (with a reason) so the tracker matches what is exported.
    update((d) => {
      const target = d.artefacts.workPackages.find((w) => w.id === wpId);
      if (!target) return;
      finalizeWorkPackageEdits(target);
      registerDeviations(d.artefacts.deviationRegister, wpId, liveDeviations(target, lib), via, user);
    });
  };

  // Previewing registers the current deviations in the tracker (once per visit).
  useEffect(() => {
    if (registeredOnOpen.current || !wp || !me.data) return;
    registeredOnOpen.current = true;
    register("Preview");
  }, [wp, me.data]);

  const model = useMemo(() => (wp && doc ? workPackageExport(doc, wp, lib, docs.data ?? []) : null), [wp, doc, lib, docs.data]);
  if (!wp || !doc || !model) return null;
  const overview = doc.artefacts.overview;
  const gaps = remainingPlaceholders(wp, lib, overview, docs.data ?? []);
  const issues = exportIssues(wp, lib);
  const blocking = issues.filter((i) => i.severity === "blocking");
  const live = liveDeviations(wp, lib);
  const registered = doc.artefacts.deviationRegister.filter((e) => e.wpId === wpId && e.status === "Active").length;

  return (
    <>
      <Card title="Review & export" actions={
        <>
          <Badge tone={gaps.length ? "amber" : "green"}>{gaps.length} placeholders</Badge>
          <Badge tone={live.length ? "amber" : "green"}>{live.length} deviations · {registered} registered</Badge>
        </>
      }>
        <div className="grid cols-2">
          <div>
            <h4>Export the work package</h4>
            <p className="muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>File: <strong>{model.fileName}</strong>. Exporting also registers the current deviations.</p>
            <ExportControls projectId={projectId} build={() => model}
              beforeExport={(f) => register(`Export (${FORMAT_LABEL[f]})`)}
              disabled={blocking.length > 0}
              disabledReason={blocking.length ? `${blocking.length} change(s) need a reason before export.` : undefined} />
          </div>
          <div>
            <h4>Open points</h4>
            {issues.length === 0 && gaps.length === 0 ? <div className="muted">None – all template fields are filled.</div> : (
              <ul style={{ margin: 0, paddingLeft: "1.1rem", maxHeight: 220, overflow: "auto", fontSize: "0.88rem" }}>
                {issues.map((g, i) => <li key={`i${i}`} style={{ color: g.severity === "blocking" ? "var(--red)" : "#8a5d00" }}><strong>{g.section}:</strong> {g.item} – {g.value}</li>)}
                {gaps.map((g, i) => <li key={`g${i}`}><strong>{g.section}:</strong> {g.item} <span style={{ color: "#b06b00", fontWeight: 600 }}>{g.value}</span></li>)}
              </ul>
            )}
          </div>
        </div>
      </Card>
      <BlocksPreview model={model} projectId={projectId} />
    </>
  );
}
