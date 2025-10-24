import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { decodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import { timingSafeEqual } from "https://deno.land/std@0.224.0/crypto/timing_safe_equal.ts";

import { createAdminClient, jsonResponse } from "../_shared/supabaseClient.ts";

const AUTENTIQUE_API_TOKEN = Deno.env.get("AUTENTIQUE_API_TOKEN") ?? "";
const AUTENTIQUE_SANDBOX =
  (Deno.env.get("AUTENTIQUE_SANDBOX") ?? "true").toLowerCase() === "true";
const AUTENTIQUE_BASE_URL = AUTENTIQUE_SANDBOX
  ? "https://sandbox.autentique.com.br"
  : "https://api.autentique.com.br";
const AUTENTIQUE_GRAPHQL_URL = `${AUTENTIQUE_BASE_URL}/v2/graphql`;
const AUTENTIQUE_WEBHOOK_SECRET = Deno.env.get("AUTENTIQUE_WEBHOOK_SECRET") ??
  "";

const SIGNED_EVENTS = new Set([
  "document.finished",
  "document.signed",
  "signature.accepted",
]);
const REJECTED_EVENTS = new Set(["document.rejected", "signature.rejected"]);
const VIEWED_EVENTS = new Set(["document.viewed", "signature.viewed"]);
const SIGNATURE_HEADER_KEYS = [
  "x-autentique-signature",
  "autentique-signature",
  "x-signature",
  "x-signature-sha256",
  "x-hub-signature",
  "x-hub-signature-256",
  "autentique-signature-sha256",
  "x-autentique-signature-sha256",
];

const encoder = new TextEncoder();

const importHmacKey = async () => {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(AUTENTIQUE_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
};

const parseSignature = (raw: string): Uint8Array | null => {
  let value = raw.trim();
  if (!value) return null;

  const knownPrefixes = ["sha256=", "sha1=", "hmac-sha256=", "hmac-sha1=", "t=", "v1="];
  for (const prefix of knownPrefixes) {
    if (value.toLowerCase().startsWith(prefix)) {
      value = value.slice(prefix.length);
      break;
    }
  }

  try {
    return decodeBase64(value);
  } catch (_) {
    /* ignore */
  }

  if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) {
    const bytes = new Uint8Array(value.length / 2);
    for (let i = 0; i < value.length; i += 2) {
      bytes[i / 2] = parseInt(value.slice(i, i + 2), 16);
    }
    return bytes;
  }

  return null;
};

const verifySignature = async (payload: string, signature: string | null) => {
  if (!AUTENTIQUE_WEBHOOK_SECRET) {
    return { valid: true };
  }

  if (!signature) {
    console.warn("Missing Autentique signature header");
    return { valid: false };
  }

  const signatureBytes = parseSignature(signature);

  if (!signatureBytes) {
    console.warn("Invalid Autentique signature encoding");
    return { valid: false };
  }

  const key = await importHmacKey();
  const expectedRaw = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload),
  );
  const expected = new Uint8Array(expectedRaw);

  if (expected.length !== signatureBytes.length) {
    console.warn("Autentique signature length mismatch", {
      expectedLength: expected.length,
      receivedLength: signatureBytes.length,
    });
    return {
      valid: false,
      expected: btoa(String.fromCharCode(...expected)),
      received: btoa(String.fromCharCode(...signatureBytes)),
    };
  }

  const expectedBase64 = btoa(String.fromCharCode(...expected));
  const receivedBase64 = btoa(String.fromCharCode(...signatureBytes));
  const isValid = timingSafeEqual(expected, signatureBytes);

  if (!isValid) {
    console.warn("Autentique signature mismatch", {
      expected: expectedBase64,
      received: receivedBase64,
      header: signature,
    });
  }

  return {
    valid: isValid,
    expected: expectedBase64,
    received: receivedBase64,
  };
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  if (!bytes || bytes.length === 0) return "";
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const sanitizeForFilename = (value: string | null | undefined): string => {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[^\p{Letter}\p{Number}\s-]+/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
};

const extractRejectionReason = (
  payload: Record<string, unknown> | null | undefined,
): string | null => {
  if (!payload || typeof payload !== "object") return null;

  const reasonSources: Array<unknown> = [
    (payload as { reason?: unknown }).reason,
    (payload as { mail?: { reason?: unknown } }).mail?.reason,
  ];

  if (Array.isArray((payload as { events?: unknown }).events)) {
    for (const event of (payload as { events: unknown[] }).events) {
      if (event && typeof event === "object" && 'reason' in event) {
        reasonSources.push((event as { reason?: unknown }).reason);
      }
    }
  }

  for (const source of reasonSources) {
    if (typeof source === "string" && source.trim().length > 0) {
      return source.trim();
    }
  }

  return null;
};

