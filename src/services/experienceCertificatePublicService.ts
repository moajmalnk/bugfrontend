import { ENV } from "@/lib/env";
import type { ExperienceCertificatePayload } from "@/lib/pdf/experienceCertificatePdf";

export type PublicExperienceCertificate = {
  verified: boolean;
  issuer: string;
  reference_no: string;
  issued_at: string | null;
  status: string;
  certificate: ExperienceCertificatePayload;
};

/**
 * Why: Public verify page must fetch without JWT — token is the credential.
 */
export async function fetchPublicExperienceCertificate(
  token: string
): Promise<PublicExperienceCertificate> {
  const clean = String(token || "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{32,64}$/.test(clean)) {
    throw new Error("Certificate not found");
  }

  const response = await fetch(
    `${ENV.API_URL}/public/experience_certificate.php?token=${encodeURIComponent(clean)}`,
    {
      method: "GET",
      credentials: "omit",
      headers: { Accept: "application/json" },
    }
  );

  const body = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: PublicExperienceCertificate;
  } | null;

  if (response.status === 410) {
    throw new Error(body?.message || "This verification link has been revoked");
  }
  if (!response.ok || !body?.success || !body.data) {
    throw new Error(body?.message || "Certificate not found");
  }
  return body.data;
}

export function experienceCertificatePublicUrl(token: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/verify/certificate/${encodeURIComponent(token)}`;
}
