import { z } from 'zod';

export interface SaveEnvelope<TData = unknown> {
  readonly version: number;
  readonly data: TData;
}

/** Migrates a save payload from version `v` to version `v + 1`. */
export type SaveMigration = (data: unknown) => unknown;

/** Map of migration functions keyed by source version `v` (upgrading `v -> v + 1`). */
export type SaveMigrations = Readonly<Record<number, SaveMigration>>;

export type SaveErrorCode =
  | 'INVALID_BASE64'
  | 'INVALID_JSON'
  | 'INVALID_ENVELOPE'
  | 'UNSUPPORTED_VERSION'
  | 'MISSING_MIGRATION'
  | 'MIGRATION_FAILED'
  | 'SCHEMA_VALIDATION_FAILED';

export interface SaveError {
  readonly code: SaveErrorCode;
  readonly message: string;
  readonly issues?: readonly z.core.$ZodIssue[];
  readonly failedVersion?: number;
  readonly cause?: unknown;
}

export interface SaveImportSuccess<TData> {
  readonly ok: true;
  readonly data: TData;
  readonly sourceVersion: number;
  readonly targetVersion: number;
  readonly migrated: boolean;
  readonly migrationsApplied: number;
}

export interface SaveImportFailure {
  readonly ok: false;
  readonly error: SaveError;
}

export type SaveImportResult<TData> = SaveImportSuccess<TData> | SaveImportFailure;

export interface SaveSerializerConfig<TData> {
  readonly currentVersion: number;
  readonly schema: z.ZodType<TData>;
  readonly migrations?: SaveMigrations;
}

export interface SaveSerializer<TData> {
  readonly currentVersion: number;
  exportJson(data: TData): string;
  exportBase64(data: TData): string;
  importJson(rawJson: string): SaveImportResult<TData>;
  importBase64(rawBase64: string): SaveImportResult<TData>;
}

export const saveEnvelopeSchema: z.ZodType<SaveEnvelope<unknown>> = z
  .strictObject({
    version: z.int().min(1),
    data: z.unknown(),
  })
  .refine((value) => Object.hasOwn(value, 'data') && value.data !== undefined, {
    message: 'Save envelope must contain a defined "data" property.',
    path: ['data'],
  });

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_DECODE_TABLE = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
  BASE64_DECODE_TABLE[BASE64_ALPHABET.charCodeAt(i)] = i;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function decodeBase64Char(charCode: number): number {
  if (charCode < 0 || charCode >= BASE64_DECODE_TABLE.length) {
    return -1;
  }
  return BASE64_DECODE_TABLE[charCode];
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = utf8Encoder.encode(text);
  const chunks: string[] = [];
  const len = bytes.length;

  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < len;
    const hasB2 = i + 2 < len;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    chunks.push(
      BASE64_ALPHABET[(triplet >>> 18) & 0x3f] +
        BASE64_ALPHABET[(triplet >>> 12) & 0x3f] +
        (hasB1 ? BASE64_ALPHABET[(triplet >>> 6) & 0x3f] : '=') +
        (hasB2 ? BASE64_ALPHABET[triplet & 0x3f] : '='),
    );
  }

  return chunks.join('');
}

function decodeBase64ToUtf8(
  raw: string,
): { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, message: 'Base64 payload is empty.' };
  }
  if (trimmed.length % 4 !== 0) {
    return { ok: false, message: 'Base64 payload length must be a multiple of 4.' };
  }

  let padding = 0;
  if (trimmed.endsWith('==')) {
    padding = 2;
  } else if (trimmed.endsWith('=')) {
    padding = 1;
  }

  const outputLength = (trimmed.length / 4) * 3 - padding;
  const bytes = new Uint8Array(outputLength);
  let byteOffset = 0;

  for (let i = 0; i < trimmed.length; i += 4) {
    const isLastGroup = i + 4 === trimmed.length;
    const c0 = trimmed.charCodeAt(i);
    const c1 = trimmed.charCodeAt(i + 1);
    const c2 = trimmed.charCodeAt(i + 2);
    const c3 = trimmed.charCodeAt(i + 3);

    const v0 = decodeBase64Char(c0);
    const v1 = decodeBase64Char(c1);
    if (v0 < 0 || v1 < 0) {
      return { ok: false, message: 'Base64 payload contains invalid characters.' };
    }

    const isC2Pad = c2 === 61;
    const isC3Pad = c3 === 61;

    if (isC2Pad && (!isLastGroup || !isC3Pad)) {
      return { ok: false, message: 'Base64 payload contains invalid padding.' };
    }
    if (isC3Pad && !isLastGroup) {
      return { ok: false, message: 'Base64 payload contains invalid padding.' };
    }

    const v2 = isC2Pad ? 0 : decodeBase64Char(c2);
    const v3 = isC3Pad ? 0 : decodeBase64Char(c3);
    if (v2 < 0 || v3 < 0) {
      return { ok: false, message: 'Base64 payload contains invalid characters.' };
    }

    if (isC2Pad && (v1 & 0x0f) !== 0) {
      return { ok: false, message: 'Base64 payload has non-zero trailing padding bits.' };
    }
    if (!isC2Pad && isC3Pad && (v2 & 0x03) !== 0) {
      return { ok: false, message: 'Base64 payload has non-zero trailing padding bits.' };
    }

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    bytes[byteOffset] = (triplet >>> 16) & 0xff;
    byteOffset += 1;

    if (!isC2Pad) {
      bytes[byteOffset] = (triplet >>> 8) & 0xff;
      byteOffset += 1;
    }
    if (!isC3Pad) {
      bytes[byteOffset] = triplet & 0xff;
      byteOffset += 1;
    }
  }

  try {
    return { ok: true, value: utf8Decoder.decode(bytes) };
  } catch {
    return { ok: false, message: 'Decoded Base64 bytes are not valid UTF-8.' };
  }
}

