"use client";

import { useActionState } from "react";
import { saveLinks } from "../app/actions";

export function AddLink({ initial }: { initial?: string }) {
  const [result, action, saving] = useActionState(saveLinks, null);
  return (
    <form action={action} className="add">
      <label htmlFor="links">Instagram reel links</label>
      <div className="add-row">
        <textarea
          id="links"
          name="links"
          rows={1}
          defaultValue={initial}
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="Paste one link, or several at once"
          aria-describedby="link-result"
          onKeyDown={(event) => {
            // Enter saves, as in a normal input. Shift+Enter adds a line.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" className="primary" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
      </div>
      <p id="link-result" role="status" className={result && !result.ok ? "note bad" : "note"}>{result?.message}</p>
    </form>
  );
}
