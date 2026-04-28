import { isDatabaseConfigured, prisma } from "@nexusref/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({
      ok: true,
      service: "nexusref",
      database: "disabled",
      tenants: null
    });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const tenants = await prisma.tenant.count();

    return Response.json({
      ok: true,
      service: "nexusref",
      database: "up",
      tenants
    });
  } catch {
    return Response.json(
      {
        ok: false,
        service: "nexusref",
        database: "down",
        tenants: null
      },
      { status: 503 }
    );
  }
}
