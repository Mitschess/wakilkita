import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const adminClient = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function signedInClient(email: string, password: string) {
  const client = createClient(url!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

async function run() {
  const anon = createClient(url!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const checks: { name: string; pass: boolean; detail: string }[] = [];
  const record = (name: string, pass: boolean, detail: string) => {
    checks.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"} | ${name}: ${detail}`);
  };

  // 1. Anon checks
  const anonPublicPersons = await anon.from("persons").select("id", { count: "exact", head: true });
  record(
    "anon SELECT published persons",
    !anonPublicPersons.error,
    anonPublicPersons.error?.message ?? `count=${anonPublicPersons.count}`,
  );

  const anonProposals = await anon.from("proposed_updates").select("id").limit(1);
  record(
    "anon blocked from proposed_updates",
    Boolean(anonProposals.error) || (anonProposals.data?.length ?? 0) === 0,
    anonProposals.error?.code ?? `rows=${anonProposals.data?.length ?? 0}`,
  );

  const anonAudit = await anon.from("audit_logs").select("id").limit(1);
  record(
    "anon blocked from audit_logs",
    Boolean(anonAudit.error) || (anonAudit.data?.length ?? 0) === 0,
    anonAudit.error?.code ?? `rows=${anonAudit.data?.length ?? 0}`,
  );

  const anonInsertParty = await anon.from("parties").insert({ name: "RLS Test Party" });
  record(
    "anon blocked from INSERT parties",
    Boolean(anonInsertParty.error),
    anonInsertParty.error?.code ?? "unexpected success",
  );

  // Create ephemeral user/verifier/admin accounts to test authenticated RLS roles
  const stamp = Date.now();
  const pw = `RlsTest!${stamp}`;
  const createdIds: string[] = [];

  const createTempUser = async (role: "user" | "verifier" | "admin") => {
    const email = `rls-${role}-${stamp}@example.com`;
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password: pw,
      email_confirm: true,
    });
    if (error || !data.user) throw error ?? new Error("Failed to create temp user");
    createdIds.push(data.user.id);
    if (role !== "user") {
      await adminClient.from("user_roles").insert({ user_id: data.user.id, role });
    }
    return { email, id: data.user.id };
  };

  try {
    const uUser = await createTempUser("user");
    const cUser = await signedInClient(uUser.email, pw);

    const userInsertPerson = await cUser
      .from("persons")
      .insert({ full_name: "Unauthorized Person", slug: `unauth-${stamp}` });
    record(
      "user blocked from INSERT persons",
      Boolean(userInsertPerson.error),
      userInsertPerson.error?.code ?? "unexpected success",
    );

    const userOwnRoles = await cUser.from("user_roles").select("role").eq("user_id", uUser.id);
    record(
      "user can read own user_roles",
      !userOwnRoles.error && (userOwnRoles.data?.length ?? 0) >= 1,
      userOwnRoles.error?.message ?? `roles=${userOwnRoles.data?.map((r) => r.role).join(",")}`,
    );

    const uVerifier = await createTempUser("verifier");
    const cVerifier = await signedInClient(uVerifier.email, pw);

    const verifierReadProposals = await cVerifier.from("proposed_updates").select("id").limit(1);
    record(
      "verifier can read proposed_updates",
      !verifierReadProposals.error,
      verifierReadProposals.error?.message ?? `ok`,
    );

    const verifierEscalate = await cVerifier
      .from("user_roles")
      .insert({ user_id: uUser.id, role: "admin" });
    record(
      "verifier blocked from INSERT user_roles (admin-only)",
      Boolean(verifierEscalate.error),
      verifierEscalate.error?.code ?? "unexpected success",
    );

    const uAdmin = await createTempUser("admin");
    const cAdmin = await signedInClient(uAdmin.email, pw);

    const adminReadRoles = await cAdmin.from("user_roles").select("role").eq("user_id", uVerifier.id);
    record(
      "admin can read all user_roles",
      !adminReadRoles.error && (adminReadRoles.data?.length ?? 0) >= 1,
      adminReadRoles.error?.message ?? `roles=${adminReadRoles.data?.map((r) => r.role).join(",")}`,
    );
  } finally {
    for (const id of createdIds) {
      await adminClient.auth.admin.deleteUser(id).catch(() => {});
    }
  }

  const failed = checks.filter((c) => !c.pass);
  console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} RLS checks passed.`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
