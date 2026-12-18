export type ReviewDecision =
  | "approved"
  | "rejected"
  | "needs_more_evidence"
  | "request_revision";

export const REVIEW_DECISIONS: readonly ReviewDecision[] = [
  "approved",
  "rejected",
  "needs_more_evidence",
  "request_revision",
];

export interface RpcLikeClient {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message?: string; details?: string } | null }>;
}

export interface ReviewOutcome {
  ok: true;
  data: unknown;
}

export interface ReviewFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export function mapRpcReviewError(err: {
  code?: string;
  message?: string;
  details?: string;
}): ReviewFailure {
  const msg = err.message ?? "Gagal memproses review proposal.";
  if (err.code === "PGRST202" || msg.includes("Could not find the function")) {
    return {
      ok: false,
      status: 503,
      code: "MIGRATION_REQUIRED",
      message:
        "Fungsi RPC review_and_apply_proposal belum tersedia di database. Jalankan migrasi 20261219000000_hardening_fase4_to_7.sql di Supabase SQL Editor.",
    };
  }
  if (msg.includes("ALREADY_APPLIED")) {
    return { ok: false, status: 409, code: "ALREADY_APPLIED", message: msg };
  }
  if (msg.includes("REJECTED_LOCKED")) {
    return { ok: false, status: 409, code: "REJECTED_LOCKED", message: msg };
  }
  if (msg.includes("NOT_FOUND") || err.code === "P0002") {
    return { ok: false, status: 404, code: "NOT_FOUND", message: msg };
  }
  if (msg.includes("FORBIDDEN") || msg.includes("UNAUTHORIZED") || err.code === "42501") {
    return { ok: false, status: 403, code: "FORBIDDEN", message: msg };
  }
  if (msg.includes("VALIDATION_ERROR") || msg.includes("UNSUPPORTED_") || err.code === "22023") {
    return { ok: false, status: 400, code: "VALIDATION_ERROR", message: msg };
  }
  return { ok: false, status: 500, code: err.code ?? "RPC_ERROR", message: msg };
}

export async function executeProposalReview(
  client: RpcLikeClient,
  params: {
    proposalId: string;
    reviewerId: string;
    decision: ReviewDecision;
    notes?: string;
    applyImmediately?: boolean;
    editedData?: Record<string, unknown> | null;
  },
): Promise<ReviewOutcome | ReviewFailure> {
  const trimmedNotes = (params.notes ?? "").trim();
  if (params.decision === "rejected" && !trimmedNotes) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Alasan penolakan wajib diisi saat menolak usulan.",
    };
  }

  const { data, error } = await client.rpc("review_and_apply_proposal", {
    p_proposal_id: params.proposalId,
    p_reviewer_id: params.reviewerId,
    p_decision: params.decision,
    p_notes: trimmedNotes || null,
    p_apply_immediately: params.applyImmediately !== false,
    p_edited_data:
      params.editedData && Object.keys(params.editedData).length > 0
        ? params.editedData
        : null,
  });

  if (error) {
    return mapRpcReviewError(error);
  }

  return { ok: true, data };
}
