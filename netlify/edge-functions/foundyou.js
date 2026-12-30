// Says who sent a Found You link, on the page and in the preview Messages shows, which doesn't run the page's script.
// /foundyou/board/8-12345-1?from=TAG and /foundyou/AB23?from=TAG. The tag is twelve random letters and digits, made
// for that one link; the lookup answers only when tag and board or code belong together. Names are never looked up by the short codes, which could be guessed. Without a tag, or when the lookup
// says no, is slow or fails, the page goes out as it is. Never log the tag.
const LOOKUP = "https://saamdfynrwupcfjyqrbd.supabase.co/rest/v1/rpc/sender";
// The publishable key, which every copy of the app carries too. It is not a secret.
const KEY = "sb_publishable_By47lj61pI-n6_EZziD-Cg_s5Amcg-X";
const PATIENCE = 1500;

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const safe = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/// What the link is, and who it says it is from. Null for a link that names nobody.
export function link(url) {
  const tag = url.searchParams.get("from") ?? "";
  if (!/^[A-Za-z0-9]{12}$/.test(tag)) return null;
  const board = url.pathname.match(/^\/foundyou\/board\/(\d+-\d+-\d+)\/?$/), invite = url.pathname.match(/^\/foundyou\/([A-Za-z2-9]{4})\/?$/);
  return board ? { tag, kind: "board", is: board[1] } : invite ? { tag, kind: "invite", is: invite[1].toUpperCase() } : null;
}

/// The line to show, if the answer makes sense.
export function line(link, answer) {
  const name = typeof answer?.name === "string" ? answer.name.replace(/[\p{C}\s]+/gu, " ").trim() : "";
  if (!name || [...name].length > 24) return null;
  if (link.kind === "invite") return `${name} invited you to play`;
  return Number.isInteger(answer.total) && answer.total > 0 && answer.total < 360000 ? `${name} found everyone in ${clock(answer.total)}. Beat it?` : null;
}

export default async (request, context) => {
  const it = link(new URL(request.url));
  if (!it) return;
  const page = context.next();
  let says = null;
  try {
    const answer = await fetch(LOOKUP, {
      method: "POST", signal: AbortSignal.timeout(PATIENCE), headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify(it.kind === "board" ? { tag: it.tag, board: it.is } : { tag: it.tag, code: it.is }),
    });
    if (answer.ok) says = line(it, await answer.json());
  } catch { /* the page as it is */ }
  const plain = await page;
  if (!says || plain.status !== 200) return plain;
  const words = safe(says), html = await plain.text();
  const headers = new Headers(plain.headers);
  headers.delete("content-length"); headers.delete("etag");
  headers.set("cache-control", "private, no-store");
  return new Response(html.replace("<!-- sender -->", () => `<meta name="says" content="${words}">
<meta property="og:title" content="${words}">
<meta property="og:site_name" content="Found You">
<meta property="og:description" content="A hide-and-seek puzzle for iPhone.">`), { status: 200, headers });
};

export const config = { path: "/foundyou/*", excludedPath: ["/foundyou/privacy*", "/foundyou/rules*"], onError: "bypass" };
