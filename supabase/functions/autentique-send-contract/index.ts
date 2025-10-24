import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

import { withCors } from "../_shared/http.ts";
import {
  createAdminClient,
  getUserFromRequest,
  jsonResponse,
  requireJson,
} from "../_shared/supabaseClient.ts";

type DeliveryMethod = "email" | "sms" | "whatsapp";

type SignatureElement = "SIGNATURE" | "NAME" | "INITIALS" | "DATE" | "CPF";

type SignerRole = "SIGNER" | "WITNESS";

type ClientSignerField = {
  id?: string;
  type: SignatureElement;
  page: number;
  pageTop?: number | null;
  pageHeight?: number | null;
  pageWidth?: number | null;
  x: number | null;
  y: number | null;
  xPercent?: number | null;
  yPercent?: number | null;
};

type ClientSigner = {
  name: string;
  email: string | null;
  phone: string | null;
  cpf?: string | null;
  deliveryMethod: DeliveryMethod;
  role: SignerRole;
  fields: ClientSignerField[];
};

type Payload = {
  dealId: string;
  templateId: string;
  signers?: ClientSigner[];
  sortable?: boolean;
  previewHtml?: string | null;
  dealSnapshot?: Record<string, unknown> | null;
};

type VariableMap = Record<string, string | null>;

const PLACEHOLDER_REGEX = /{{\s*([\w.]+)\s*}}/g;

const AUTENTIQUE_GRAPHQL_URL = "https://api.autentique.com.br/v2/graphql";

const DELIVERY_METHOD_MAP: Record<
  DeliveryMethod,
  "DELIVERY_METHOD_EMAIL" | "DELIVERY_METHOD_SMS" | "DELIVERY_METHOD_WHATSAPP"
> = {
  email: "DELIVERY_METHOD_EMAIL",
  sms: "DELIVERY_METHOD_SMS",
  whatsapp: "DELIVERY_METHOD_WHATSAPP",
};

const AUTENTIQUE_ACTION_MAP: Record<SignerRole, "SIGN" | "SIGN_AS_A_WITNESS"> =
  {
    SIGNER: "SIGN",
    WITNESS: "SIGN_AS_A_WITNESS",
  };

const isValidDeliveryMethod = (value: string): value is DeliveryMethod =>
  value === "email" || value === "sms" || value === "whatsapp";

const VALID_SIGNATURE_ELEMENTS: Set<SignatureElement> = new Set([
  "SIGNATURE",
  "NAME",
  "INITIALS",
  "DATE",
  "CPF",
]);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const clampBetween = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const clamp01 = (value: number) => clampBetween(value, 0, 1);

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const ensureHtmlContent = (raw: string | null): string => {
  if (!raw) return "<p>Contrato gerado automaticamente.</p>";

  const trimmed = raw.trim();
  if (!trimmed) return "<p>Contrato gerado automaticamente.</p>";

  const containsHtmlTags = /<\/?[a-z][\s\S]*>/i.test(trimmed);
  if (containsHtmlTags) {
    return trimmed;
  }

  const escaped = escapeHtml(trimmed).replace(/\n/g, "<br />");
  return `<p>${escaped}</p>`;
};

const normalizePhoneForAutentique = (
  value: string | null | undefined,
): string | null => {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (!digits) return null;

  let withoutDdi = digits;
  let hasDdi = false;
  if (withoutDdi.startsWith("55")) {
    withoutDdi = withoutDdi.slice(2);
    hasDdi = true;
  }

  withoutDdi = withoutDdi.replace(/^0+/, "");

  if (withoutDdi.length === 10) {
    const ddd = withoutDdi.slice(0, 2);
    const subscriber = withoutDdi.slice(2);
    withoutDdi = `${ddd}9${subscriber}`;
  }

  if (withoutDdi.length !== 11) {
    return null;
  }

  const withDdi = `55${withoutDdi}`;
  return `+${withDdi}`;
};

const buildHtmlDocument = (
  content: string | null,
  title: string | null,
): string => {
  const safeTitle = escapeHtml(title ?? "Contrato");
  const inner = ensureHtmlContent(content);
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" /><title>${safeTitle}</title></head><body>${inner}</body></html>`;
};

const normalizePlaceholder = (key: string) => {
  if (!key) return "";
  return key.startsWith("{{") ? key : `{{${key}}}`;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sanitizeDealSnapshot = (
  snapshot: unknown,
): Record<string, unknown> | null => {
  if (!isPlainObject(snapshot)) return null;

  const allowedExactKeys = new Set([
    "data_primeira_parcela",
    "parcelas_datas",
  ]);

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(snapshot)) {
    if (!key || key === "id") continue;
    if (key.startsWith("deal_") || allowedExactKeys.has(key)) {
      result[key] = value ?? null;
    }
  }

  return Object.keys(result).length > 0 ? result : null;
};

const mergeDealWithSnapshot = (
  deal: Record<string, unknown>,
  snapshot: Record<string, unknown> | null,
): Record<string, unknown> => {
  if (!snapshot) return deal;
  return { ...deal, ...snapshot };
};

const sanitizeString = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? "true" : "false";
  return null;
};

const parseFiniteNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const parseParcelDates = (raw: unknown): Record<string, unknown> | null => {
  if (!raw) return null;

  if (typeof raw === "string") {
    let normalizedSigners: ClientSigner[] = [];

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch (_error) {
      return null;
    }
    return null;
  }

  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }

  return null;
};