function validateCurrentVersion(currentVersion: number): void {
  if (!Number.isSafeInteger(currentVersion) || currentVersion < 1) {
    throw new RangeError(
      `currentVersion must be a positive safe integer, received ${currentVersion}.`,
    );
  }
}

function buildMigrationMap(migrations?: SaveMigrations): ReadonlyMap<number, SaveMigration> {
  const map = new Map<number, SaveMigration>();
  if (!migrations) {
    return map;
  }

  for (const [key, fn] of Object.entries(migrations)) {
    const version = Number(key);
    if (!Number.isSafeInteger(version) || version < 1 || String(version) !== key) {
      throw new RangeError(
        `Migration keys must be positive safe integers, received "${key}".`,
      );
    }
    if (typeof fn !== 'function') {
      throw new TypeError(`Migration for version ${version} must be a function.`);
    }
    map.set(version, fn);
  }

  return map;
}

function fail(
  code: SaveErrorCode,
  message: string,
  extra?: {
    readonly issues?: readonly z.core.$ZodIssue[];
    readonly failedVersion?: number;
    readonly cause?: unknown;
  },
): SaveImportFailure {
  return {
    ok: false,
    error: {
      code,
      message,
      ...(extra?.issues !== undefined ? { issues: extra.issues } : {}),
      ...(extra?.failedVersion !== undefined ? { failedVersion: extra.failedVersion } : {}),
      ...(extra?.cause !== undefined ? { cause: extra.cause } : {}),
    },
  };
}

export function createSaveSerializer<TData>(
  config: SaveSerializerConfig<TData>,
): SaveSerializer<TData> {
  const { currentVersion, schema } = config;
  validateCurrentVersion(currentVersion);
  const migrationMap = buildMigrationMap(config.migrations);

  function exportJson(data: TData): string {
    const validated = schema.parse(data);
    const envelope: SaveEnvelope<TData> = {
      version: currentVersion,
      data: validated,
    };
    return JSON.stringify(envelope);
  }

  function exportBase64(data: TData): string {
    return encodeUtf8ToBase64(exportJson(data));
  }

  function importJson(rawJson: string): SaveImportResult<TData> {
    if (typeof rawJson !== 'string') {
      return fail('INVALID_JSON', 'Save payload must be a JSON string.');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawJson);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return fail('INVALID_JSON', `Failed to parse save JSON: ${detail}`, { cause: error });
    }

    const envelopeResult = saveEnvelopeSchema.safeParse(parsedJson);
    if (!envelopeResult.success) {
      return fail(
        'INVALID_ENVELOPE',
        'Save envelope is invalid. Expected { version: positive safe integer, data }.',
        { issues: envelopeResult.error.issues },
      );
    }

    const { version: sourceVersion, data: initialData } = envelopeResult.data;
    if (sourceVersion > currentVersion) {
      return fail(
        'UNSUPPORTED_VERSION',
        `Save version ${sourceVersion} is newer than supported version ${currentVersion}.`,
        { failedVersion: sourceVersion },
      );
    }

    let currentData: unknown = initialData;
    let migrationsApplied = 0;

    for (let version = sourceVersion; version < currentVersion; version += 1) {
      const migrate = migrationMap.get(version);
      if (!migrate) {
        return fail(
          'MISSING_MIGRATION',
          `Missing migration step from version ${version} to ${version + 1}.`,
          { failedVersion: version },
        );
      }

      try {
        currentData = migrate(currentData);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return fail(
          'MIGRATION_FAILED',
          `Migration from version ${version} to ${version + 1} failed: ${detail}`,
          { failedVersion: version, cause: error },
        );
      }

      migrationsApplied += 1;
    }

    const schemaResult = schema.safeParse(currentData);
    if (!schemaResult.success) {
      return fail(
        'SCHEMA_VALIDATION_FAILED',
        `Save payload failed schema validation for version ${currentVersion}.`,
        {
          issues: schemaResult.error.issues,
          failedVersion: currentVersion,
        },
      );
    }

    return {
      ok: true,
      data: schemaResult.data,
      sourceVersion,
      targetVersion: currentVersion,
      migrated: migrationsApplied > 0,
      migrationsApplied,
    };
  }

  function importBase64(rawBase64: string): SaveImportResult<TData> {
    if (typeof rawBase64 !== 'string') {
      return fail('INVALID_BASE64', 'Save payload must be a Base64 string.');
    }

    const decoded = decodeBase64ToUtf8(rawBase64);
    if (!decoded.ok) {
      return fail('INVALID_BASE64', decoded.message);
    }

    return importJson(decoded.value);
  }

  return {
    currentVersion,
    exportJson,
    exportBase64,
    importJson,
    importBase64,
  };
}
