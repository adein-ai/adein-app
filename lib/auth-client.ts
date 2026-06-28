export async function apiFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(input, {
    ...init,
    credentials: "include",
    headers,
  });
}

export function redirectToAuth(): void {
  const next = encodeURIComponent(
    `${window.location.pathname}${window.location.search}`
  );
  window.location.assign(`/auth?next=${next}`);
}
