import { getAccount } from "@/lib/session";
import { readPublicFeed } from "@/lib/mongodb";
function cell(value: unknown) {
  const s = String(value ?? "");
  return (
    '"' + (/^[\s]*[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'
  );
}
export async function GET() {
  const a = await getAccount();
  if (!a?.entitled || a.plan !== "professional")
    return new Response("Professional membership required", { status: 403 });
  const result = await readPublicFeed(a);
  if (!result.feed) return new Response(result.error, { status: 503 });
  const rows = [
    [
      "Sector",
      "Opportunity",
      "Contractor",
      "Contact name",
      "Email",
      "Phone",
      "Website",
      "Location",
      "Minimum GBP",
      "Maximum GBP",
      "Value band",
      "Confidence",
      "Period",
      "Source",
    ],
    ...result.feed.opportunities
      .filter((n) => n.member)
      .map((n) => [
        n.sectors.join("; "),
        n.member!.offer,
        n.member!.contractor,
        n.member!.contact.name,
        n.member!.contact.email,
        n.member!.contact.telephone,
        n.member!.contact.website,
        n.locations.join("; "),
        n.minGbp,
        n.maxGbp,
        n.band,
        n.confidence,
        n.period,
        n.member!.noticeUrl,
      ]),
  ];
  return new Response(rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="opportunities.csv"',
      "Cache-Control": "no-store, private",
    },
  });
}
