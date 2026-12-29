import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  createSaveSerializer,
  saveEnvelopeSchema,
  type SaveMigrations,
} from '@core/save';

const sampleStateSchema = z.strictObject({
  profileName: z.string().min(1),
  level: z.int().min(1),
  currency: z.number().finite().min(0),
  tags: z.array(z.string()),
});

type SampleState = z.infer<typeof sampleStateSchema>;

describe('createSaveSerializer', () => {
  describe('configuration validation', () => {
    it('rejects non-positive, non-integer, or unsafe currentVersion values', () => {
      const invalidVersions = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1];

      for (const version of invalidVersions) {
        expect(() =>
          createSaveSerializer({
            currentVersion: version,
            schema: sampleStateSchema,
          }),
        ).toThrow(RangeError);
      }
    });

    it('rejects invalid migration keys', () => {
      expect(() =>
        createSaveSerializer({
          currentVersion: 2,
          schema: sampleStateSchema,
          migrations: { 0: (data) => data },
        }),
      ).toThrow(RangeError);

      expect(() =>
        createSaveSerializer({
          currentVersion: 2,
          schema: sampleStateSchema,
          migrations: { [-1]: (data) => data },
        }),
      ).toThrow(RangeError);
    });
  });

  describe('JSON and Base64 round-trips', () => {
    const serializer = createSaveSerializer({
      currentVersion: 1,
      schema: sampleStateSchema,
    });

    const sampleState: SampleState = {
      profileName: 'Explorer-01',
      level: 12,
      currency: 450.5,
      tags: ['alpha', 'beta'],
    };

    it('round-trips valid state through JSON with version envelope and metadata', () => {
      const json = serializer.exportJson(sampleState);
      expect(JSON.parse(json)).toEqual({
        version: 1,
        data: sampleState,
      });

      const result = serializer.importJson(json);
      expect(result).toEqual({
        ok: true,
        data: sampleState,
        sourceVersion: 1,
        targetVersion: 1,
        migrated: false,
        migrationsApplied: 0,
      });
    });

    it('round-trips UTF-8 text (accented Latin, CJK, Cyrillic, emoji) through JSON and Base64', () => {
      const utf8State: SampleState = {
        profileName: 'München 東京 Привет 🚀✨',
        level: 7,
        currency: 99,
        tags: ['café', '日本語', '🌟🔥'],
      };

      const json = serializer.exportJson(utf8State);
      const jsonResult = serializer.importJson(json);
      expect(jsonResult).toEqual({
        ok: true,
        data: utf8State,
        sourceVersion: 1,
        targetVersion: 1,
        migrated: false,
        migrationsApplied: 0,
      });

      const base64 = serializer.exportBase64(utf8State);
      expect(base64).toMatch(/^[A-Za-z0-9+/]+=*$/);
      expect(base64.length % 4).toBe(0);

      const base64Result = serializer.importBase64(base64);
      expect(base64Result).toEqual({
        ok: true,
        data: utf8State,
        sourceVersion: 1,
        targetVersion: 1,
        migrated: false,
        migrationsApplied: 0,
      });
    });

    it('accepts Base64 payloads with leading or trailing whitespace', () => {
      const base64 = serializer.exportBase64(sampleState);
      const result = serializer.importBase64(`  \n\t${base64}\r\n  `);
      expect(result).toEqual({
        ok: true,
        data: sampleState,
        sourceVersion: 1,
        targetVersion: 1,
        migrated: false,
        migrationsApplied: 0,
      });
    });

    it('validates data against the schema on export', () => {
      const invalidState = {
        profileName: '',
        level: 0,
        currency: -5,
        tags: [],
      };

      expect(() => serializer.exportJson(invalidState)).toThrow();
      expect(() => serializer.exportBase64(invalidState)).toThrow();
    });
  });

  describe('corrupted and invalid payload rejection', () => {
    const serializer = createSaveSerializer({
      currentVersion: 2,
      schema: sampleStateSchema,
      migrations: {
        1: (data) => data,
      },
    });

    it('rejects malformed Base64 strings', () => {
      const malformedPayloads = [
        '',
        '   ',
        'abc', // length not multiple of 4
        'Zm9v!bar', // invalid character
        'Zg=A', // invalid padding placement
        'Zg==Zm9v', // padding in non-final quantum
        '====', // all padding
        'Zh==', // non-zero trailing pad bits (2-pad)
        'Zm9=', // non-zero trailing pad bits (1-pad)
        '/+8=', // valid Base64 bytes [0xff, 0xef] that are invalid UTF-8
      ];

      for (const payload of malformedPayloads) {
        const result = serializer.importBase64(payload);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe('INVALID_BASE64');
          expect(result.error.message.length).toBeGreaterThan(0);
        }
      }
    });

    it('rejects non-string inputs safely without throwing', () => {
      const jsonResult = serializer.importJson(null as unknown as string);
      expect(jsonResult.ok).toBe(false);
      if (!jsonResult.ok) {
        expect(jsonResult.error.code).toBe('INVALID_JSON');
      }

      const b64Result = serializer.importBase64(123 as unknown as string);
      expect(b64Result.ok).toBe(false);
      if (!b64Result.ok) {
        expect(b64Result.error.code).toBe('INVALID_BASE64');
      }
    });

    it('rejects invalid JSON syntax (directly and inside Base64)', () => {
      const badJsonResult = serializer.importJson('{not valid json');
      expect(badJsonResult.ok).toBe(false);
      if (!badJsonResult.ok) {
        expect(badJsonResult.error.code).toBe('INVALID_JSON');
      }

      // Base64 of "{not valid json" -> "e25vdCB2YWxpZCBqc29u"
      const badB64JsonResult = serializer.importBase64('e25vdCB2YWxpZCBqc29u');
      expect(badB64JsonResult.ok).toBe(false);
      if (!badB64JsonResult.ok) {
        expect(badB64JsonResult.error.code).toBe('INVALID_JSON');
      }
    });

    it('rejects invalid envelopes including missing fields, extra fields, and bad versions', () => {
      const badEnvelopes: unknown[] = [
        null,
        [],
        'hello',
        42,
        {},
        { version: 1 }, // missing data
        { data: {} }, // missing version
        { version: 1, data: {}, extra: true }, // unexpected envelope key
        { version: 0, data: {} }, // non-positive
        { version: -2, data: {} }, // negative
        { version: 1.5, data: {} }, // float
        { version: '1', data: {} }, // string version
        { version: Number.MAX_SAFE_INTEGER + 1, data: {} }, // unsafe integer
      ];

      for (const envelope of badEnvelopes) {
        const result = serializer.importJson(JSON.stringify(envelope));
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error.code).toBe('INVALID_ENVELOPE');
          expect(result.error.issues?.length).toBeGreaterThan(0);
        }
      }

      expect(saveEnvelopeSchema.safeParse({ version: 1, data: undefined }).success).toBe(false);
    });

    it('rejects unsupported future versions (version > currentVersion)', () => {
      const futurePayload = JSON.stringify({
        version: 3,
        data: {
          profileName: 'Future',
          level: 1,
          currency: 0,
          tags: [],
        },
      });

      const result = serializer.importJson(futurePayload);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('UNSUPPORTED_VERSION');
        expect(result.error.failedVersion).toBe(3);
      }
    });

    it('rejects valid envelopes whose data fails Zod schema validation', () => {
      const mismatchPayload = JSON.stringify({
        version: 2,
        data: {
          profileName: 'ValidName',
          level: 0, // min is 1
          currency: 'not-a-number',
          tags: [],
        },
      });

      const result = serializer.importJson(mismatchPayload);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('SCHEMA_VALIDATION_FAILED');
        expect(result.error.failedVersion).toBe(2);
        expect(result.error.issues?.length).toBeGreaterThan(0);
      }
    });
  });

  describe('sequential migrations', () => {
    const v3Schema = z.strictObject({
      displayName: z.string().min(1),
      rank: z.int().min(1),
      points: z.int().min(0),
      inventory: z.array(z.string()),
    });

    type V3State = z.infer<typeof v3Schema>;

    const migrations: SaveMigrations = {
      1: (raw) => {
        const v1 = raw as { name: string; score: number };
        return {
          displayName: v1.name,
          points: v1.score * 10,
          rank: 1,
        };
      },
      2: (raw) => {
        const v2 = raw as { displayName: string; points: number; rank: number };
        return {
          ...v2,
          inventory: ['starter-pack'],
        };
      },
    };

    it('runs multi-step migrations sequentially (v1 -> v2 -> v3) and validates the result', () => {
      const serializer = createSaveSerializer<V3State>({
        currentVersion: 3,
        schema: v3Schema,
        migrations,
      });

      const v1Json = JSON.stringify({
        version: 1,
        data: { name: 'Ayla', score: 25 },
      });

      const result = serializer.importJson(v1Json);
      expect(result).toEqual({
        ok: true,
        data: {
          displayName: 'Ayla',
          rank: 1,
          points: 250,
          inventory: ['starter-pack'],
        },
        sourceVersion: 1,
        targetVersion: 3,
        migrated: true,
        migrationsApplied: 2,
      });

      // Also verify v2 -> v3 applies only 1 migration
      const v2Json = JSON.stringify({
        version: 2,
        data: { displayName: 'Bram', rank: 4, points: 500 },
      });

      const v2Result = serializer.importJson(v2Json);
      expect(v2Result).toEqual({
        ok: true,
        data: {
          displayName: 'Bram',
          rank: 4,
          points: 500,
          inventory: ['starter-pack'],
        },
        sourceVersion: 2,
        targetVersion: 3,
        migrated: true,
        migrationsApplied: 1,
      });
    });

    it('rejects when a required migration step is missing', () => {
      const serializerWithGap = createSaveSerializer<V3State>({
        currentVersion: 3,
        schema: v3Schema,
        migrations: {
          1: migrations[1],
          // Missing migration 2 -> 3
        },
      });

      const v1Json = JSON.stringify({
        version: 1,
        data: { name: 'Ayla', score: 5 },
      });

      const result = serializerWithGap.importJson(v1Json);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('MISSING_MIGRATION');
        expect(result.error.failedVersion).toBe(2);
      }
    });

    it('catches errors thrown inside migration functions and returns MIGRATION_FAILED', () => {
      const boom = new Error('unexpected legacy structure');
      const serializer = createSaveSerializer<V3State>({
        currentVersion: 3,
        schema: v3Schema,
        migrations: {
          1: migrations[1],
          2: () => {
            throw boom;
          },
        },
      });

      const v1Json = JSON.stringify({
        version: 1,
        data: { name: 'Ayla', score: 5 },
      });

      const result = serializer.importJson(v1Json);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('MIGRATION_FAILED');
        expect(result.error.failedVersion).toBe(2);
        expect(result.error.cause).toBe(boom);
        expect(result.error.message).toContain('unexpected legacy structure');
      }
    });

    it('catches buggy migrations via post-migration Zod validation', () => {
      const serializerWithBuggyMigration = createSaveSerializer<V3State>({
        currentVersion: 3,
        schema: v3Schema,
        migrations: {
          1: migrations[1],
          2: (raw) => {
            const v2 = raw as { displayName: string; points: number; rank: number };
            return {
              ...v2,
              rank: -5, // violates z.int().min(1)
              inventory: 'should-be-an-array',
            };
          },
        },
      });

      const v1Json = JSON.stringify({
        version: 1,
        data: { name: 'Ayla', score: 5 },
      });

      const result = serializerWithBuggyMigration.importJson(v1Json);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('SCHEMA_VALIDATION_FAILED');
        expect(result.error.failedVersion).toBe(3);
        expect(result.error.issues?.length).toBeGreaterThan(0);
      }
    });
  });
});
