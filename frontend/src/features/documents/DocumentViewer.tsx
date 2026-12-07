import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, fetchBlobUrl } from "../../api/client";
import { useDocuments } from "../../api/queries";
import { DownloadIcon, EyeIcon, FileIcon } from "../../components/icons";
import { Badge, Button, Drawer, EmptyState, Loading } from "../../components/ui";
import type { SourceDocument } from "../../domain/types";

type Preview =
  | { kind: "pdf"; pages: number }
  | { kind: "image" }
  | { kind: "html"; html: string }
  | { kind: "sheets"; sheets: { name: string; rows: string[][] }[]; truncated: boolean }
  | { kind: "text"; text: string }
  | { kind: "unsupported"; error?: string };

const DOC_CSS = `body{font-family:Aptos,Calibri,'Segoe UI',sans-serif;font-size:14px;color:#1d2b36;padding:24px 32px;line-height:1.45}
table{border-collapse:collapse;margin:8px 0;width:100%}td,th{border:1px solid #a6a6a6;padding:4px 6px;vertical-align:top}
img{max-width:100%;height:auto}h1,h2,h3{color:#002b45}`;

export async function downloadDocument(projectId: string, d: SourceDocument) {
  const url = await fetchBlobUrl(`/projects/${projectId}/documents/${d.id}/file`);
  const a = document.createElement("a");
  a.href = url;
  a.download = d.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function BlobImage({ projectId, doc }: { projectId: string; doc: SourceDocument }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let current = "";
    let cancelled = false;
    fetchBlobUrl(`/projects/${projectId}/documents/${doc.id}/file`).then((u) => {
      if (cancelled) URL.revokeObjectURL(u);
      else setUrl((current = u));
    });
    return () => {
      cancelled = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [projectId, doc.id]);
  if (!url) return <Loading text="Loading file…" />;
  return <div className="viewer-image"><img src={url} alt={doc.filename} /></div>;
}

/** One rendered PDF page, fetched when it scrolls into view. */
function PdfPage({ projectId, doc, page }: { projectId: string; doc: SourceDocument; page: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(page < 2);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (visible || !ref.current) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "600px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    let current = "";
    let cancelled = false;
    fetchBlobUrl(`/projects/${projectId}/documents/${doc.id}/pages/${page}`).then((u) => {
      if (cancelled) URL.revokeObjectURL(u);
      else setUrl((current = u));
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [visible, projectId, doc.id, page]);
  return (
    <div ref={ref} className="pdf-page">
      {url ? <img src={url} alt={`Page ${page + 1}`} /> : <div className="pdf-placeholder"><span className="spinner" /></div>}
      <small className="muted">Page {page + 1}</small>
    </div>
  );
}

function PdfView({ projectId, doc, pages }: { projectId: string; doc: SourceDocument; pages: number }) {
  const [zoom, setZoom] = useState(100);
  const openNative = async () => {
    const url = await fetchBlobUrl(`/projects/${projectId}/documents/${doc.id}/file`);
    window.open(url, "_blank", "noopener");
  };
  return (
    <div>
      <div className="row between mb">
        <span className="muted">{pages} page{pages === 1 ? "" : "s"}</span>
        <div className="row">
          <Button variant="secondary" size="sm" onClick={() => setZoom((z) => Math.max(50, z - 25))}>−</Button>
          <span style={{ minWidth: 48, textAlign: "center" }}>{zoom}%</span>
          <Button variant="secondary" size="sm" onClick={() => setZoom((z) => Math.min(250, z + 25))}>+</Button>
          <Button variant="secondary" size="sm" onClick={() => void openNative()}>Open in browser PDF viewer</Button>
        </div>
      </div>
      <div className="pdf-pages" style={{ width: `${zoom}%` }}>
        {Array.from({ length: pages }, (_, i) => <PdfPage key={i} projectId={projectId} doc={doc} page={i} />)}
      </div>
    </div>
  );
}

function SheetsView({ sheets, truncated }: { sheets: { name: string; rows: string[][] }[]; truncated: boolean }) {
  const [active, setActive] = useState(0);
  const sheet = sheets[active];
  return (
    <div className="viewer-sheets">
      <div className="tabs" style={{ margin: "0 0 0.5rem" }}>
        {sheets.map((s, i) => <button key={s.name} className={i === active ? "active" : ""} onClick={() => setActive(i)}>{s.name}</button>)}
      </div>
      {truncated && <div className="banner warn mb">Large sheet – only the first 400 rows and 40 columns are shown. Download the file for everything.</div>}
      <div className="table-wrap" style={{ maxHeight: "calc(100vh - 260px)" }}>
        <table className="data sheet">
          <tbody>
            {(sheet?.rows ?? []).map((r, ri) => (
              <tr key={ri}><td className="rownum">{ri + 1}</td>{r.map((c, ci) => <td key={ci}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Large read-only viewer for an uploaded source document. */
export function DocumentViewer({ projectId, doc, onClose }: { projectId: string; doc: SourceDocument; onClose: () => void }) {
  const preview = useQuery({
    queryKey: ["preview", projectId, doc.id],
    queryFn: () => api<Preview>(`/projects/${projectId}/documents/${doc.id}/preview`),
    staleTime: Infinity,
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const p = preview.data;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal viewer" role="dialog" aria-modal="true" aria-label={doc.filename}>
        <header>
          <div className="row" style={{ minWidth: 0 }}>
            <FileIcon />
            <h3 style={{ margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.filename}</h3>
            <Badge>{doc.role}</Badge>
          </div>
          <div className="row">
            <Button variant="secondary" size="sm" onClick={() => void downloadDocument(projectId, doc)}><DownloadIcon /> Download</Button>
            <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">✕</Button>
          </div>
        </header>
        <div className="viewer-body">
          {preview.isLoading ? <Loading text="Preparing preview…" /> : !p ? <div className="banner error">Preview could not be loaded.</div> : (
            <>
              {p.kind === "pdf" && <PdfView projectId={projectId} doc={doc} pages={p.pages} />}
              {p.kind === "image" && <BlobImage projectId={projectId} doc={doc} />}
              {/* Converted Word documents run in a sandbox without scripts. */}
              {p.kind === "html" && <iframe title={doc.filename} className="viewer-frame" sandbox="" srcDoc={`<style>${DOC_CSS}</style>${p.html}`} />}
              {p.kind === "sheets" && <SheetsView sheets={p.sheets} truncated={p.truncated} />}
              {p.kind === "text" && <pre className="viewer-text">{p.text}</pre>}
              {p.kind === "unsupported" && (
                <EmptyState title="No preview for this file type" action={<Button onClick={() => void downloadDocument(projectId, doc)}><DownloadIcon /> Download</Button>}>
                  {p.error ?? "Download the file to open it."}
                </EmptyState>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Side drawer listing the project's source documents, so they can be cross-checked from any page. */
export function SourcesDrawer({ projectId, onClose, highlightIds = [] }: { projectId: string; onClose: () => void; highlightIds?: string[] }) {
  const docs = useDocuments(projectId);
  const [viewing, setViewing] = useState<SourceDocument | null>(null);
  return (
    <>
      <Drawer title="Source documents" onClose={onClose}>
        {docs.isLoading ? <Loading /> : !docs.data?.length ? (
          <EmptyState title="No documents uploaded">Upload files under Project Information.</EmptyState>
        ) : (
          <div className="stack">
            {docs.data.map((d) => (
              <button key={d.id} className="source-item" onClick={() => setViewing(d)}>
                <FileIcon />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{d.filename}</strong>
                  <small className="muted">{d.role}{highlightIds.includes(d.id) ? " · used by this work package" : ""}</small>
                </span>
                <EyeIcon />
              </button>
            ))}
          </div>
        )}
      </Drawer>
      {viewing && <DocumentViewer projectId={projectId} doc={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