const extractDocumentUuid = (
  payload: Record<string, unknown> | null | undefined,
): string | null => {
  if (!payload || typeof payload !== "object") return null;

  const possiblePaths = [
    (payload as { document?: { uuid?: string; id?: string } }).document?.uuid,
    (payload as { document?: { uuid?: string; id?: string } }).document?.id,
    (payload as { uuid?: string }).uuid,
    (payload as { document_uuid?: string }).document_uuid,
    (payload as { signature?: { document?: { uuid?: string; id?: string } } })
      .signature?.document?.uuid,
    (payload as { signature?: { document?: { uuid?: string; id?: string } } })
      .signature?.document?.id,
    (payload as { data?: { document?: { uuid?: string; id?: string } } }).data
      ?.document?.uuid,
    (payload as { data?: { document?: { uuid?: string; id?: string } } }).data
      ?.document?.id,
  ];

  const directString = (payload as { document?: string }).document;
  if (typeof directString === "string" && directString.trim().length > 0) {
    return directString.trim();
  }

  const resolved = possiblePaths.find((value) =>
    typeof value === "string" && value.trim().length > 0
  );
  return resolved ? `${resolved}`.trim() : null;
};

const fetchSignedDocument = async (documentId: string) => {
  if (!AUTENTIQUE_API_TOKEN) {
    return new Uint8Array();
  }

  const graphResponse = await fetch(AUTENTIQUE_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${AUTENTIQUE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: `query ($id: UUID!) {
        document(id: $id) {
          files {
            signed
          }
        }
      }`,
      variables: { id: documentId },
    }),
  });

  if (!graphResponse.ok) {
    const text = await graphResponse.text();
    console.error("Failed to fetch document info", graphResponse.status, text);
    throw new Error(`Autentique documento info falhou: ${graphResponse.status} ${text}`);
  }

  const graphJson = await graphResponse.json();
  const filesNode = graphJson?.data?.document?.files ?? null;
  let signedUrl: string | null = null;
  if (filesNode) {
    if (typeof filesNode === "object" && !Array.isArray(filesNode) && 'signed' in filesNode) {
      const value = (filesNode as { signed?: unknown }).signed;
      if (typeof value === "string" && value.trim().length > 0) {
        signedUrl = value.trim();
      }
    } else if (Array.isArray(filesNode)) {
      for (const entry of filesNode) {
        if (entry && typeof entry === "object" && 'signed' in entry) {
          const value = (entry as { signed?: unknown }).signed;
          if (typeof value === "string" && value.trim().length > 0) {
            signedUrl = value.trim();
            break;
          }
        }
      }
    }
  }

  if (!signedUrl || typeof signedUrl !== "string") {
    console.error("Autentique signed URL not available", graphJson);
    throw new Error(`Autentique signed URL not available: ${JSON.stringify(graphJson)}`);
  }

  const downloadResponse = await fetch(signedUrl);

  if (!downloadResponse.ok) {
    const text = await downloadResponse.text();
    console.error("Failed to download signed document", downloadResponse.status, text);
    throw new Error(`Autentique download falhou: ${downloadResponse.status} ${text}`);
  }

  const arrayBuffer = await downloadResponse.arrayBuffer();
  return new Uint8Array(arrayBuffer);
};

