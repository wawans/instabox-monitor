import type { PublicPort } from '@/types/instabox';

export const RESERVED_PORTS: Record<number, string> = {
  5901: 'InstaBox Desktop (VNC)',
  6768: 'Orca agent daemon',
};

export function validatePortInput(raw: string): { port?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Enter a port number between 1024 and 65535.' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { error: 'Port must be a whole number.' };
  }
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) {
    return { error: 'Port must be between 1024 and 65535.' };
  }
  if (RESERVED_PORTS[n]) {
    return { error: `Port ${n} is reserved for ${RESERVED_PORTS[n]}.` };
  }
  return { port: n };
}

export function parseTcpAddress(port: Pick<PublicPort, 'address' | 'url'>): {
  address: string;
  host: string;
  tcpPort: string;
} {
  const raw = (port.address || port.url.replace(/^tls:\/\//i, '')).trim();
  const lastColon = raw.lastIndexOf(':');
  if (lastColon > 0 && lastColon < raw.length - 1) {
    return {
      address: raw,
      host: raw.slice(0, lastColon),
      tcpPort: raw.slice(lastColon + 1),
    };
  }
  return {
    address: raw,
    host: raw,
    tcpPort: '443',
  };
}

export function buildTcpOpenSSLCommand(port: Pick<PublicPort, 'address' | 'url'>): string {
  const { address, host } = parseTcpAddress(port);
  return `openssl s_client -connect ${address} -servername ${host}`;
}

export function buildTcpPsqlCommand(port: Pick<PublicPort, 'address' | 'url'>): string {
  const { host, tcpPort } = parseTcpAddress(port);
  return `psql "host=${host} port=${tcpPort} sslmode=require"`;
}

export function parseEnvsText(raw: string): { envs: Record<string, string>; error?: string } {
  const envs: Record<string, string> = {};
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      return { envs, error: `Invalid env line "${trimmed}" (expected KEY=VALUE)` };
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      return { envs, error: `Invalid environment variable name "${key}"` };
    }
    envs[key] = val;
  }
  return { envs };
}

export interface BulkAccountPreviewRow {
  name: string;
  keyMask: string;
  readOnly: boolean;
  duplicateInBatch: boolean;
}

export function maskPreview(key: string): string {
  const s = key.trim();
  if (s.length <= 8) return '••••';
  const idx = s.indexOf('_');
  const prefix = idx > 0 && idx <= 5 ? s.slice(0, idx + 1) : s.slice(0, 4);
  return `${prefix}••••${s.slice(-4)}`;
}

export function parseClientPreview(raw: string): BulkAccountPreviewRow[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const extracted: Array<{ name: string; apiKey: string; readOnly: boolean }> = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as
        | Array<{ name?: string; apiKey?: string; readOnly?: boolean }>
        | { accounts?: Array<{ name?: string; apiKey?: string; readOnly?: boolean }> };
      const arr = Array.isArray(parsed) ? parsed : (parsed.accounts ?? []);
      for (const item of arr) {
        if (item?.apiKey) {
          extracted.push({
            name: item.name ?? '',
            apiKey: String(item.apiKey).trim(),
            readOnly: Boolean(item.readOnly),
          });
        }
      }
    } catch {
      // fall through to line parser
    }
  }

  if (extracted.length === 0) {
    const lines = trimmed.split('\n');
    if (trimmed.includes('apiKey:')) {
      let curName = '';
      let curKey = '';
      let curRO = false;
      const flushYaml = () => {
        if (curKey) {
          extracted.push({ name: curName, apiKey: curKey, readOnly: curRO });
        }
        curName = '';
        curKey = '';
        curRO = false;
      };
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith('- ')) {
          flushYaml();
        }
        const mName = line.match(/^(?:-\s+)?name:\s*["']?(.+?)["']?$/);
        if (mName) curName = mName[1].trim();
        const mRO = line.match(/^(?:-\s+)?readOnly:\s*(true|false)/i);
        if (mRO) curRO = mRO[1].toLowerCase() === 'true';
        const mKey = line.match(/^(?:-\s+)?apiKey:\s*["']?(.+?)["']?$/);
        if (mKey) curKey = mKey[1].trim();
      }
      flushYaml();
    } else {
      lines.forEach((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) return;
        const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
        if (idx === 0 && cols.length >= 2 && cols[0].toLowerCase() === 'name' && cols[1].toLowerCase().includes('key')) {
          return;
        }
        if (cols.length === 1) {
          extracted.push({ name: '', apiKey: cols[0], readOnly: false });
        } else {
          const roFlag = (cols[2] ?? '').toLowerCase();
          extracted.push({
            name: cols[0],
            apiKey: cols[1],
            readOnly: ['readonly', 'read-only', 'ro', 'true', '1'].includes(roFlag),
          });
        }
      });
    }
  }

  const seen = new Set<string>();
  return extracted.map((item) => {
    const dup = seen.has(item.apiKey);
    seen.add(item.apiKey);
    return {
      name: item.name || '(auto from /v1/me)',
      keyMask: maskPreview(item.apiKey),
      readOnly: item.readOnly,
      duplicateInBatch: dup,
    };
  });
}

export function vmKey(accountId: string, machineId: string): string {
  return `${accountId}:${machineId}`;
}