const normalizeDateString = (value: unknown): string | null => {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "number") {
    const fromNumber = new Date(value);
    if (Number.isNaN(fromNumber.getTime())) return null;
    return fromNumber.toISOString().slice(0, 10);
  }

  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toISOString().slice(0, 10);
};

const normalizeParcelSchedule = (
  raw: Record<string, unknown> | null,
): Record<string, string> | null => {
  if (!raw) return null;

  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!key.startsWith("deal_parcela_")) continue;
    const normalized = normalizeDateString(value);
    if (normalized) {
      result[key] = normalized;
    }
  }

  return Object.keys(result).length ? result : null;
};

const generateParcelSchedule = (
  start: unknown,
  total: unknown,
): Record<string, string> | null => {
  const normalizedStart = normalizeDateString(start);
  const numericTotal = typeof total === "number" ? total : Number(total ?? 0);

  if (!normalizedStart || !numericTotal || numericTotal <= 0) {
    return null;
  }

  const [year, month, day] = normalizedStart.split("-").map(Number);
  if (!year || !month || !day) return null;

  const base = new Date(Date.UTC(year, month - 1, day));

  const schedule: Record<string, string> = {};

  for (let index = 0; index < numericTotal; index += 1) {
    const future = new Date(base.getTime());
    future.setUTCMonth(future.getUTCMonth() + index);
    if (Number.isNaN(future.getTime())) continue;
    schedule[`deal_parcela_${index + 1}`] = future.toISOString().slice(0, 10);
  }

  return Object.keys(schedule).length ? schedule : null;
};

const formatParcelDisplay = (value: unknown): string | null => {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR").format(value);
  }

  if (typeof value === "number") {
    const fromNumber = new Date(value);
    if (Number.isNaN(fromNumber.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR").format(fromNumber);
  }

  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(trimmed);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    const dateValue = new Date(Number(year), Number(month) - 1, Number(day));
    if (Number.isNaN(dateValue.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR").format(dateValue);
  }

  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR").format(fallback);
};

const parseCurrencyValue = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value) return null;
  const stringValue = String(value);
  const normalized = stringValue.replace(/[^0-9,.-]/g, "").replace(
    /\.(?=\d{3}(?:\D|$))/g,
    "",
  ).replace(",", ".");
  const parsed = Number.parseFloat(normalized);
  return Number.isNaN(parsed) ? null : parsed;
};

const formatCurrencyValue = (value: unknown): string | null => {
  const numeric = parseCurrencyValue(value);
  if (!numeric) return null;
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(numeric);
  } catch (_error) {
    return numeric.toFixed(2);
  }
};

const getDealField = <T>(
  deal: Record<string, unknown>,
  key: string,
): T | null => {
  const value = deal[key];
  return (value ?? null) as T | null;
};

const computeParcelValue = (deal: Record<string, unknown>): number | null => {
  const rawTotal = getDealField<number | string>(deal, "deal_parcelas");
  const total = typeof rawTotal === "number" ? rawTotal : Number(rawTotal ?? 0);
  if (!total || Number.isNaN(total) || total <= 0) return null;

  const contractValue = parseCurrencyValue(
    getDealField(deal, "deal_valor_contrato"),
  );
  if (!contractValue) return null;

  return contractValue / total;
};

const buildPreview = (templateBody: string | null, variables: VariableMap) => {
  if (!templateBody) return "";
  return templateBody.replace(/{{\s*([\w.]+)\s*}}/g, (_, key) => {
    const variableKey = `{{${key}}}`;
    const value = variables[variableKey];
    return value !== undefined && value !== null ? String(value) : "";
  });
};

const encodeMarkerKey = (key: string) => encodeURIComponent(key);

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const escapeXmlEntities = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const PLACEHOLDER_PATTERN = /{{\s*[^{}]+\s*}}/g;
const MARKER_OPEN_PREFIX = "[[__CRM_VAR_OPEN__";
const MARKER_CLOSE_PREFIX = "[[__CRM_VAR_CLOSE__";
const MARKER_SUFFIX = "__]]";

const countCharOccurrences = (value: string, target: "{" | "}"): number =>
  value.split(target).length - 1;

const extractPlainTextFromRun = (runContent: string): string => {
  const matches = runContent.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g);
  if (!matches) return "";

  return matches
    .map((textTag) => {
      const inner = textTag.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/);
      return inner ? inner[1] : "";
    })
    .join("");
};

const cloneRunWithText = (baseRun: string, text: string): string => {
  if (!text) return "";

  const shouldPreserveSpace = /^\s|\s$/.test(text);
  let clone = baseRun;
  let replaced = false;

  clone = clone.replace(/<w:t[^>]*>[\s\S]*?<\/w:t>/g, (match) => {
    if (replaced) return "";
    replaced = true;

    const tagStartMatch = match.match(/<w:t[^>]*>/);
    const closingTag = "</w:t>";
    if (!tagStartMatch) {
      return `<w:t>${text}</w:t>`;
    }

    let tagStart = tagStartMatch[0];

    if (shouldPreserveSpace && !/xml:space="preserve"/.test(tagStart)) {
      tagStart = tagStart.replace("<w:t", '<w:t xml:space="preserve"');
    }

    if (!shouldPreserveSpace) {
      tagStart = tagStart.replace(/ xml:space="preserve"/, "");
    }

    return `${tagStart}${text}${closingTag}`;
  });

  if (!replaced) {
    const injectionPoint = clone.indexOf("</w:r>");
    const tagStart = shouldPreserveSpace
      ? '<w:t xml:space="preserve">'
      : "<w:t>";
    const insertion = `${tagStart}${text}</w:t>`;
    if (injectionPoint === -1) {
      return `${clone}${insertion}`;
    }
    return `${clone.slice(0, injectionPoint)}${insertion}${
      clone.slice(injectionPoint)
    }`;
  }

  return clone;
};