serve(async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  const rawBody = await req.text();
  const signatureHeader = SIGNATURE_HEADER_KEYS
    .map((key) => req.headers.get(key))
    .find((value): value is string => Boolean(value));

  let debugLogs: Array<Record<string, unknown>> = [];

  const verification = await verifySignature(rawBody, signatureHeader ?? null);
  if (!verification.valid) {
    const headersObject = Object.fromEntries(req.headers.entries());
    console.warn("Autentique signature verification failed, proceeding unsafely", {
      hasSecret: Boolean(AUTENTIQUE_WEBHOOK_SECRET),
      signatureHeader,
      availableHeaders: headersObject,
      expected: verification.expected,
      received: verification.received,
    });
  }

  let body: any;
  try {
    body = JSON.parse(rawBody);
  } catch (error) {
    console.error("Failed to parse webhook payload", error);
    return jsonResponse({ error: "Invalid payload" }, { status: 400 });
  }

  const debugMode = Boolean(body?.debug);

  const eventType: string = body?.event?.type ?? body?.event;
  const documentPayload = body?.event?.data ?? body?.data ?? body;
  const documentId = extractDocumentUuid(documentPayload);
  const rejectionReason = extractRejectionReason(
    documentPayload as Record<string, unknown> | null | undefined,
  );

  debugLogs.push({ stage: "parsed", eventType, documentId, rejectionReason });

  if (!eventType || !documentId) {
    console.warn("Missing Autentique event type or document id", {
      eventType,
      documentId,
      body,
    });
    return jsonResponse({ error: "Missing event data" }, { status: 400 });
  }

  const adminClient = createAdminClient();

  const { data: contract, error: contractError } = await adminClient
    .from("contratos")
    .select("*")
    .eq("document_id_autentique", documentId)
    .maybeSingle();

  if (contractError || !contract) {
    console.error("Contract not found for document", documentId, contractError);
    return jsonResponse({ status: "ignored", debug: debugMode ? debugLogs : undefined });
  }

  const nowIso = new Date().toISOString();
  const updates: Record<string, unknown> = {
    updated_at: nowIso,
  };
  const dealUpdates: Record<string, unknown> = {};

  if (SIGNED_EVENTS.has(eventType)) {
    updates.contrato_status = "contrato_assinado";
    updates.motivo_rejeicao = null;
      dealUpdates.deal_status = "contrato_assinado";
      dealUpdates.updated_at = nowIso;

    if (SIGNED_EVENTS.has(eventType)) {
      let pdfBase64: string | null = null;
      let storagePath: string | null = null;
      try {
        const pdf = await fetchSignedDocument(documentId);
        debugLogs.push({ stage: "downloaded", size: pdf.length });
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const dealNameSlug = sanitizeForFilename(contract.deal_name as string | null);
        const sellerSlug = sanitizeForFilename(contract.vendedor_responsavel as string | null);
        const baseFileName = [
          dealNameSlug ? `contrato-${dealNameSlug}` : "contrato",
          sellerSlug ? `por-${sellerSlug}` : null,
          timestamp,
        ]
          .filter(Boolean)
          .join("-");
        const directory = dealNameSlug ? `signed/${dealNameSlug}` : `signed/${documentId}`;
        const fileName = `${baseFileName || documentId}.pdf`;
        const path = `${directory}/${fileName}`;
        const uploadPdf = async () => await adminClient.storage
          .from("contratos_assinados")
          .upload(path, pdf, {
            upsert: true,
            contentType: "application/pdf",
          });

        let { error: uploadError } = await uploadPdf();

        if (uploadError && uploadError.message && /not found/i.test(uploadError.message)) {
          try {
            await adminClient.storage.createBucket('contratos_assinados', { public: false })
            console.info('Created missing contratos_assinados bucket')
            debugLogs.push({ stage: "bucket_created" });
          } catch (bucketError) {
            console.error('Failed to create contratos_assinados bucket', bucketError)
            debugLogs.push({ stage: "bucket_create_failed", error: String(bucketError) });
          }
          const retry = await uploadPdf();
          uploadError = retry.error ?? null;
        }

        if (uploadError) {
          console.error("Failed to upload signed contract", uploadError);
          debugLogs.push({ stage: "upload_failed", error: uploadError });
        } else {
          console.info('Signed contract stored in bucket', path)
          storagePath = path;
          debugLogs.push({ stage: "upload_success", path });
        }

        pdfBase64 = bytesToBase64(pdf);
        console.info('Signed contract converted to base64', {
          documentId,
          hasBase64: Boolean(pdfBase64),
        })
        debugLogs.push({ stage: "base64_ready", hasBase64: Boolean(pdfBase64) });
      } catch (error) {
        console.error("Failed to process signed document", error);
        debugLogs.push({ stage: "process_signed_error", error: String(error) });
      }

      if (pdfBase64 && pdfBase64.length > 0) {
        const dataUrl = `data:application/pdf;base64,${pdfBase64}`;
        updates.contrato_copia = dataUrl;
        debugLogs.push({ stage: "contract_copia_set", length: pdfBase64.length });
      }

      if (storagePath) {
        console.info('Persisting signed contract storage path', {
          storagePath,
        })
        updates.contrato_copia_path = storagePath;
        dealUpdates.deal_copia_contrato_assinado = storagePath;
        debugLogs.push({ stage: "storage_path_set", storagePath });
      }
    }
  } else if (REJECTED_EVENTS.has(eventType)) {
    updates.contrato_status = "contrato_rejeitado";
    if (rejectionReason) {
      updates.motivo_rejeicao = rejectionReason;
    }
    dealUpdates.deal_status = "contrato_rejeitado";
    dealUpdates.updated_at = nowIso;
  } else if (VIEWED_EVENTS.has(eventType)) {
    updates.contrato_status = "contrato_visualizado";
  }

  const { error: updateError } = await adminClient
    .from("contratos")
    .update(updates)
    .eq("id", contract.id);

  if (updateError) {
    console.error("Failed to update contract status from webhook", updateError);
  }

  if (Object.keys(dealUpdates).length > 0) {
    const { error: dealUpdateError } = await adminClient
      .from("deals")
      .update(dealUpdates)
      .eq("id", contract.deal_id);

    if (dealUpdateError) {
      console.error(
        "Failed to update deal from Autentique webhook",
        dealUpdateError,
      );
      debugLogs.push({ stage: "deal_update_failed", error: dealUpdateError });
    }
  }

  return jsonResponse({
    success: true,
    debug: debugMode ? debugLogs : undefined,
  });
});
