import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AnalyzeRequestBodySchema,
  InputValidationError,
  ModelProposalSchema,
  ValidatorRejectionError,
  assertNoDangerousKeys,
  runRulesEngine,
  safeJsonParse,
  sanitiseRequestText,
  validateAnalysisProposal
} from '../shared/index.js';
import type { ApiErrorCode, Evidence, Item, ModelProposal } from '../shared/index.js';
import { ProviderError, createProviderFromEnv } from './provider.js';
import type { AnalysisProvider } from './provider.js';

export const MAX_BODY_BYTES = 16 * 1024;
export const DEFAULT_DAILY_CALL_CAP = 200;

export interface SafeLogEntry {
  requestId: string;
  status: number;
  durationMs: number;
  errorCode?: ApiErrorCode;
  upstreamStatus?: number;
}

export class DailyCapLimiter {
  private dayKey = '';
  private count = 0;
  private readonly now: () => Date;

  public constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  public tryConsume(cap: number): boolean {
    if (cap <= 0) {
      return false;
    }
    const today = this.now().toISOString().slice(0, 10);
    if (today !== this.dayKey) {
      this.dayKey = today;
      this.count = 0;
    }
    if (this.count >= cap) {
      return false;
    }
    this.count += 1;
    return true;
  }

  public reset(): void {
    this.dayKey = '';
    this.count = 0;
  }
}

export const defaultDailyCapLimiter = new DailyCapLimiter();

export interface AnalyzeHandlerDependencies {
  getProvider?: () => AnalysisProvider | null;
  limiter?: DailyCapLimiter;
  getDailyCap?: () => number;
  log?: (entry: SafeLogEntry) => void;
}

function getHeaderString(
  headers: IncomingMessage['headers'],
  name: string
): string | undefined {
  const val = headers[name.toLowerCase()];
  if (Array.isArray(val)) {
    return val[0];
  }
  return val;
}

function isSameOriginRequest(headers: IncomingMessage['headers']): boolean {
  const secFetchSite = getHeaderString(headers, 'sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false;
  }

  const origin = getHeaderString(headers, 'origin')?.trim();
  if (origin) {
    const rawHost =
      getHeaderString(headers, 'x-forwarded-host')?.trim() ??
      getHeaderString(headers, 'host')?.trim();
    if (!rawHost) {
      return false;
    }
    const expectedHost = rawHost.split(',')[0]?.trim().toLowerCase();
    if (!expectedHost) {
      return false;
    }

    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      return false;
    }
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return false;
    }
    if (parsedOrigin.host.toLowerCase() !== expectedHost) {
      return false;
    }

    const forwardedProto = getHeaderString(headers, 'x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    if (forwardedProto && parsedOrigin.protocol !== `${forwardedProto}:`) {
      return false;
    }
  }

  return true;
}

class PayloadTooLargeError extends Error {}

async function readJsonBodyWithLimit(req: IncomingMessage, maxBytes: number): Promise<string> {
  const declaredLen = getHeaderString(req.headers, 'content-length');
  if (declaredLen !== undefined) {
    const parsedLen = Number.parseInt(declaredLen, 10);
    if (!Number.isFinite(parsedLen) || parsedLen < 0 || parsedLen > maxBytes) {
      throw new PayloadTooLargeError('Content-Length exceeds limit.');
    }
  }

  const reqWithBody = req as IncomingMessage & { body?: unknown };

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  if (req.readable !== false && !req.readableEnded) {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        throw new PayloadTooLargeError('Body exceeds limit.');
      }
      chunks.push(buf);
    }
  }

  if (totalBytes > 0) {
    return Buffer.concat(chunks).toString('utf8');
  }

  if (reqWithBody.body !== undefined) {
    if (typeof reqWithBody.body === 'string') {
      if (Buffer.byteLength(reqWithBody.body, 'utf8') > maxBytes) {
        throw new PayloadTooLargeError('Body exceeds limit.');
      }
      return reqWithBody.body;
    }
    if (Buffer.isBuffer(reqWithBody.body)) {
      if (reqWithBody.body.byteLength > maxBytes) {
        throw new PayloadTooLargeError('Body exceeds limit.');
      }
      return reqWithBody.body.toString('utf8');
    }
    assertNoDangerousKeys(reqWithBody.body);
    const serialized = JSON.stringify(reqWithBody.body);
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      throw new PayloadTooLargeError('Body exceeds limit.');
    }
    return serialized;
  }

  return '';
}

function resolveDailyCap(): number {
  const raw = process.env.DAILY_CALL_CAP?.trim();
  if (!raw) {
    return DEFAULT_DAILY_CALL_CAP;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_DAILY_CALL_CAP;
  }
  return parsed;
}

function writeJsonResponse(
  res: ServerResponse,
  status: number,
  body: unknown
): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

function sendError(
  res: ServerResponse,
  status: number,
  errorCode: ApiErrorCode,
  requestId: string,
  startedAt: number,
  log: (entry: SafeLogEntry) => void,
  upstreamStatus?: number
): void {
  writeJsonResponse(res, status, { error: errorCode });
  log({
    requestId,
    status,
    durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    errorCode,
    ...(upstreamStatus !== undefined ? { upstreamStatus } : {})
  });
}

