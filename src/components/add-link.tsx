"use client";

import { useActionState } from "react";
import { saveLink } from "../app/actions";

export function AddLink() {
  const [result, action, saving] = useActionState(saveLink, null);
  return (
    <form action={action} className="add">
      <label htmlFor="link">Instagram reel link</label>
      <div className="add-row">
        <input
          id="link"
          name="link"
          type="text"
          inputMode="url"
          autoComplete="off"
          required
          placeholder="https://www.instagram.com/reel/..."
          aria-describedby="link-result"
        />
        <button type="submit" className="primary" disabled={saving}>{saving ? "Saving..." : "Save reel"}</button>
      </div>
      <p id="link-result" role="status" className={result && !result.ok ? "note bad" : "note"}>{result?.message}</p>
    </form>
  );
}
