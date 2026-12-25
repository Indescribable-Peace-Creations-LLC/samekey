import { IMPORT_MAX_BYTES, jsonResponse, readBodyText } from "./http";

export async function readImportPayload(request: Request): Promise<
  | { ok: true; content: string; defaultProductId: number | null; createProductName: string | null }
  | { ok: false; response: Response }
> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    const pasted = form.get("content");
    let content = "";
    if (file instanceof File) {
      if (file.size > IMPORT_MAX_BYTES) {
        return {
          ok: false,
          response: jsonResponse({ error: "File is larger than 5 MB." }, 413),
        };
      }
      content = await file.text();
    } else if (typeof pasted === "string") {
      content = pasted;
    }
    if (Buffer.byteLength(content, "utf8") > IMPORT_MAX_BYTES) {
      return { ok: false, response: jsonResponse({ error: "File is larger than 5 MB." }, 413) };
    }
    const productRaw = form.get("default_product_id");
    const createName = form.get("create_product_name");
    return {
      ok: true,
      content,
      defaultProductId: typeof productRaw === "string" && productRaw ? Number(productRaw) : null,
      createProductName: typeof createName === "string" ? createName : null,
    };
  }
  const body = await readBodyText(request, IMPORT_MAX_BYTES);
  if (!body.ok) return { ok: false, response: jsonResponse({ error: body.error }, body.status) };
  try {
    const parsed = JSON.parse(body.text) as {
      content?: unknown;
      default_product_id?: unknown;
      create_product_name?: unknown;
    };
    return {
      ok: true,
      content: typeof parsed.content === "string" ? parsed.content : "",
      defaultProductId:
        typeof parsed.default_product_id === "number" ? parsed.default_product_id : null,
      createProductName:
        typeof parsed.create_product_name === "string" ? parsed.create_product_name : null,
    };
  } catch {
    return { ok: false, response: jsonResponse({ error: "Request body could not be parsed." }, 400) };
  }
}
