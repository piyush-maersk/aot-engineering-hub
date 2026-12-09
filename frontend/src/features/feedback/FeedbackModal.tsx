import { useMutation } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { api } from "../../api/client";
import { useCurrentUser } from "../../auth/useCurrentUser";
import { Button, Field, Modal, Select, TextInput } from "../../components/ui";

const MAX_SHOTS = 3;
const MAX_SHOT_MB = 5;

const CATEGORIES = ["Bug / something is broken", "Difficult to use", "Missing or wrong data", "Slow performance", "Suggestion", "Other"] as const;
const SEVERITIES = ["Blocking my work", "Major", "Minor"] as const;
const AREAS = ["Home / project list", "Project information", "Milestone plan", "Work packages", "Documents & extraction", "Exports (Word / PDF / Excel)", "Sign-in", "Other"];

export function FeedbackModal({ onClose }: { onClose: () => void }) {
  const me = useCurrentUser();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>(CATEGORIES[0]);
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("Minor");
  const [page, setPage] = useState(AREAS[0]!);
  const [summary, setSummary] = useState("");
  const [contact, setContact] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const addShots = (list: FileList | null) => {
    if (!list) return;
    const images = Array.from(list).filter((f) => f.type.startsWith("image/"));
    const tooBig = images.find((f) => f.size > MAX_SHOT_MB * 1024 * 1024);
    setFileError(images.length < list.length ? "Only image files can be attached."
      : tooBig ? `${tooBig.name} is larger than ${MAX_SHOT_MB} MB.` : shots.length + images.length > MAX_SHOTS ? `You can attach up to ${MAX_SHOTS} screenshots.` : "");
    if (tooBig) return;
    setShots((cur) => [...cur, ...images].slice(0, MAX_SHOTS));
    if (picker.current) picker.current.value = "";
  };

  const send = useMutation({
    mutationFn: () => {
      const form = new FormData();
      const fields: Record<string, string> = {
        category, severity, page, summary: summary.trim(),
        contactEmail: (contact || me.data?.email || "").trim(), url: window.location.href, userAgent: navigator.userAgent,
      };
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      shots.forEach((f) => form.append("screenshots", f));
      return api<{ id: string; emailed: boolean }>("/feedback", { method: "POST", form });
    },
  });

  if (send.data) {
    return (
      <Modal title="Thank you for your feedback" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
        {send.data.emailed
          ? <p>Your feedback was sent to the team. Reference: <strong>{send.data.id.slice(0, 8)}</strong></p>
          : <div className="banner">Your feedback was saved (reference {send.data.id.slice(0, 8)}), but email delivery is not configured on the server yet, so the team has not been notified by email.</div>}
      </Modal>
    );
  }

  const valid = summary.trim().length >= 3;
  return (
    <Modal title="Send feedback" onClose={onClose} footer={
      <>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid || send.isPending} onClick={() => send.mutate()}>{send.isPending ? "Sending…" : "Send feedback"}</Button>
      </>
    }>
      <p className="muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>Tell us about any issue or difficulty you ran into. It is emailed to the AOT Engineering Hub team.</p>
      <div className="grid cols-2">
        <Field label="What kind of feedback? *"><Select value={category} onChange={setCategory} options={CATEGORIES} /></Field>
        <Field label="How much does it affect you? *"><Select value={severity} onChange={setSeverity} options={SEVERITIES} /></Field>
        <Field label="Where did it happen?" className="span-2"><Select value={page} onChange={setPage} options={AREAS} /></Field>
        <Field label="Short summary *" className="span-2"><TextInput value={summary} onChange={setSummary} maxLength={200} autoFocus placeholder="Describe the issue or the difficulty you had" /></Field>
        <Field label="Screenshots" hint={`Optional – attach up to ${MAX_SHOTS} images (PNG, JPG, GIF or WebP, max ${MAX_SHOT_MB} MB each).`} className="span-2">
          <div>
            <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => addShots(e.target.files)} />
            <Button variant="secondary" size="sm" disabled={shots.length >= MAX_SHOTS} onClick={() => picker.current?.click()}>Upload image</Button>
            {shots.length > 0 && (
              <ul className="shot-list">
                {shots.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    <span>{f.name}</span>
                    <button type="button" className="btn ghost sm" onClick={() => setShots((cur) => cur.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            {fileError && <div className="error" style={{ fontSize: "0.8rem", marginTop: 4 }}>{fileError}</div>}
          </div>
        </Field>
        <Field label="Contact email" hint="So the team can reply to you" className="span-2">
          <TextInput type="email" value={contact || me.data?.email || ""} onChange={setContact} />
        </Field>
      </div>
      {send.error && <div className="banner error mt">{(send.error as Error).message}</div>}
    </Modal>
  );
}
