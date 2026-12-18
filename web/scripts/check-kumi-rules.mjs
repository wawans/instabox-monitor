import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');

const FORBIDDEN_IMPORTS = [
  { pattern: /from\s+["']lucide-react["']/, label: 'lucide-react import (use @phosphor-icons/react)' },
  { pattern: /from\s+["']@radix-ui\//, label: '@radix-ui import (use @base-ui/react)' },
  { pattern: /\basChild\b/, label: 'Radix asChild prop (use Base UI render prop)' },
];

const RAW_PALETTE_REGEX =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?\b/g;

const RAW_BW_REGEX = /\b(?:bg|text)-(?:white|black)(?:\/\d+)?\b/g;
const DARK_VARIANT_REGEX = /\bdark:[^\s"'`]+/g;

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

const files = walk(srcDir);
const violations = [];

for (const file of files) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    for (const rule of FORBIDDEN_IMPORTS) {
      if (rule.pattern.test(line)) {
        violations.push(`${rel}:${lineNo}: ${rule.label}`);
      }
    }

    // Check semantic token rules across components & features
    if (rel.startsWith('src/components/') || rel.startsWith('src/features/')) {
      const darkMatches = line.match(DARK_VARIANT_REGEX);
      if (darkMatches) {
        violations.push(`${rel}:${lineNo}: forbidden dark: variant (${darkMatches.join(', ')})`);
      }

      const paletteMatches = line.match(RAW_PALETTE_REGEX);
      if (paletteMatches) {
        violations.push(`${rel}:${lineNo}: raw Tailwind palette class (${paletteMatches.join(', ')})`);
      }

      // Skip comments and Base UI / Recharts SVG stroke='#fff' overrides inside Kumi's own chart.tsx
      if (!rel.endsWith('components/ui/chart.tsx')) {
        const bwMatches = line.match(RAW_BW_REGEX);
        if (bwMatches) {
          violations.push(`${rel}:${lineNo}: raw white/black class (${bwMatches.join(', ')})`);
        }
      }
    }
  });
}

if (violations.length > 0) {
  console.error(`Kumi governance check failed with ${violations.length} violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`Kumi governance check passed (${files.length} source files verified).`);
