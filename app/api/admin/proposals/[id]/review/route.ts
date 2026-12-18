import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/api/auth";
import { fail, isUuid, ok, parseJsonBody } from "@/lib/api/http";
import {
  REVIEW_DECISIONS,
  type ReviewDecision,
  executeProposalReview,
} from "@/lib/api/proposal-review";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail(400, "INVALID_ID", "ID proposal harus berupa UUID valid.");

  const body = await parseJsonBody(req);
  if (!body) return fail(400, "INVALID_JSON", "Body harus berupa objek JSON.");

  const decision = typeof body.decision === "string" ? body.decision : "";
  if (!REVIEW_DECISIONS.includes(decision as ReviewDecision)) {
    return fail(
      400,
      "VALIDATION_ERROR",
      `Field 'decision' harus salah satu dari: ${REVIEW_DECISIONS.join(", ")}.`,
    );
  }

  const editedData =
    body.edited_data && typeof body.edited_data === "object" && !Array.isArray(body.edited_data)
      ? (body.edited_data as Record<string, unknown>)
      : null;

  const admin = createAdminClient();
  const result = await executeProposalReview(admin, {
    proposalId: id,
    reviewerId: auth.ctx.userId,
    decision: decision as ReviewDecision,
    notes: typeof body.notes === "string" ? body.notes : "",
    applyImmediately: body.auto_apply !== false,
    editedData,
  });

  if (!result.ok) {
    return fail(result.status, result.code, result.message);
  }

  return ok(result.data, { source: "supabase", transactionalRpc: true });
}
