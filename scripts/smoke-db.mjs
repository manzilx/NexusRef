const baseUrl = process.env.NEXUSREF_BASE_URL ?? "http://127.0.0.1:3000";
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);

async function request(path, init) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    throw new Error(`${init?.method ?? "GET"} ${path} failed with ${response.status}: ${JSON.stringify(payload)}`);
  }

  return payload;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const health = await request("/api/health");
  assert(health.database === "up", `Expected database to be up, received ${JSON.stringify(health)}`);
  assert(health.ok === true, `Expected ok, received ${JSON.stringify(health)}`);
  assert(
    health.auth && typeof health.auth.microsoftGraphCapable === "boolean",
    `Expected health.auth from /api/health, received ${JSON.stringify(health)}`
  );
  assert(
    typeof health.readiness?.nextAuthSecret === "boolean",
    `Expected health.readiness.nextAuthSecret, received ${JSON.stringify(health)}`
  );

  const session = await request("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "user-anand" })
  });
  assert(session.ok === true, "Expected session API to accept user-anand.");

  const communicationResult = await request("/api/communications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-contracts",
      userId: "user-anand",
      kind: "Letter",
      subject: `Smoke test communication ${runId}`,
      preview: "Database smoke test communication created through the public API.",
      participants: ["Client PMO", "Contracts Desk"],
      priority: "Normal"
    })
  });
  assert(communicationResult.communication?.reference, "Expected created communication to receive a reference.");

  const form = new FormData();
  form.set("tenantId", "tenant-acme");
  form.set("projectId", "proj-metro");
  form.set("folderId", "folder-metro-contracts");
  form.set("userId", "user-anand");
  form.set("title", `Smoke Test Document ${runId}`);
  form.set("tags", "smoke,database,api");
  form.set("file", new Blob([`NexusRef smoke upload ${runId}\n`], { type: "text/plain" }), `smoke-${runId}.txt`);

  const uploadResult = await request("/api/documents", {
    method: "POST",
    body: form
  });
  const documentId = uploadResult.document?.id;
  assert(documentId, "Expected document upload to return an id.");

  const patchResult = await request(`/api/documents/${documentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: "user-anand",
      status: "In Review",
      tags: ["smoke", "database", "api", "patched"]
    })
  });
  assert(patchResult.document?.status === "In Review", "Expected document PATCH to persist In Review status.");

  const downloadResponse = await fetch(`${baseUrl}/api/documents/${documentId}/file?userId=user-anand`);
  assert(downloadResponse.ok, `Expected file download to succeed, received ${downloadResponse.status}.`);
  const downloaded = await downloadResponse.text();
  assert(downloaded.includes(runId), "Downloaded file did not match uploaded content.");

  const workflowResult = await request("/api/workflows", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      taskId: "task-contract-review",
      userId: "user-anand",
      status: "Ready to Send"
    })
  });
  assert(workflowResult.task?.status === "Ready to Send", "Expected workflow status update to persist.");

  const auditResult = await request("/api/audit?tenantId=tenant-acme&userId=user-anand&limit=20");
  const actions = new Set((auditResult.entries ?? []).map((entry) => entry.action));
  assert(actions.has("communication.created"), "Expected communication.created audit entry.");
  assert(actions.has("document.uploaded"), "Expected document.uploaded audit entry.");
  assert(actions.has("document.updated"), "Expected document.updated audit entry.");
  assert(actions.has("workflow.status_changed"), "Expected workflow.status_changed audit entry.");

  console.log("NexusRef DB smoke test passed.");
  console.log(
    JSON.stringify(
      {
        health,
        communicationReference: communicationResult.communication.reference,
        uploadedDocument: documentId,
        workflowStatus: workflowResult.task.status,
        auditedActions: [...actions].sort()
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
