import { describe, expect, it } from 'vitest';
import { stripAnsi } from '@/lib/ansi';
import { formatBytes, formatBytesPerSec, formatDurationSeconds, formatMemMiB } from '@/lib/format';
import {
  buildTcpOpenSSLCommand,
  buildTcpPsqlCommand,
  maskPreview,
  parseClientPreview,
  parseEnvsText,
  parseTcpAddress,
  validatePortInput,
} from '@/lib/validators';

describe('validators and formatters', () => {
  it('validates port boundaries and reserved ports', () => {
    expect(validatePortInput('')).toEqual({ error: 'Enter a port number between 1024 and 65535.' });
    expect(validatePortInput('abc')).toEqual({ error: 'Port must be a whole number.' });
    expect(validatePortInput('80')).toEqual({ error: 'Port must be between 1024 and 65535.' });
    expect(validatePortInput('70000')).toEqual({ error: 'Port must be between 1024 and 65535.' });
    expect(validatePortInput('5901').error).toContain('reserved');
    expect(validatePortInput('6768').error).toContain('reserved');
    expect(validatePortInput('3000')).toEqual({ port: 3000 });
  });

  it('parses TCP SNI addresses and builds openssl/psql snippets', () => {
    const parsed = parseTcpAddress({ url: 'tls://db.example.sh:5432', address: '' });
    expect(parsed).toEqual({ address: 'db.example.sh:5432', host: 'db.example.sh', tcpPort: '5432' });
    expect(buildTcpOpenSSLCommand({ url: 'tls://db.example.sh:5432' })).toBe(
      'openssl s_client -connect db.example.sh:5432 -servername db.example.sh',
    );
    expect(buildTcpPsqlCommand({ url: 'tls://db.example.sh:5432' })).toBe(
      'psql "host=db.example.sh port=5432 sslmode=require"',
    );
  });

  it('parses KEY=VALUE environment text and rejects invalid lines', () => {
    expect(parseEnvsText('# comment\nDEBIAN_FRONTEND=noninteractive\nFOO=bar=baz')).toEqual({
      envs: { DEBIAN_FRONTEND: 'noninteractive', FOO: 'bar=baz' },
    });
    expect(parseEnvsText('BADLINE').error).toContain('Invalid env line');
    expect(parseEnvsText('1INVALID=val').error).toContain('Invalid environment variable name');
  });

  it('parses CSV, JSON, and YAML bulk account previews with duplicate detection', () => {
    const csv = `name,apiKey,mode\nProd,ibk_1234567890abcd\nDev,ibk_9999999999wxyz,readonly\nDup,ibk_1234567890abcd`;
    const rows = parseClientPreview(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ name: 'Prod', readOnly: false, duplicateInBatch: false });
    expect(rows[1]).toMatchObject({ name: 'Dev', readOnly: true, duplicateInBatch: false });
    expect(rows[2]).toMatchObject({ name: 'Dup', duplicateInBatch: true });

    const jsonRows = parseClientPreview(JSON.stringify([{ name: 'JSON Acc', apiKey: 'ibk_abcdef123456', readOnly: true }]));
    expect(jsonRows).toHaveLength(1);
    expect(jsonRows[0].keyMask).toBe(maskPreview('ibk_abcdef123456'));

    const yamlRows = parseClientPreview('- name: YAML Acc\n  apiKey: ibk_yaml12345678\n  readOnly: true');
    expect(yamlRows).toHaveLength(1);
    expect(yamlRows[0]).toMatchObject({ name: 'YAML Acc', readOnly: true });
  });

  it('strips ANSI sequences and formats byte/duration metrics', () => {
    expect(stripAnsi('\u001B[32mOK\u001B[0m\r\nline2')).toBe('OK\nline2');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MiB');
    expect(formatBytesPerSec(2048)).toBe('2.0 KiB/s');
    expect(formatMemMiB(2048)).toBe('2 GiB');
    expect(formatMemMiB(512)).toBe('512 MiB');
    expect(formatDurationSeconds(3661)).toBe('1h 1m');
  });
});
