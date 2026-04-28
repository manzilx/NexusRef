import { peekNextSequence } from "@/lib/workspace-store";
import { generateReference, isReferenceInput } from "@nexusref/domain";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);

  if (!isReferenceInput(body)) {
    return Response.json(
      {
        error:
          "Reference request must include tenantCode, projectCode, type, year, sequence, and version with valid values."
      },
      { status: 400 }
    );
  }

  const sequence = await peekNextSequence(body.tenantCode, body.projectCode, body.type, body.year);
  const reference = generateReference({
    ...body,
    sequence
  });

  return Response.json({
    reference,
    sequence,
    reserved: false,
    auditMode: "preview"
  });
}
