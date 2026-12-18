import test from "node:test";
import assert from "node:assert/strict";
import { executeProposalReview, type RpcLikeClient } from "../lib/api/proposal-review";

test("reject tanpa catatan ditolak di validasi sebelum memanggil RPC", async () => {
  let called = false;
  const mockClient: RpcLikeClient = {
    rpc: async () => {
      called = true;
      return { data: null, error: null };
    },
  };
  const res = await executeProposalReview(mockClient, {
    proposalId: "11111111-1111-1111-1111-111111111111",
    reviewerId: "22222222-2222-2222-2222-222222222222",
    decision: "rejected",
    notes: "   ",
  });
  assert.equal(called, false);
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 400);
});

test("approve meneruskan payload ke RPC review_and_apply_proposal dan mengembalikan hasil", async () => {
  let capturedArgs: Record<string, unknown> | null = null;
  const mockClient: RpcLikeClient = {
    rpc: async (fn, args) => {
      assert.equal(fn, "review_and_apply_proposal");
      capturedArgs = args;
      return {
        data: {
          proposal: { id: args.p_proposal_id, status: "applied" },
          appliedTargetId: "33333333-3333-3333-3333-333333333333",
          sourcesLinked: 1,
        },
        error: null,
      };
    },
  };

  const res = await executeProposalReview(mockClient, {
    proposalId: "11111111-1111-1111-1111-111111111111",
    reviewerId: "22222222-2222-2222-2222-222222222222",
    decision: "approved",
    notes: "Terverifikasi dari rilis resmi",
    editedData: { title: "Judul dirapikan" },
  });

  assert.equal(res.ok, true);
  assert.equal(capturedArgs?.["p_decision"], "approved");
  assert.equal(capturedArgs?.["p_apply_immediately"], true);
  assert.deepEqual(capturedArgs?.["p_edited_data"], { title: "Judul dirapikan" });
});

test("proposal rejected yang dicoba approve ulang mengembalikan 409 CONFLICT", async () => {
  const mockClient: RpcLikeClient = {
    rpc: async () => ({
      data: null,
      error: {
        code: "P0001",
        message: "REJECTED_LOCKED: Proposal berstatus rejected tidak dapat di-approve ulang.",
      },
    }),
  };

  const res = await executeProposalReview(mockClient, {
    proposalId: "11111111-1111-1111-1111-111111111111",
    reviewerId: "22222222-2222-2222-2222-222222222222",
    decision: "approved",
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 409);
    assert.equal(res.code, "REJECTED_LOCKED");
  }
});

test("kegagalan di tengah proses RPC mengembalikan error eksplisit (tidak ditelan)", async () => {
  const mockClient: RpcLikeClient = {
    rpc: async () => ({
      data: null,
      error: {
        code: "23503",
        message: "insert or update on table violates foreign key constraint",
      },
    }),
  };

  const res = await executeProposalReview(mockClient, {
    proposalId: "11111111-1111-1111-1111-111111111111",
    reviewerId: "22222222-2222-2222-2222-222222222222",
    decision: "approved",
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 500);
    assert.equal(res.code, "23503");
  }
});
