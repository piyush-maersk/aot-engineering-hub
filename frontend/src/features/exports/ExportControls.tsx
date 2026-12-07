import { useState } from "react";
import { downloadExport } from "../../api/exports";
import { DownloadIcon } from "../../components/icons";
import { Button } from "../../components/ui";
import { FORMAT_LABEL, type ExportFormat, type ExportModel } from "../../domain/exportModel";
import { useProjectStore } from "../../store/projectStore";

/** Format picker + export button. `beforeExport` can register deviations; the document is saved first. */
export function ExportControls({ projectId, build, beforeExport, disabled, disabledReason, compact }: {
  projectId: string;
  build: () => ExportModel;
  beforeExport?: (format: ExportFormat) => void;
  disabled?: boolean;
  disabledReason?: string;
  compact?: boolean;
}) {
  const [format, setFormat] = useState<ExportFormat>("docx");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saveNow = useProjectStore((s) => s.saveNow);

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      beforeExport?.(format);
      await saveNow();
      await downloadExport(projectId, build(), format);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <div className="segmented" role="radiogroup" aria-label="Export format">
          {(Object.keys(FORMAT_LABEL) as ExportFormat[]).map((f) => (
            <button key={f} role="radio" aria-checked={format === f} className={format === f ? "on" : ""} onClick={() => setFormat(f)}>{FORMAT_LABEL[f]}</button>
          ))}
        </div>
        <Button size={compact ? "sm" : undefined} disabled={disabled || busy} onClick={() => void run()} title={disabled ? disabledReason : undefined}>
          <DownloadIcon /> {busy ? "Exporting…" : `Export ${FORMAT_LABEL[format]}`}
        </Button>
      </div>
      {disabled && disabledReason && <small style={{ color: "var(--red)" }}>{disabledReason}</small>}
      {error && <small style={{ color: "var(--red)" }}>{error}</small>}
    </div>
  );
}
