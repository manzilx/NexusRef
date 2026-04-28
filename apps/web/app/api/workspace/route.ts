import { getWorkspaceSnapshot } from "@/lib/workspace-store";

export async function GET() {
  return Response.json(await getWorkspaceSnapshot());
}
