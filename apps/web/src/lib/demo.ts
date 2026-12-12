/**
 * Starts a demo account. Says why when it cannot: when too many demos came from one network, "try again" would
 * not help for a while, so that case points to creating a free account instead.
 */
export async function startDemo(): Promise<{ ok: true } | { ok: false; limited: boolean; message: string }> {
  try {
    const res = await fetch("/api/demo", { method: "POST" });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (res.status === 429) {
      return { ok: false, limited: true, message: "Too many demos from this network right now. Create a free account instead: it takes a few seconds." };
    }
    return { ok: false, limited: false, message: body?.error ?? "The demo could not start. Try again." };
  } catch {
    return { ok: false, limited: false, message: "No connection. Check your internet and try again." };
  }
}
