import { headers } from "next/headers";

export async function ShareHelp() {
  const host = (await headers()).get("host");
  return (
    <details className="share-help">
      <summary>Save straight from Instagram's share button</summary>
      <h3>Android</h3>
      <ol>
        <li>Open this site in Chrome, tap the three dots, then <strong>Add to Home screen</strong> and <strong>Install</strong>.</li>
        <li>In Instagram, tap share on a reel, then <strong>Share to</strong> or <strong>More</strong>, and pick <strong>Reel Finder</strong>.</li>
      </ol>
      <h3>iPhone</h3>
      <ol>
        <li>In the Shortcuts app, create a shortcut named Reel Finder. In its details, turn on <strong>Show in Share Sheet</strong>.</li>
        <li>Add the action <strong>URL Encode</strong>, with <strong>Shortcut Input</strong> as its text.</li>
        <li>Add the action <strong>Open URLs</strong>. Type <code>https://{host}/share?text=</code> and put <strong>URL Encoded Text</strong> right after it.</li>
        <li>In Instagram, tap share on a reel, then <strong>Share to</strong> or <strong>More</strong>, and pick the shortcut.</li>
      </ol>
    </details>
  );
}
