"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  createFolderAction, deleteFolderAction, deleteReelAction, factCheckAction, mergeFolderAction, moveReelAction,
  supplyManuallyAction, updateFolderAction, type FormResult,
} from "../app/actions";
import { MAX_DESCRIPTION } from "../lib/folders";

export interface FolderOption {
  id: number;
  name: string;
}

function Note({ result, children }: { result: FormResult | null; children?: ReactNode }) {
  return <p role="status" className={result && !result.ok ? "note bad" : "note"}>{result?.message ?? children}</p>;
}

function FolderFields({ name = "", description = "" }: { name?: string; description?: string }) {
  return (
    <>
      <label htmlFor="folder-name">Folder name</label>
      <input
        key={name} id="folder-name" name="name" type="text" defaultValue={name} maxLength={40} required
        autoComplete="off" placeholder="Up to 3 words"
      />
      <label htmlFor="folder-description">What belongs here (optional)</label>
      <textarea
        key={description} id="folder-description" name="description" rows={4} defaultValue={description}
        maxLength={MAX_DESCRIPTION}
        placeholder="For example: anything that helps my bakery sell more, such as AI automation, marketing or packaging ideas."
      />
    </>
  );
}

export function NewFolder() {
  const [result, create, creating] = useActionState(createFolderAction, null);
  return (
    <details className="panel new-folder">
      <summary>New folder</summary>
      <form action={create}>
        <FolderFields />
        <button type="submit" disabled={creating}>Create folder</button>
        <Note result={result}>New reels that fit the description are filed here.</Note>
      </form>
    </details>
  );
}

interface EditFolderProps {
  folder: FolderOption & { description: string };
  others: FolderOption[];
  empty: boolean;
}

export function EditFolder({ folder, others, empty }: EditFolderProps) {
  const [updated, update, updating] = useActionState(updateFolderAction, null);
  const [merged, merge, merging] = useActionState(mergeFolderAction, null);
  const [removed, remove, removing] = useActionState(deleteFolderAction, null);
  return (
    <details className="panel">
      <summary>Edit folder</summary>
      <form action={update}>
        <input type="hidden" name="id" value={folder.id} />
        <FolderFields name={folder.name} description={folder.description} />
        <button type="submit" disabled={updating}>Save changes</button>
        <Note result={updated}>Applies to reels read from now on. Reels already here stay.</Note>
      </form>
      {empty && (
        <form action={remove}>
          <input type="hidden" name="id" value={folder.id} />
          <button type="submit" className="danger" disabled={removing}>Delete folder</button>
          <Note result={removed} />
        </form>
      )}
      {others.length > 0 && !empty && (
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

export function SupplyManually({ id, maxMb, open }: { id: number; maxMb: number; open?: boolean }) {
  const [result, action, saving] = useActionState(supplyManuallyAction, null);
  const [tooBig, setTooBig] = useState(false);
  return (
    <details className="panel" open={open}>
      <summary>Add it yourself</summary>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`text-${id}`}>Caption, or what the reel is about</label>
        <div className="field-row"><textarea id={`text-${id}`} name="text" rows={3} maxLength={10_000} /></div>
        <label htmlFor={`video-${id}`}>Video file, if you have it</label>
        <input
          id={`video-${id}`} name="video" type="file" accept="video/*"
          onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > maxMb * 1024 * 1024)}
        />
        <div><button type="submit" disabled={saving || tooBig}>{saving ? "Saving..." : "Use this"}</button></div>
        {tooBig ? <p role="alert" className="note bad">The video is over {maxMb} MB.</p> : <Note result={result} />}
      </form>
    </details>
  );
}

export function FactCheckButton({ id, checked }: { id: number; checked: boolean }) {
  const [result, check, checking] = useActionState(factCheckAction, null);
  return (
    <form action={check} className="fact-check-form">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={checking}>{checking ? "Checking the web..." : checked ? "Check again" : "Fact check"}</button>
      {checking && <p role="status" className="note">This can take up to a minute.</p>}
      {!checking && result && !result.ok && <Note result={result} />}
    </form>
  );
}
