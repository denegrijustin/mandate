import { handleIssues } from "./worker-issues.js";

export default {
  async fetch(request, env, ctx) {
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
    const answer = await env.ASSETS.fetch(new Request(url, request));
    if (!url.pathname.endsWith(".html")) return answer;
    // The game has no tracking. "no-transform" stops Cloudflare from adding its analytics script to the page.
    const page = new Response(answer.body, answer);
    page.headers.set("cache-control", "public, max-age=0, must-revalidate, no-transform");
    return page;
  }
};
