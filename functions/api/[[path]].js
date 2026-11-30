const UPSTREAM = "https://clinic-booking-api-production-128b50ae.up.railway.app";

export function buildUpstreamUrl(requestUrl) {
  const url = new URL(requestUrl);
  const route = url.pathname.replace(/^\/api/, "");
  const upstreamPath = route === "/health" || route === "/health/db"
    ? route
    : "/api" + route;
  return UPSTREAM + upstreamPath + url.search;
}

export async function onRequest(context) {
  const { request } = context;
  const upstreamUrl = buildUpstreamUrl(request.url);

  const headers = new Headers();
  for (const name of ["authorization", "content-type", "accept", "idempotency-key"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const init = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (!["GET", "HEAD"].includes(request.method)) {
    init.body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(upstreamUrl, init);
    const responseHeaders = new Headers();
    for (const name of ["content-type", "cache-control"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    return Response.json({ error: "api_upstream_unavailable" }, { status: 502 });
  }
}