const mergeRunsInsideSingleRun = (content: string) =>
  content.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (run) => {
    const textContent = run.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g);
    if (!textContent) return run;

    const combined = textContent
      .map((t) => {
        const match = t.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/);
        return match ? match[1] : "";
      })
      .join("");

    if (combined.includes("{{") || combined.includes("}}")) {
      const shouldPreserveSpace = /^\s|\s$/.test(combined);
      let updatedRun = run;
      let replaced = false;

      updatedRun = updatedRun.replace(/<w:t[^>]*>[\s\S]*?<\/w:t>/g, (match) => {
        if (replaced) return "";
        replaced = true;
        const tagStartMatch = match.match(/<w:t[^>]*>/);
        if (!tagStartMatch) return `<w:t>${combined}</w:t>`;
        let tagStart = tagStartMatch[0];
        if (shouldPreserveSpace && !/xml:space="preserve"/.test(tagStart)) {
          tagStart = tagStart.replace("<w:t", '<w:t xml:space="preserve"');
        }
        if (!shouldPreserveSpace) {
          tagStart = tagStart.replace(/ xml:space="preserve"/, "");
        }
        return `${tagStart}${combined}</w:t>`;
      });

      if (!replaced) {
        const tagStart = shouldPreserveSpace
          ? '<w:t xml:space="preserve">'
          : "<w:t>";
        updatedRun = updatedRun.replace(
          "</w:r>",
          `${tagStart}${combined}</w:t></w:r>`,
        );
      }

      return updatedRun;
    }

    return run;
  });

export const fixFragmentedPlaceholdersInXml = (xmlContent: string): string => {
  const merged = mergeRunsInsideSingleRun(xmlContent);

  const runRegex = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
  const segments: Array<{ type: "run" | "other"; content: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = runRegex.exec(merged)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "other",
        content: merged.slice(lastIndex, match.index),
      });
    }
    segments.push({ type: "run", content: match[0] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < merged.length) {
    segments.push({ type: "other", content: merged.slice(lastIndex) });
  }

  const resultSegments: string[] = [];

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];

    if (segment.type !== "run") {
      resultSegments.push(segment.content);
      continue;
    }

    const baseRunText = extractPlainTextFromRun(segment.content);
    if (!baseRunText.includes("{{")) {
      resultSegments.push(segment.content);
      continue;
    }

    let combinedText = baseRunText;
    let braceBalance = countCharOccurrences(baseRunText, "{") -
      countCharOccurrences(baseRunText, "}");
    const collectedSegments: string[] = [segment.content];
    let consumed = 1;

    while (braceBalance > 0 && index + consumed < segments.length) {
      const nextSegment = segments[index + consumed];
      collectedSegments.push(nextSegment.content);

      if (nextSegment.type === "run") {
        const text = extractPlainTextFromRun(nextSegment.content);
        combinedText += text;
        braceBalance += countCharOccurrences(text, "{") -
          countCharOccurrences(text, "}");
      }

      consumed += 1;
    }

    if (!combinedText.includes("}}") || braceBalance > 0) {
      resultSegments.push(...collectedSegments);
      index += consumed - 1;
      continue;
    }

    const pieces: string[] = [];
    let cursor = 0;
    let placeholderMatch: RegExpExecArray | null;

    PLACEHOLDER_PATTERN.lastIndex = 0;
    while (
      (placeholderMatch = PLACEHOLDER_PATTERN.exec(combinedText)) !== null
    ) {
      if (placeholderMatch.index > cursor) {
        pieces.push(combinedText.slice(cursor, placeholderMatch.index));
      }
      pieces.push(placeholderMatch[0]);
      cursor = placeholderMatch.index + placeholderMatch[0].length;
    }

    if (cursor < combinedText.length) {
      pieces.push(combinedText.slice(cursor));
    }

    if (pieces.length === 0) {
      resultSegments.push(...collectedSegments);
      index += consumed - 1;
      continue;
    }

    for (const piece of pieces) {
      if (!piece) continue;
      resultSegments.push(cloneRunWithText(segment.content, piece));
    }

    index += consumed - 1;
  }

  return resultSegments.join("");
};

type ReplacementValue = string | number | boolean | null | undefined;

export const replaceDocxPlaceholders = (
  xmlContent: string,
  replacements: Record<string, ReplacementValue>,
): string => {
  let result = xmlContent;

  for (const [rawKey, rawValue] of Object.entries(replacements)) {
    const key = rawKey.trim();
    if (!key) continue;

    const value = rawValue === null || rawValue === undefined
      ? ""
      : String(rawValue);
    const escapedValue = escapeXmlEntities(value);
    const keyPattern = new RegExp(`{{\\s*${escapeRegex(key)}\\s*}}`, "g");
    const encodedKey = encodeMarkerKey(key);
    const openMarker = `${MARKER_OPEN_PREFIX}${encodedKey}${MARKER_SUFFIX}`;
    const closeMarker = `${MARKER_CLOSE_PREFIX}${encodedKey}${MARKER_SUFFIX}`;
    result = result.replace(
      keyPattern,
      `${openMarker}${escapedValue}${closeMarker}`,
    );
  }

  return result;
};

