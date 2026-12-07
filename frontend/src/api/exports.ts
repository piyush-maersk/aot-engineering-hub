import { apiUrl, ApiError, authHeaders } from "./client";
import type { ExportFormat, ExportModel } from "../domain/exportModel";

/** POST the resolved export model and download the returned file. */
export async function downloadExport(projectId: string, model: ExportModel, format: ExportFormat): Promise<void> {
  const res = await fetch(apiUrl(`/projects/${projectId}/export`), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ ...model, format }),
  });
  if (!res.ok) throw new ApiError(res.status, null, `Export failed (${res.status})`);
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `${model.fileName}.${format}`;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
