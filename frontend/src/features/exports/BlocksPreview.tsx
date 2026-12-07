import { Fragment, type ReactNode } from "react";
import type { ExportModel } from "../../domain/exportModel";
import { useLayoutUrl } from "../../modules/overview/useLayoutUrl";

const isPlaceholder = (t: string) => /^\[[^\]]+\]$/.test(t.trim());
const Text = ({ t }: { t: string }) => (isPlaceholder(t) ? <span className="placeholder">{t}</span> : <>{t}</>);

function LayoutImage({ projectId, documentId }: { projectId: string; documentId: string }) {
  const url = useLayoutUrl(projectId, documentId);
  return url ? <img className="layout-img" src={url} alt="Floor layout" /> : <p><span className="placeholder">[Insert floor layout]</span></p>;
}

/** Renders an export model page by page with the document look (B12). Same input as the Word/PDF/Excel export. */
export function BlocksPreview({ model, projectId, header }: { model: ExportModel; projectId: string; header?: ReactNode }) {
  const total = model.sections.length;
  return (
    <>
      {header}
      {model.sections.map((s, si) => (
        <div key={si} className={`doc-page ${model.orientation === "landscape" ? "landscape" : ""}`}>
          <div className="doc-head"><img src="/maersk-logo.png" alt="Maersk" /><span className="muted">{s.name}</span></div>
          {s.blocks.map((b, bi) => {
            switch (b.type) {
              case "heading":
                return b.level === 1 ? <h1 key={bi} className="doc-title">{b.text}</h1> : b.level === 2 ? <h2 key={bi}>{b.text}</h2> : <h3 key={bi}>{b.text}</h3>;
              case "paragraph":
                return <p key={bi} style={{ fontWeight: b.bold ? 700 : undefined, fontStyle: b.italic ? "italic" : undefined, whiteSpace: "pre-wrap" }}><Text t={b.text} /></p>;
              case "image":
                return <LayoutImage key={bi} projectId={projectId} documentId={b.documentId} />;
              case "table":
              case "plan": {
                const widths = b.widths ?? [];
                const total = widths.reduce((a, x) => a + x, 0);
                const ncols = b.columns?.length || Math.max(...b.rows.map((r) => (r.cells ?? []).reduce((a, c) => a + (c.colspan ?? 1), 0)), 1);
                return (
                  <table key={bi}>
                    {b.columns && b.columns.length > 0 && (
                      <thead><tr>{b.columns.map((c, i) => <th key={i} style={total ? { width: `${(widths[i]! / total) * 100}%` } : undefined}>{c}</th>)}</tr></thead>
                    )}
                    <tbody>
                      {b.rows.map((r, ri) => r.band
                        ? <tr key={ri} className="band"><td colSpan={ncols}>{r.band}</td></tr>
                        : (
                          <tr key={ri} className={r.kind === "sub" ? "sub" : undefined}>
                            {(r.cells ?? []).map((c, ci) => (
                              <td key={ci} colSpan={c.colspan} className={c.label ? "label" : undefined}>
                                {c.text.split("\n").map((line, li) => <Fragment key={li}>{li > 0 && <br />}<Text t={line} /></Fragment>)}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                );
              }
              default:
                return null;
            }
          })}
          <footer><span>Classification: Internal</span><span>Page {si + 1} of {total}</span></footer>
        </div>
      ))}
    </>
  );
}