const replaceDocxPlaceholdersPlain = (
  xmlContent: string,
  replacements: Record<string, string>,
): string => {
  let result = xmlContent;

  for (const [rawKey, rawValue] of Object.entries(replacements)) {
    const key = rawKey.trim();
    if (!key) continue;

    const value = escapeXmlEntities(rawValue ?? "");
    const keyPattern = new RegExp(`{{\\s*${escapeRegex(key)}\\s*}}`, "g");
    result = result.replace(keyPattern, value);
  }

  const openMarkerPattern = new RegExp(
    `${escapeRegex(MARKER_OPEN_PREFIX)}[^[]*${escapeRegex(MARKER_SUFFIX)}`,
    "g",
  );
  const closeMarkerPattern = new RegExp(
    `${escapeRegex(MARKER_CLOSE_PREFIX)}[^[]*${escapeRegex(MARKER_SUFFIX)}`,
    "g",
  );

  return result
    .replace(openMarkerPattern, "")
    .replace(closeMarkerPattern, "");
};

const buildDocxReplacementMap = (
  variables: VariableMap,
): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const [key, value] of Object.entries(variables)) {
    const trimmedKey = key.replace(/^{{\s*/, "").replace(/\s*}}$/, "");
    map[trimmedKey] = value ?? "";
  }
  return map;
};

const computeVariables = (
  templateBody: string | null,
  templateVariables: Array<
    { variable_key: string; source: string; column_name: string | null }
  >,
  deal: Record<string, unknown>,
  lead: Record<string, unknown> | null,
): VariableMap => {
  const map: VariableMap = {};

  const setValue = (placeholder: string, value: unknown) => {
    const normalized = normalizePlaceholder(placeholder);
    const isCurrency = normalized === "{{deal_valor_contrato}}" ||
      normalized === "{{valor_parcela}}";
    const isParcelDate = /^{{deal_parcela_\d+}}$/.test(normalized);

    let formatted: string | null;

    if (isCurrency) {
      formatted = formatCurrencyValue(value);
    } else if (isParcelDate && value) {
      formatted = formatParcelDisplay(value);
    } else {
      formatted = sanitizeString(value);
    }

    map[normalized] = formatted;
  };

  for (const variable of templateVariables ?? []) {
    const key = variable.variable_key;
    if (!key) continue;

    const column = variable.column_name ?? key.replace(/[{}]/g, "");

    if (variable.source === "deal") {
      setValue(key, getDealField(deal, column));
      continue;
    }

    if (variable.source === "lead") {
      setValue(key, lead ? lead[column] : null);
      continue;
    }

    setValue(key, null);
  }

  const ensureDealValues = () => {
    for (const [key, value] of Object.entries(deal)) {
      if (!key.startsWith("deal_")) continue;
      setValue(key, value);
    }

    const storedParcels = normalizeParcelSchedule(
      parseParcelDates(getDealField(deal, "parcelas_datas")),
    );

    const rawParcelTotal = getDealField<number | string>(deal, "deal_parcelas");
    const parcelTotal = typeof rawParcelTotal === "number"
      ? rawParcelTotal
      : Number(rawParcelTotal ?? 0);

    const fallbackSchedule = generateParcelSchedule(
      getDealField(deal, "data_primeira_parcela") ??
        storedParcels?.deal_parcela_1 ??
        null,
      parcelTotal,
    );

    const effectiveSchedule = storedParcels ?? fallbackSchedule;

    if (effectiveSchedule) {
      for (
        const [parcelKey, parcelValue] of Object.entries(effectiveSchedule)
      ) {
        if (parcelKey.startsWith("deal_parcela_")) {
          setValue(parcelKey, parcelValue);
        }
      }
    }

    if (parcelTotal && parcelTotal > 0) {
      for (let index = 1; index <= parcelTotal; index += 1) {
        const parcelKey = `deal_parcela_${index}`;
        if (normalizePlaceholder(parcelKey) in map) continue;
        const parcelValue = effectiveSchedule?.[parcelKey] ??
          fallbackSchedule?.[parcelKey] ?? null;
        setValue(parcelKey, parcelValue);
      }
    }

    const computedParcelValue = computeParcelValue(deal);
    if (computedParcelValue) {
      setValue("valor_parcela", computedParcelValue);
    }
  };

  const ensureLeadValues = () => {
    if (!lead) return;
    for (const [key, value] of Object.entries(lead)) {
      if (!key.startsWith("lead_")) continue;
      setValue(key, value);
    }
  };

  ensureDealValues();
  ensureLeadValues();

  if (templateBody) {
    const matches = templateBody.matchAll(PLACEHOLDER_REGEX);
    for (const match of matches) {
      const rawKey = match[0];
      const normalized = normalizePlaceholder(rawKey);
      if (normalized in map) continue;

      const columnKey = normalized.replace(/[{}]/g, "");

      if (columnKey.startsWith("deal_")) {
        setValue(normalized, getDealField(deal, columnKey));
        continue;
      }

      if (columnKey.startsWith("lead_")) {
        setValue(normalized, lead ? lead[columnKey] : null);
        continue;
      }

      if (columnKey === "valor_parcela") {
        setValue(normalized, computeParcelValue(deal));
        continue;
      }
    }
  }

  return map;
};

