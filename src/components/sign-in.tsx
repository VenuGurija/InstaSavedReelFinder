"use client";

import { useActionState } from "react";
import { signIn } from "../app/login/actions";

export function SignIn({ next }: { next: string }) {
  const [result, action, checking] = useActionState(signIn, null);
  return (
    <form action={action} className="sign-in">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="passcode">Passcode</label>
      <div className="field-row">
        <input id="passcode" name="passcode" type="password" autoComplete="current-password" required autoFocus />
        <button type="submit" className="primary" disabled={checking}>{checking ? "Checking..." : "Sign in"}</button>
      </div>
      <p role="alert" className="note bad">{result?.message}</p>
    </form>
  );
}
