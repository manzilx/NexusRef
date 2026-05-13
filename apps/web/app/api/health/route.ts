import { isDatabaseConfigured, prisma } from "@nexusref/db";
import { getPublicAuthReadiness, isNextAuthSecretConfigured } from "@/lib/server-runtime";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = getPublicAuthReadiness();

  if (!isDatabaseConfigured()) {
    return Response.json({
      ok: true,
      service: "nexusref",
      database: "disabled",
      tenants: null,
      auth,
      readiness: {
        nextAuthSecret: isNextAuthSecretConfigured()
      }
    });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const tenants = await prisma.tenant.count();

    return Response.json({
      ok: true,
      service: "nexusref",
      database: "up",
      tenants,
      auth,
      readiness: {
        nextAuthSecret: isNextAuthSecretConfigured()
      }
    });
  } catch {
    return Response.json(
      {
        ok: false,
        service: "nexusref",
        database: "down",
        tenants: null,
        auth,
        readiness: {
          nextAuthSecret: isNextAuthSecretConfigured()
        }
      },
      { status: 503 }
    );
  }
}