const prepareDocxFromTemplate = async (
  storagePath: string,
  replacements: Record<string, string>,
) => {
  const adminClient = createAdminClient();
  const { data, error } = await adminClient.storage
    .from("contract_templates")
    .download(storagePath);

  if (error || !data) {
    console.error("Failed to download contract template DOCX", error);
    throw new Error("Não foi possível baixar o template do contrato.");
  }

  const arrayBuffer = await data.arrayBuffer();
  const { default: PizZip } = await import(
    "https://esm.sh/pizzip@3.1.5?no-check"
  );

  const sourceZip = new PizZip(arrayBuffer);
  const fixedZip = new PizZip();
  const allFiles = sourceZip.file(/.*/);

  for (const file of allFiles) {
    const fileName = file.name;
    if (/word\/(document|header\d*|footer\d*)\.xml/.test(fileName)) {
      const xmlContent = file.asText();
      const fixedXml = fixFragmentedPlaceholdersInXml(xmlContent);
      const replacedXml = replaceDocxPlaceholdersPlain(fixedXml, replacements);
      fixedZip.file(fileName, replacedXml);
    } else {
      fixedZip.file(fileName, file.asUint8Array());
    }
  }

  const buffer = fixedZip.generate({ type: "uint8array" }) as Uint8Array;
  return buffer;
};

const createAutentiqueDocument = async (
  documentName: string,
  documentContent: string | null,
  signers: ClientSigner[],
  sortable: boolean,
  documentFile?:
    | { buffer: Uint8Array; mimeType: string; filename: string }
    | null,
) => {
  const AUTENTIQUE_API_TOKEN = Deno.env.get("AUTENTIQUE_API_TOKEN") ?? "";
  if (!AUTENTIQUE_API_TOKEN) {
    return {
      simulated: true,
      documentId: `simulado-${crypto.randomUUID()}`,
    };
  }

  if (!signers.length) {
    throw new Error("Nenhum participante informado para criar o documento.");
  }

  const hasSigner = signers.some((participant) =>
    participant.role === "SIGNER"
  );
  if (!hasSigner) {
    throw new Error("É necessário informar pelo menos um signatário.");
  }

  const encoder = new TextEncoder();
  const htmlDocument = buildHtmlDocument(documentContent, documentName);

  // Estratégia de upload: se o cliente enviou previewHtml, priorizamos HTML (mesmo se houver DOCX).
  // Caso contrário, é possível forçar DOCX via AUTENTIQUE_FORCE_DOCX=true.
  const FORCE_DOCX =
    (Deno.env.get("AUTENTIQUE_FORCE_DOCX") ?? "false").toLowerCase() === "true";

  const clientProvidedHtml = typeof documentContent === "string" &&
    documentContent.trim().length > 0 &&
    // heurística: nosso builder sempre envolve com <html>...
    /<html[\s\S]*?>[\s\S]*<\/html>/i.test(htmlDocument);

  const selectedFile = clientProvidedHtml
    ? null
    : (FORCE_DOCX ? documentFile : documentFile);
  const fileBuffer = selectedFile?.buffer ?? encoder.encode(htmlDocument);
  const fileMimeType = selectedFile?.mimeType ?? "text/html; charset=utf-8";
  const fileName = selectedFile?.filename ??
    `${(documentName || "contrato").replace(/[^a-zA-Z0-9-_]+/g, "-")}.html`;

  console.log(
    "[Autentique] Prepared signers payload",
    JSON.stringify(signers.map((item) => ({
      name: item.name,
      email: item.email,
      phone: item.phone,
      deliveryMethod: item.deliveryMethod,
    }))),
  );

  const operations = {
    query:
      `mutation CreateDocument($document: DocumentInput!, $signers: [SignerInput!]!, $file: Upload!) {
      createDocument(document: $document, signers: $signers, file: $file) {
        id
        name
      }
    }`,
    variables: {
      document: {
        name: documentName,
        message: "Documento protegido por criptografia avançada",
        refusable: true,
        sortable,
        new_signature_style: true,
      },
      signers: signers.map((signer) => ({
        name: signer.name,
        email: signer.email ?? undefined,
        phone: signer.phone ?? undefined,
        action: AUTENTIQUE_ACTION_MAP[signer.role] ?? "SIGN",
        delivery_method: DELIVERY_METHOD_MAP[signer.deliveryMethod],
        configs: signer.cpf ? { cpf: signer.cpf } : undefined,
        positions: signer.fields.length
          ? signer.fields.map((field) => {
            const pageWidth =
              isFiniteNumber(field.pageWidth) && field.pageWidth > 0
                ? field.pageWidth
                : null;
            const pageHeight =
              isFiniteNumber(field.pageHeight) && field.pageHeight > 0
                ? field.pageHeight
                : null;
            const pageTop = isFiniteNumber(field.pageTop) ? field.pageTop : 0;

            let xRatio = isFiniteNumber(field.xPercent)
              ? clamp01(field.xPercent)
              : null;
            if (
              xRatio === null && pageWidth !== null && isFiniteNumber(field.x)
            ) {
              const clampedX = clampBetween(field.x, 0, pageWidth);
              xRatio = pageWidth > 0 ? clamp01(clampedX / pageWidth) : 0;
            }
            if (xRatio === null) {
              xRatio = 0;
            }

            let yRatio = isFiniteNumber(field.yPercent)
              ? clamp01(field.yPercent)
              : null;
            if (
              yRatio === null && pageHeight !== null && isFiniteNumber(field.y)
            ) {
              const relativeY = field.y - pageTop;
              const clampedRelativeY = clampBetween(relativeY, 0, pageHeight);
              yRatio = pageHeight > 0
                ? clamp01(clampedRelativeY / pageHeight)
                : 0;
            }
            if (yRatio === null) {
              yRatio = 0;
            }

            const normalizedX01 = clamp01(xRatio);
            const normalizedY01 = clamp01(yRatio);
            const POSITION_SCALE_RAW = Number(
              Deno.env.get("AUTENTIQUE_POSITION_SCALE") ?? "100",
            );
            const POSITION_SCALE =
              Number.isFinite(POSITION_SCALE_RAW) && POSITION_SCALE_RAW > 0
                ? POSITION_SCALE_RAW
                : 100;
            const normalizedX = Number(
              (normalizedX01 * POSITION_SCALE).toFixed(2),
            );
            const normalizedY = Number(
              (normalizedY01 * POSITION_SCALE).toFixed(2),
            );

            const ZERO_BASED =
              (Deno.env.get("AUTENTIQUE_PAGE_ZERO_BASED") ?? "false")
                .toLowerCase() === "true";
            return {
              type: field.type,
              x: normalizedX,
              y: normalizedY,
              z: ZERO_BASED ? Math.max(0, field.page - 1) : field.page,
            };
          })
          : undefined,
      })),
      file: null,
    },
  };

  const formData = new FormData();
  formData.append("operations", JSON.stringify(operations));
  formData.append("map", JSON.stringify({ file: ["variables.file"] }));
  formData.append(
    "file",
    new Blob([fileBuffer], { type: fileMimeType }),
    fileName,
  );

  const response = await fetch(AUTENTIQUE_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${AUTENTIQUE_API_TOKEN}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const text = await response.text();
    console.error("Autentique error", response.status, text);
    const sanitized = text && text.trim().length > 0
      ? text.trim()
      : `status ${response.status}`;
    throw new Error(`Autentique API retornou um erro: ${sanitized}`);
  }

  const result = await response.json() as {
    errors?: Array<
      { message?: string; extensions?: Record<string, unknown> | null }
    >;
    data?: {
      createDocument?: {
        id: string;
        name?: string;
      };
    };
  };

  if (result.errors && result.errors.length) {
    const message = result.errors
      .map((item) => {
        const messageParts: string[] = [];
        if (item.message && item.message.trim()) {
          messageParts.push(item.message.trim());
        }
        if (item.extensions && Object.keys(item.extensions).length > 0) {
          try {
            messageParts.push(JSON.stringify(item.extensions));
          } catch (_error) {
            // ignore JSON stringify errors
          }
        }
        return messageParts.join(" :: ") ||
          "Erro desconhecido ao criar documento";
      })
      .join("; ");
    throw new Error(message || "Erro desconhecido ao criar documento");
  }

  const document = result.data?.createDocument;
  if (!document) {
    throw new Error("Não foi possível criar o documento na Autentique.");
  }

  return {
    simulated: false,
    documentId: document.id,
  };
};

