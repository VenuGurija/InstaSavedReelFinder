"use client";

import { useActionState } from "react";
import { readNow } from "../app/actions";

export function ReadNow({ busy }: { busy: boolean }) {
  const [result, action, starting] = useActionState(readNow, null);
  return (
    <form action={action} className="read-now">
      <button type="submit" disabled={busy || starting}>{busy ? "Reading..." : "Read them now"}</button>
      <p role="status" className={result && !result.ok ? "note bad" : "note"}>{result?.message}</p>
    </form>
  );
}