async function callProviderWithSingleRetry(
  provider: AnalysisProvider,
  analysedText: string,
  projectType?: string
): Promise<unknown> {
  let attempt = 0;
  while (attempt < 2) {
    attempt += 1;
    try {
      const rawProposal = await provider.analyze(analysedText, projectType);
      if (typeof rawProposal === 'string') {
        try {
          return safeJsonParse(rawProposal);
        } catch {
          throw new ProviderError('INVALID_OUTPUT', 'Malformed JSON string from provider.', false);
        }
      }
      return rawProposal;
    } catch (err) {
      if (err instanceof ProviderError) {
        if (err.retryable && attempt === 1) {
          continue;
        }
        throw err;
      }
      if (attempt === 1) {
        continue;
      }
      throw new ProviderError('PROVIDER_ERROR', 'Provider failed after retry.', false);
    }
  }
  throw new ProviderError('PROVIDER_ERROR', 'Provider failed.', false);
}

function evidenceOverlaps(a: Evidence, b: Evidence): boolean {
  return a.start < b.end && b.start < a.end;
}

function mergeRulesChecksIntoProposal(
  proposal: unknown,
  analysedText: string,
  projectTypeHint?: ModelProposal['projectType']
): unknown {
  const parsed = ModelProposalSchema.safeParse(proposal);
  if (!parsed.success) {
    return proposal;
  }

  const rules = runRulesEngine(analysedText, projectTypeHint ?? parsed.data.projectType);
  const existingEvidence: Evidence[] = [];
  for (const item of parsed.data.items) {
    for (const ev of item.evidence) {
      existingEvidence.push(ev);
    }
  }

  const mergedItems: Item[] = [...parsed.data.items];
  for (const ruleItem of rules.items) {
    if (mergedItems.length >= 40) {
      break;
    }
    const primary = ruleItem.evidence[0];
    if (!primary) {
      continue;
    }
    const overlapsExisting = existingEvidence.some((ev) => evidenceOverlaps(ev, primary));
    if (!overlapsExisting) {
      mergedItems.push(ruleItem);
      existingEvidence.push(primary);
    }
  }

  return {
    ...parsed.data,
    items: mergedItems
  };
}

/**
 * Hardened Vercel-compatible request handler for POST /api/analyze.
 */
export async function handleAnalyzeRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: AnalyzeHandlerDependencies = {}
): Promise<void> {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  const log =
    deps.log ??
    ((entry: SafeLogEntry) => {
      console.info(JSON.stringify(entry));
    });

  if (req.method !== 'POST') {
    sendError(res, 405, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  if (!isSameOriginRequest(req.headers)) {
    sendError(res, 403, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  const contentType = getHeaderString(req.headers, 'content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    sendError(res, 415, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  let rawBodyText: string;
  try {
    rawBodyText = await readJsonBodyWithLimit(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendError(res, 413, 'INPUT_INVALID', requestId, startedAt, log);
      return;
    }
    sendError(res, 400, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  let parsedBody: unknown;
  try {
    parsedBody = safeJsonParse(rawBodyText);
  } catch {
    sendError(res, 400, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  const bodyResult = AnalyzeRequestBodySchema.safeParse(parsedBody);
  if (!bodyResult.success) {
    sendError(res, 400, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  let sanitised;
  try {
    sanitised = sanitiseRequestText(bodyResult.data.request_text);
  } catch (err) {
    if (err instanceof InputValidationError) {
      sendError(res, 400, 'INPUT_INVALID', requestId, startedAt, log);
      return;
    }
    sendError(res, 400, 'INPUT_INVALID', requestId, startedAt, log);
    return;
  }

  const limiter = deps.limiter ?? defaultDailyCapLimiter;
  const dailyCap = deps.getDailyCap ? deps.getDailyCap() : resolveDailyCap();
  if (!limiter.tryConsume(dailyCap)) {
    sendError(res, 429, 'RATE_LIMITED', requestId, startedAt, log);
    return;
  }

  const provider = deps.getProvider ? deps.getProvider() : createProviderFromEnv();
  if (!provider) {
    sendError(res, 503, 'PROVIDER_ERROR', requestId, startedAt, log);
    return;
  }

  let proposal: unknown;
  try {
    proposal = await callProviderWithSingleRetry(
      provider,
      sanitised.analysedText,
      bodyResult.data.project_type
    );
  } catch (err) {
    if (err instanceof ProviderError) {
      const status =
        err.kind === 'TIMEOUT' ? 504 : err.kind === 'INVALID_OUTPUT' ? 502 : 502;
      sendError(res, status, err.kind, requestId, startedAt, log, err.upstreamStatus);
      return;
    }
    sendError(res, 502, 'PROVIDER_ERROR', requestId, startedAt, log);
    return;
  }

  try {
    const mergedProposal = mergeRulesChecksIntoProposal(
      proposal,
      sanitised.analysedText,
      bodyResult.data.project_type
    );
    const validated = validateAnalysisProposal(sanitised.analysedText, mergedProposal, {
      ...(sanitised.normalizedNotice ? { normalizedNotice: sanitised.normalizedNotice } : {})
    });
    writeJsonResponse(res, 200, validated);
    log({
      requestId,
      status: 200,
      durationMs: Math.max(0, Math.round(performance.now() - startedAt))
    });
  } catch (err) {
    if (err instanceof ValidatorRejectionError) {
      sendError(res, 422, 'INVALID_OUTPUT', requestId, startedAt, log);
      return;
    }
    sendError(res, 422, 'INVALID_OUTPUT', requestId, startedAt, log);
  }
}
