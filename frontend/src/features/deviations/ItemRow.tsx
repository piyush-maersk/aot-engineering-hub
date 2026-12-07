import type { ReactNode } from "react";
import { Badge, Checkbox, TextArea } from "../../components/ui";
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
 * Edited/added rows stay in edit mode until "Done editing" is ticked.
 */
export function ItemRow({ item, idLabel, view, editor, changed, resetFields, actions, user, readOnly }: Props) {
  const editing = (item.status === "edited" || item.status === "added") && !item.confirmed;
  const deleted = item.status === "deleted";
  const stamp = { editedBy: user, editedAt: now() };

  const startEdit = () => actions.patch({ status: item.status === "added" ? "added" : "edited", confirmed: false, ...stamp });
  const remove = () => {
    if (item.status === "added") {
      if (confirm("Remove this added row?")) actions.remove?.();
      return;
    }
    actions.patch({ status: "deleted", confirmed: false, ...stamp });
  };
  const undoDelete = () => actions.patch({ status: changed(item) ? "edited" : "template", confirmed: changed(item), ...stamp });
  const revert = () => actions.patch({ ...resetFields, status: "template", reason: "", confirmed: false, ...stamp });
  const done = (on: boolean) => {
    if (!on) return actions.patch({ confirmed: false });
    if (item.status === "edited" && !changed(item)) return revert();
    actions.patch({ confirmed: true, ...stamp });
  };

  const missingReason = item.status !== "template" && !item.reason.trim();
  return (
    <div className={`item-row ${item.status} ${editing ? "editing" : ""}`}>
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
            </div>
            {editing || deleted || missingReason ? (
              <TextArea rows={2} value={item.reason} disabled={readOnly} onChange={(v) => actions.patch({ reason: v })}
                placeholder="Reason for deviating from the template (mandatory)"
                className={missingReason ? "invalid" : undefined} />
            ) : (
              <div className="muted" style={{ fontSize: "0.82rem" }}><strong>Reason:</strong> {item.reason}</div>
            )}
            {editing && (
              <div style={{ marginTop: 6 }}>
                <Checkbox checked={item.confirmed} disabled={readOnly || !item.reason.trim()} onChange={done}
                  label={item.reason.trim() ? "Done editing" : "Done editing (enter a reason first)"} />
              </div>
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
