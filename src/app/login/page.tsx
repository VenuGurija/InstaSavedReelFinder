import { redirect } from "next/navigation";
import { SignIn } from "../../components/sign-in";
import { MIN_PASSCODE_LENGTH } from "../../lib/auth";
import { isOwner, passcode } from "../owner";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isOwner()) redirect("/");
  return (
    <div className="login">
      <h1>Enter your passcode</h1>
      {passcode() ? (
        <SignIn />
      ) : (
        <p className="empty">
          This app is locked until a passcode is set. Add APP_PASSCODE, at least {MIN_PASSCODE_LENGTH} characters, to the
          project's environment variables, then deploy again.
        </p>
      )}
    </div>
  );
}
