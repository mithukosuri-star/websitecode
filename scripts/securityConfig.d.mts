import type { Plugin } from 'vite';

export const ALLOWED_PUBLIC_ENV_KEYS: Set<string>;
export function decodeJwtPayload(token: string): Record<string, unknown> | null;
export function findUnsafePublicKeyReason(key: string): string | null;
export function assertPublicEnvIsSafe(
  env: Record<string, unknown>,
  sourceLabel?: string
): void;
export function stripPlatformPublicEnv(env: Record<string, string | undefined>): string[];
export function buildCsp(options?: { dev?: boolean }): string;
export function securityHeaders(options?: { dev?: boolean }): Record<string, string>;
export function stripPreviewTelemetryPlugin(options: { strip: boolean }): Plugin;
