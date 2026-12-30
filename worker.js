import { handleIssues } from "./worker-issues.js";

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/mandate") {
      url.pathname = "/mandate/";
      return Response.redirect(url, 308);
    }
    if (!url.pathname.startsWith("/mandate/")) {
      return new Response("Not found", { status: 404 });
    }
    if (url.pathname === "/mandate/api/issues") return handleIssues(request, ctx);
    url.pathname = url.pathname.slice("/mandate".length);
    if (url.pathname.endsWith("/")) url.pathname += "index.html";
    return env.ASSETS.fetch(new Request(url, request));
  }
};
