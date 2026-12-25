import { requireSellerApi } from "@/lib/app-api";
import { buildExportJson, buildInstancesCsv, buildKeysCsv } from "@/lib/export";
import { jsonResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const format = new URL(request.url).searchParams.get("format") ?? "json";
  if (format === "keys-csv") {
    const csv = await buildKeysCsv(auth.seller.id);
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="samekey-keys.csv"',
        "cache-control": "no-store",
      },
    });
  }
  if (format === "instances-csv") {
    const csv = await buildInstancesCsv(auth.seller.id);
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="samekey-instances.csv"',
        "cache-control": "no-store",
      },
    });
  }
  if (format !== "json") {
    return jsonResponse({ error: "Unknown export format." }, 400);
  }
  const data = await buildExportJson(auth.seller.id);
  return new Response(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="samekey-export.json"',
      "cache-control": "no-store",
    },
  });
}
