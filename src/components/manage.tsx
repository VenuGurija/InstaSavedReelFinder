"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  deleteReelAction, mergeFolderAction, moveReelAction, renameFolderAction, supplyManuallyAction, type FormResult,
} from "../app/actions";
import { MAX_VIDEO_MB } from "../lib/limits";

export interface FolderOption {
  id: number;
  name: string;
}

function Note({ result, children }: { result: FormResult | null; children?: ReactNode }) {
  return <p role="status" className={result && !result.ok ? "note bad" : "note"}>{result?.message ?? children}</p>;
}

export function EditFolder({ folder, others }: { folder: FolderOption; others: FolderOption[] }) {
  const [renamed, rename, renaming] = useActionState(renameFolderAction, null);
  const [merged, merge, merging] = useActionState(mergeFolderAction, null);
  return (
    <details className="panel">
      <summary>Rename or merge</summary>
      <form action={rename}>
        <input type="hidden" name="id" value={folder.id} />
        <label htmlFor="folder-name">Folder name</label>
        <div className="field-row">
          <input key={folder.name} id="folder-name" name="name" type="text" defaultValue={folder.name} maxLength={40} required autoComplete="off" />
          <button type="submit" disabled={renaming}>Rename</button>
        </div>
        <Note result={renamed}>Up to 3 words.</Note>
      </form>
      {others.length > 0 && (
        <form action={merge}>
          <input type="hidden" name="id" value={folder.id} />
          <label htmlFor="merge-into">Move all its reels into</label>
          <div className="field-row">
            <select id="merge-into" name="into" required defaultValue="">
              <option value="" disabled>Choose a folder</option>
              {others.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <button type="submit" disabled={merging}>Merge</button>
          </div>
          <Note result={merged}>"{folder.name}" is removed afterwards.</Note>
        </form>
      )}
    </details>
  );
}

interface ManageReelProps {
  id: number;
  folderId: number | null;
  folders: FolderOption[];
  /** The folder page this is shown on, if any. */
  viewing?: number;
}

export function ManageReel({ id, folderId, folders, viewing }: ManageReelProps) {
  const [moved, move, moving] = useActionState(moveReelAction, null);
  const others = folders.filter((f) => f.id !== folderId);
  const [target, setTarget] = useState("");
  const isNew = target === "new" || others.length === 0;
  return (
    <details className="panel">
      <summary>Move or delete</summary>
      <form action={move}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="viewing" value={viewing ?? ""} />
        <label htmlFor={`move-${id}`}>Move to</label>
        <div className="field-row">
          {others.length > 0 ? (
            <select id={`move-${id}`} name="folder" required value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="" disabled>Choose a folder</option>
              {others.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              <option value="new">New folder...</option>
            </select>
          ) : (
            <input type="hidden" name="folder" value="new" />
          )}
          {isNew && (
            <input
              id={others.length > 0 ? undefined : `move-${id}`}
              name="newName" type="text" required maxLength={40} autoComplete="off"
              aria-label="New folder name" placeholder="New folder, up to 3 words"
            />
          )}
          <button type="submit" disabled={moving}>Move</button>
        </div>
        <Note result={moved} />
      </form>
      <DeleteReel id={id} viewing={viewing} />
    </details>
  );
}

export function DeleteReel({ id, viewing }: { id: number; viewing?: number }) {
  const [result, remove, removing] = useActionState(deleteReelAction, null);
  return (
    <form
      action={remove}
      onSubmit={(event) => {
        if (!confirm("Delete this reel from Reel Finder? It stays on Instagram.")) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="viewing" value={viewing ?? ""} />
      <button type="submit" className="danger" disabled={removing}>Delete</button>
      {result && !result.ok && <Note result={result} />}
    </form>
  );
}

export function SupplyManually({ id }: { id: number }) {
  const [result, action, saving] = useActionState(supplyManuallyAction, null);
  const [tooBig, setTooBig] = useState(false);
  return (
    <details className="panel">
      <summary>Add it yourself</summary>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`text-${id}`}>Caption, or what the reel is about</label>
        <div className="field-row"><textarea id={`text-${id}`} name="text" rows={3} maxLength={10_000} /></div>
        <label htmlFor={`video-${id}`}>Video file, if you have it</label>
        <input
          id={`video-${id}`} name="video" type="file" accept="video/*"
          onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > MAX_VIDEO_MB * 1024 * 1024)}
        />
        <div><button type="submit" disabled={saving || tooBig}>{saving ? "Saving..." : "Use this"}</button></div>
        {tooBig ? <p role="alert" className="note bad">The video is over {MAX_VIDEO_MB} MB.</p> : <Note result={result} />}
      </form>
    </details>
  );
}
