import { licenseRoute } from "@/lib/license-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  return licenseRoute(request, slug, "deactivate");
}

export async function GET(request: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  return licenseRoute(request, slug, "deactivate");
}

export async function OPTIONS(request: Request, ctx: Ctx) {
  const { slug } = await ctx.params;
  return licenseRoute(request, slug, "deactivate");
}
