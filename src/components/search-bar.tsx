"use client";

import Form from "next/form";
import { useSearchParams } from "next/navigation";

export function SearchBar() {
  const query = useSearchParams().get("q") ?? "";
  return (
    <Form action="/search" className="search" role="search">
      <input
        key={query}
        name="q"
        type="search"
        defaultValue={query}
        maxLength={200}
        required
        autoComplete="off"
        aria-label="Search your reels"
        placeholder="Show me animation with Claude"
      />
      <button type="submit">Search</button>
    </Form>
  );
}
