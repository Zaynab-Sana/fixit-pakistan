/* One place for every call to the backend: errors, expired sessions and network failures. */
class ApiError extends Error {
  constructor(status, code, message, fields) { super(message); Object.assign(this, { status, code, fields }); }
}
const API = (() => {
  let onSessionLost = () => {};
  async function call(method, path, body) {
    if (location.protocol === "file:") throw new ApiError(0, "NETWORK", "Open the site through the server: http://localhost:5000");
    let res;
    try {
      res = await fetch("/api/v1" + path, {
        method, credentials: "same-origin",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000)
      });
    } catch (e) {
      throw new ApiError(0, "NETWORK", "Cannot reach the server. Check that it is running and try again.");
    }
    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const x = (data && data.error) || {};
      const err = new ApiError(res.status, x.code || "ERROR", x.message || "Something went wrong. Please try again.", x.fields);
      if (["SESSION_EXPIRED", "UNAUTHENTICATED", "SUSPENDED"].includes(err.code) && path !== "/auth/login") onSessionLost(err);
      throw err;
    }
    return data;
  }
  const qs = o => {
    const p = new URLSearchParams();
    Object.entries(o || {}).forEach(([k, v]) => { if (v !== "" && v != null && v !== false) p.set(k, v); });
    return p.toString() ? "?" + p : "";
  };
  return {
    qs,
    get: (p, q) => call("GET", p + qs(q)),
    post: (p, b) => call("POST", p, b || {}),
    patch: (p, b) => call("PATCH", p, b || {}),
    put: (p, b) => call("PUT", p, b),
    del: p => call("DELETE", p),
    // Every page of a list, up to 1000 records.
    async all(p, q) {
      let items = [], page = 1, r;
      do { r = await call("GET", p + qs({ ...q, page, limit: 100 })); items = items.concat(r.items); page++; }
      while (page <= r.pages && page <= 10);
      return items;
    },
    onSessionLost: f => { onSessionLost = f; }
  };
})();
