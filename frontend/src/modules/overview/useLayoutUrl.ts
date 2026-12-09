import { useEffect, useState } from "react";
import { fetchBlobUrl } from "../../api/client";
import { useDocuments } from "../../api/queries";

/** Loads a protected uploaded layout as an object URL (needs the bearer token, so <img src> can't fetch it directly). A PDF shows its first page. */
export function useLayoutUrl(projectId: string, documentId: string) {
  const [url, setUrl] = useState("");
  const docs = useDocuments(projectId);
  const isPdf = /\.pdf$/i.test(docs.data?.find((d) => d.id === documentId)?.filename ?? "");
  const path = isPdf ? `/projects/${projectId}/documents/${documentId}/pages/0` : `/projects/${projectId}/documents/${documentId}/file`;
  useEffect(() => {
    if (!documentId || docs.isLoading) {
      setUrl("");
      return;
    }
    let revoked = false;
    let current = "";
    fetchBlobUrl(path)
      .then((u) => {
        if (revoked) URL.revokeObjectURL(u);
        else setUrl((current = u));
      })
      .catch(() => setUrl(""));
    return () => {
      revoked = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [path, documentId, docs.isLoading]);
  return url;
}
