import type { FocusEvent, ReactNode } from "react";
import { Badge, TextArea } from "../../components/ui";
import { PencilIcon, TrashIcon, UndoIcon } from "../../components/icons";
import type { EditableItem } from "../../domain/types";

export interface ItemActions {
  patch: (changes: Partial<EditableItem> & Record<string, unknown>) => void;
  remove?: () => void;
}

interface Props {
  item: EditableItem;
  idLabel: ReactNode;
  view: ReactNode;                      // read mode content
  editor: ReactNode;                    // edit mode fields (text etc.)
  changed: (item: EditableItem) => boolean; // differs from template?
  resetFields: Record<string, unknown>; // fields restored by "Revert to template"
  actions: ItemActions;
  user: string;
  readOnly?: boolean;
}

const now = () => new Date().toISOString();

/**
 * Template row with pencil (edit), trash (delete) and a mandatory reason for every change.
 * Text and reason are saved as you type; when focus leaves the row the change is committed and registered
 * in the deviation tracker (an edit that is back to the template text is reverted).
 */
export function ItemRow({ item, idLabel, view, editor, changed, resetFields, actions, user, readOnly }: Props) {
  const editing = (item.status === "edited" || item.status === "added") && !item.confirmed;
  const deleted = item.status === "deleted";
  const stamp = () => ({ editedBy: user, editedAt: now() });

  const startEdit = () => actions.patch({ status: item.status === "added" ? "added" : "edited", confirmed: false, ...stamp() });
  const remove = () => {
    if (item.status === "added") {
      if (confirm("Remove this added row?")) actions.remove?.();
      return;
    }
    actions.patch({ status: "deleted", confirmed: false, ...stamp() });
  };
  const undoDelete = () => actions.patch({ status: changed(item) ? "edited" : "template", confirmed: changed(item), ...stamp() });
  const revert = () => actions.patch({ ...resetFields, status: "template", reason: "", confirmed: false, ...stamp() });

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (readOnly || item.status === "template" || item.confirmed) return;
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return; // focus stays inside the row
    // A typed reason is never thrown away; only an untouched edit (no text change, no reason) is cancelled.
    if (item.reason.trim()) return actions.patch({ confirmed: true });
    if (item.status === "edited" && !changed(item)) actions.patch({ ...resetFields, status: "template", reason: "", confirmed: false });
  };

  const missingReason = item.status !== "template" && !item.reason.trim();
  return (
    <div className={`item-row ${item.status} ${editing ? "editing" : ""}`} onBlur={onBlur}>
      <div className="item-id">{idLabel}</div>
      <div className="item-body">
        {editing ? editor : <div className={deleted ? "struck" : undefined}>{view}</div>}
        {item.status !== "template" && (
          <div className="item-reason">
            <div className="row" style={{ gap: 6, marginBottom: 4 }}>
              <Badge tone={missingReason ? "red" : "amber"}>
                {item.status === "edited" ? "Edited" : item.status === "deleted" ? "Deleted" : "Added"} · deviation
              </Badge>
              {item.editedBy && <small className="muted">{item.editedBy}</small>}
              {item.status === "edited" && !changed(item) && <small style={{ color: "#8a5d00" }}>· text is still identical to the template</small>}
              {!item.confirmed && !missingReason && <small className="muted">· saved – added to the deviation tracker when you leave this row</small>}
            </div>
            {editing || deleted || missingReason ? (
              <TextArea rows={2} value={item.reason} disabled={readOnly} onChange={(v) => actions.patch({ reason: v, confirmed: false, ...stamp() })}
                placeholder="Reason for deviating from the template (mandatory)"
                className={missingReason ? "invalid" : undefined} aria-label="Reason for the change" />
            ) : (
              <div className="muted" style={{ fontSize: "0.82rem" }}><strong>Reason:</strong> {item.reason}</div>
            )}
          </div>
        )}
      </div>
      {!readOnly && (
        <div className="item-actions">
          {deleted ? (
            <button className="icon-btn" title="Undo delete" onClick={undoDelete}><UndoIcon /></button>
          ) : (
            <>
              {!editing && <button className="icon-btn" title="Edit" onClick={startEdit}><PencilIcon /></button>}
              <button className="icon-btn danger" title="Delete" onClick={remove}><TrashIcon /></button>
              {item.status === "edited" && <button className="icon-btn" title="Revert to template text" onClick={revert}><UndoIcon /></button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
