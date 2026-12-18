// Pembacaan environment variable Supabase di satu tempat.
// Mendukung nama key baru (publishable/secret) maupun key lama (anon/service_role).

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Environment variable ${name} belum diisi. Salin .env.example menjadi .env.local lalu isi nilainya.`,
    );
  }
  return value;
}

export function getSupabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function getSupabasePublicKey(): string {
  return required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function getSupabaseSecretKey(): string {
  return required(
    "SUPABASE_SECRET_KEY",
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
}

/**
 * Fallback ke data statis (lib/data/*) tidak aktif otomatis.
 * Hanya aktif jika WAKILKITA_ALLOW_MOCK_FALLBACK=true diset eksplisit.
 */
export function isMockFallbackAllowed(): boolean {
  return process.env.WAKILKITA_ALLOW_MOCK_FALLBACK === "true";
}