serve((req) => {
  return withCors(req, async () => {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, { status: 405 });
    }

    const { client, user } = await getUserFromRequest(req);

    if (!user) {
      return jsonResponse({ error: "Unauthorized" }, { status: 401 });
    }

    let body: Payload;
    try {
      body = await requireJson<Payload>(req);
    } catch (error) {
      if (error instanceof Response) return error;
      return jsonResponse({ error: "Invalid request body" }, { status: 400 });
    }

    if (!body.dealId || !body.templateId) {
      return jsonResponse({ error: "Parâmetros inválidos." }, { status: 400 });
    }

    const { data: requesterProfile, error: profileError } = await client
      .from("equipe")
      .select("id, role, user_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !requesterProfile) {
      console.error("Failed to load requester profile", profileError);
      return jsonResponse({ error: "Não foi possível validar permissões." }, {
        status: 403,
      });
    }

    const { data: deal, error: dealError } = await client
      .from("deals")
      .select("*")
      .eq("id", body.dealId)
      .maybeSingle();

    if (dealError || !deal) {
      console.error("Failed to load deal", dealError);
      return jsonResponse({ error: "Negócio não encontrado." }, {
        status: 404,
      });
    }

    const isAuthorized = requesterProfile.role === "admin" ||
      deal.vendedor_responsavel === requesterProfile.id ||
      deal.vendedor_responsavel === user.id;

    if (!isAuthorized) {
      return jsonResponse(
        { error: "Usuário sem permissão para gerar contrato." },
        { status: 403 },
      );
    }

    const { data: template, error: templateError } = await client
      .from("contract_templates")
      .select("*, variables:contract_template_variables(*)")
      .eq("id", body.templateId)
      .maybeSingle();

    if (templateError || !template) {
      console.error("Failed to load template", templateError);
      return jsonResponse({ error: "Template não encontrado." }, {
        status: 404,
      });
    }

    const { data: lead } = await client
      .from("leads_captura")
      .select("*")
      .eq("id", body.dealId)
      .maybeSingle();

    const dealSnapshot = sanitizeDealSnapshot(body.dealSnapshot ?? null);
    const dealData = mergeDealWithSnapshot(
      deal as Record<string, unknown>,
      dealSnapshot,
    );

    const variables = computeVariables(
      template.template_body ?? null,
      template.variables ?? [],
      dealData,
      lead ?? null,
    );
    const preview = typeof (body as any).previewHtml === "string" &&
        (body as any).previewHtml.trim().length > 0
      ? (body as any).previewHtml
      : buildPreview(template.template_body ?? null, variables);
    const replacementMap = buildDocxReplacementMap(variables);

    let documentContent: string | null = preview ?? null;
    let documentFile:
      | { buffer: Uint8Array; mimeType: string; filename: string }
      | null = null;

    const storagePath = (template.storage_path as string | null) ?? null;
    if (storagePath) {
      try {
        const docxBuffer = await prepareDocxFromTemplate(
          storagePath,
          replacementMap,
        );
        const sanitizedName = (template.nome || "contrato").replace(
          /[^a-zA-Z0-9-_]+/g,
          "-",
        );
        documentFile = {
          buffer: docxBuffer,
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          filename: `${sanitizedName || "contrato"}.docx`,
        };
      } catch (docxError) {
        console.error("Failed to prepare DOCX for Autentique", docxError);
        documentFile = null;
        documentContent = preview ?? null;
      }
    }

    let normalizedSigners: ClientSigner[] = [];

    try {
      const rawSigners = Array.isArray(body.signers) ? body.signers : [];
      normalizedSigners = [];

      for (const signer of rawSigners) {
        if (!signer) continue;
        const method =
          signer.deliveryMethod && isValidDeliveryMethod(signer.deliveryMethod)
            ? signer.deliveryMethod
            : "email";

        const rawRole = typeof signer.role === "string"
          ? signer.role.toUpperCase()
          : "SIGNER";
        const role: SignerRole = rawRole === "WITNESS" ? "WITNESS" : "SIGNER";
        const participantLabel = role === "WITNESS"
          ? "testemunha"
          : "signatário";
        const participantDisplay = role === "WITNESS"
          ? "A testemunha"
          : "O signatário";

        const name = typeof signer.name === "string" ? signer.name.trim() : "";
        if (!name) {
          return jsonResponse({
            error: `Informe o nome de cada ${participantLabel}.`,
          }, { status: 400 });
        }

        const emailRaw = typeof signer.email === "string" && signer.email.trim()
          ? signer.email.trim()
          : null;
        const phoneRaw = normalizePhoneForAutentique(
          typeof signer.phone === "string" ? signer.phone : null,
        );
        const email = method === "email" ? emailRaw : null;
        const phone = method === "email" ? null : phoneRaw;
        const cpfDigits = typeof signer.cpf === "string"
          ? signer.cpf.replace(/\D/g, "")
          : null;
        const cpf = cpfDigits && cpfDigits.length === 11 ? cpfDigits : null;

        if (method === "email" && !email) {
          return jsonResponse({
            error:
              `${participantDisplay} ${name} precisa de um email para o método selecionado.`,
          }, { status: 400 });
        }

        if ((method === "sms" || method === "whatsapp") && !phone) {
          return jsonResponse({
            error:
              `${participantDisplay} ${name} precisa de um telefone válido com DDI 55 (ex.: +5511999999999).`,
          }, { status: 400 });
        }

        const normalizedFields: ClientSignerField[] = [];
        if (Array.isArray(signer.fields)) {
          for (const rawField of signer.fields) {
            if (!rawField) continue;
            const rawType = typeof rawField.type === "string"
              ? (rawField.type.toUpperCase() as SignatureElement)
              : null;
            if (!rawType || !VALID_SIGNATURE_ELEMENTS.has(rawType)) {
              return jsonResponse({
                error: "Tipo de campo de assinatura inválido.",
              }, { status: 400 });
            }

            const page = parseFiniteNumber(rawField.page);
            if (page === null || page < 1) {
              return jsonResponse({ error: "Número de página inválido." }, {
                status: 400,
              });
            }

            const pageTop = parseFiniteNumber(rawField.pageTop) ?? 0;
            const pageHeight = parseFiniteNumber(rawField.pageHeight);
            const pageWidth = parseFiniteNumber(rawField.pageWidth);
            const x = parseFiniteNumber(rawField.x);
            const y = parseFiniteNumber(rawField.y);
            const xPercent = parseFiniteNumber(rawField.xPercent);
            const yPercent = parseFiniteNumber(rawField.yPercent);

            if (xPercent === null && x === null) {
              return jsonResponse(
                { error: "Coordenada horizontal inválida." },
                { status: 400 },
              );
            }

            if (yPercent === null && y === null) {
              return jsonResponse({ error: "Coordenada vertical inválida." }, {
                status: 400,
              });
            }

            normalizedFields.push({
              type: rawType,
              page: Math.max(1, Math.round(page)),
              pageTop,
              pageHeight,
              pageWidth,
              x: x ?? null,
              y: y ?? null,
              xPercent: xPercent !== null ? clamp01(xPercent) : null,
              yPercent: yPercent !== null ? clamp01(yPercent) : null,
            });
          }
        }

        normalizedSigners.push({
          name,
          email,
          phone,
          cpf,
          deliveryMethod: method,
          role,
          fields: normalizedFields,
        });
      }

      if (!normalizedSigners.length) {
        const fallbackName = getDealField<string>(dealData, "deal_full_name") ??
          "Cliente";
        const fallbackEmailRaw = getDealField<string>(dealData, "deal_email") ??
          null;
        const fallbackPhoneRaw = getDealField<string>(dealData, "deal_phone") ??
          null;

        const normalizedEmail =
          fallbackEmailRaw && String(fallbackEmailRaw).trim().length
            ? String(fallbackEmailRaw).trim()
            : null;

        const normalizedPhone = normalizePhoneForAutentique(
          typeof fallbackPhoneRaw === "string" ? fallbackPhoneRaw : null,
        );

        if (!normalizedEmail && !normalizedPhone) {
          return jsonResponse({
            error:
              "Adicione pelo menos um signatário com email ou telefone válido antes de enviar o contrato.",
          }, { status: 400 });
        }

        const deliveryMethod: DeliveryMethod = normalizedEmail
          ? "email"
          : "whatsapp";

        normalizedSigners.push({
          name: fallbackName,
          email: deliveryMethod === "email" ? normalizedEmail : null,
          phone: deliveryMethod === "email" ? null : normalizedPhone,
          cpf: getDealField<string>(dealData, "deal_cpf") ?? null,
          deliveryMethod,
          role: "SIGNER",
          fields: [],
        });
      }

      const hasSigner = normalizedSigners.some((participant) =>
        participant.role === "SIGNER"
      );
      if (!hasSigner) {
        return jsonResponse({ error: "Informe pelo menos um signatário." }, {
          status: 400,
        });
      }

      const sellerIdRaw = dealData?.vendedor_responsavel ?? deal?.vendedor_responsavel;
      const sellerId =
        typeof sellerIdRaw === "string" && sellerIdRaw.trim().length > 0
          ? sellerIdRaw.trim()
          : null;

      let sellerDisplayName: string | null = null;

      if (sellerId) {
        const { data: sellerProfile } = await client
          .from("equipe")
          .select("id, user_name")
          .eq("id", sellerId)
          .maybeSingle();

        if (sellerProfile && typeof sellerProfile.user_name === "string") {
          const trimmed = sellerProfile.user_name.trim();
          if (trimmed.length > 0) {
            sellerDisplayName = trimmed;
          }
        }
      }

      if (!sellerDisplayName && typeof requesterProfile.user_name === "string") {
        const trimmed = requesterProfile.user_name.trim();
        if (trimmed.length > 0) {
          sellerDisplayName = trimmed;
        }
      }

      if (!sellerDisplayName) {
        sellerDisplayName = "Equipe Meu Nome Ok";
      }

      const rawDealName = (getDealField<string>(dealData, "deal_full_name") ?? "")
        .trim();
      const documentRecipient = rawDealName.length > 0
        ? rawDealName
        : "cliente";
      const documentEmitter = sellerDisplayName ?? "Equipe Meu Nome Ok";
      const documentName =
        `Contrato gerado por ${documentEmitter} para ${documentRecipient}`;

      const sendResult = await createAutentiqueDocument(
        documentName,
        documentContent,
        normalizedSigners,
        Boolean(body.sortable),
        documentFile,
      );

      const storedPreview = documentContent ?? preview ?? null;

      const adminClient = createAdminClient();

      const contractPrimarySigner = normalizedSigners.find((participant) =>
        participant.role === "SIGNER"
      ) ??
        normalizedSigners[0];

      const contractPayload = {
        deal_id: body.dealId,
        user_id: user.id,
        deal_name: getDealField<string>(dealData, "deal_full_name"),
        deal_phone: getDealField<string>(dealData, "deal_phone"),
        deal_email: getDealField<string>(dealData, "deal_email"),
        vendedor_responsavel: (deal.vendedor_responsavel as string | null) ??
          null,
        contrato_template: storedPreview,
        contrato_nome: documentName,
        contrato_metodo: contractPrimarySigner?.deliveryMethod ?? "email",
        contrato_status: "contrato_enviado",
        contrato_copia: storedPreview,
        document_id_autentique: sendResult.documentId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { error: contractError } = await adminClient
        .from("contratos")
        .insert(contractPayload);

      if (contractError) {
        console.error("Failed to insert contract record", contractError);
      }

      const { error: dealUpdateError } = await adminClient
        .from("deals")
        .update({
          deal_status: "contrato_enviado",
          updated_at: new Date().toISOString(),
        })
        .eq("id", body.dealId);

      if (dealUpdateError) {
        console.error(
          "Failed to update deal status after contract generation",
          dealUpdateError,
        );
      }

      return jsonResponse({
        success: true,
        documentId: sendResult.documentId,
        simulated: sendResult.simulated,
        preview,
        signers: normalizedSigners,
        sortable: Boolean(body.sortable),
      });
    } catch (error) {
      const safeSigners = normalizedSigners.map((signer) => ({
        name: signer.name,
        email: signer.email,
        phone: signer.phone,
        deliveryMethod: signer.deliveryMethod,
      }));
      const message = (error as Error).message;
      console.error("Failed to generate Autentique contract", {
        message,
        signers: safeSigners,
      });
      return jsonResponse({
        error: `${message} :: payload=${JSON.stringify(safeSigners)}`,
      }, { status: 200 });
    }
  });
});
