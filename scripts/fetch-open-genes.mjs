import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://open-genes.com/api/gene?lang=ru';
const CITATION = 'Rafikova et al., Nucleic Acids Research, 2024; doi:10.1093/nar/gkad712';

const CRITERIA_META = {
  '6': {
    shortLabel: 'Продлевает жизнь млекопитающих',
    tier: 'causation',
  },
  '5': {
    shortLabel: 'Продлевает жизнь не млекопитающих',
    tier: 'causation',
  },
  '13': {
    shortLabel: 'Защищает от возрастного ухудшения',
    tier: 'causation',
  },
  '2': {
    shortLabel: 'Ассоциация с долголетием у человека',
    tier: 'association',
  },
  '10': {
    shortLabel: 'Регулирует гены старения',
    tier: 'association',
  },
  '4': {
    shortLabel: 'Ассоциация с ускоренным старением',
    tier: 'association',
  },
  '9': {
    shortLabel: 'Возрастные изменения у человека',
    tier: 'observation',
  },
  '8': {
    shortLabel: 'Возрастные изменения у млекопитающих',
    tier: 'observation',
  },
  '17': {
    shortLabel: 'Усиливает возрастное ухудшение',
    tier: 'observation',
  },
  '15': {
    shortLabel: 'Уменьшает жизнь млекопитающих',
    tier: 'observation',
  },
  '16': {
    shortLabel: 'Уменьшает жизнь не млекопитающих',
    tier: 'observation',
  },
  '11': {
    shortLabel: 'Возрастные изменения у не млекопитающих',
    tier: 'observation',
  },
};

function roundPct(count, total) {
  if (!total) return 0;
  return Math.round((count / total) * 1000) / 10;
}

function topMechanisms(genesList, limit = 12) {
  const total = genesList.length;
  const counts = new Map();
  for (const gene of genesList) {
    const seenForGene = new Set();
    for (const m of gene.agingMechanisms || []) {
      const name = typeof m === 'string' ? m.trim() : (m?.name || '').trim();
      if (!name || seenForGene.has(name)) continue;
      seenForGene.add(name);
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'))
    .slice(0, limit)
    .map(([name, count]) => ({
      name,
      count,
      pct: roundPct(count, total),
    }));
}

function assertValidNumber(val, label) {
  if (typeof val !== 'number' || Number.isNaN(val) || !Number.isFinite(val)) {
    throw new Error(`Invalid numeric value for ${label}: ${val}`);
  }
}

async function main() {
  console.log(`Fetching Open Genes API: ${SOURCE_URL}`);
  const response = await fetch(SOURCE_URL, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const raw = await response.json();
  const genes = Array.isArray(raw) ? raw : raw?.items;
  if (!Array.isArray(genes)) {
    throw new Error('Unexpected API payload shape: expected array');
  }

  const totalGenes = genes.length;
  if (totalGenes <= 2000) {
    throw new Error(`Expected > 2000 genes, got ${totalGenes}`);
  }

  let onlyHumanAgeChangeCount = 0;
  let humanAgeChangeTotalCount = 0;
  let multiCriteriaCount = 0;
  let withMechanismsCount = 0;

  const criteriaCounts = new Map();
  const criteriaApiLabels = new Map();
  const mammalianExtendRaw = [];
  const nonMammalianExtendIds = new Set();

  for (const g of genes) {
    const cc = g.commentCause && typeof g.commentCause === 'object' && !Array.isArray(g.commentCause)
      ? g.commentCause
      : {};
    const keys = Object.keys(cc);

    if (keys.length === 1 && keys[0] === '9') {
      onlyHumanAgeChangeCount += 1;
    }
    if (Object.prototype.hasOwnProperty.call(cc, '9')) {
      humanAgeChangeTotalCount += 1;
    }
    if (keys.length >= 2) {
      multiCriteriaCount += 1;
    }
    if (Array.isArray(g.agingMechanisms) && g.agingMechanisms.length > 0) {
      withMechanismsCount += 1;
    }

    for (const [id, label] of Object.entries(cc)) {
      criteriaCounts.set(id, (criteriaCounts.get(id) || 0) + 1);
      if (!criteriaApiLabels.has(id) && typeof label === 'string' && label.trim()) {
        criteriaApiLabels.set(id, label.trim());
      }
    }

    if (Object.prototype.hasOwnProperty.call(cc, '6')) {
      mammalianExtendRaw.push(g);
    }
    if (Object.prototype.hasOwnProperty.call(cc, '5')) {
      nonMammalianExtendIds.add(g.id);
    }
  }

  const expectedCriteriaIds = Object.keys(CRITERIA_META);
  for (const id of expectedCriteriaIds) {
    if (!criteriaCounts.has(id)) {
      throw new Error(`Missing expected criterion id "${id}" in API response`);
    }
  }

  const criteria = [...criteriaCounts.entries()]
    .map(([id, count]) => {
      const meta = CRITERIA_META[id];
      if (!meta) {
        throw new Error(`Unexpected criterion id "${id}" in API response`);
      }
      return {
        id,
        label: criteriaApiLabels.get(id) || meta.shortLabel,
        shortLabel: meta.shortLabel,
        count,
        pct: roundPct(count, totalGenes),
        tier: meta.tier,
      };
    })
    .sort((a, b) => b.count - a.count || Number(a.id) - Number(b.id));

  const mammalianExtendGenes = mammalianExtendRaw
    .map((g) => {
      const cc = g.commentCause || {};
      const criteriaIds = Object.keys(cc).sort((a, b) => Number(a) - Number(b));
      const criteriaLabels = criteriaIds.map((id) => cc[id]);
      const mechanisms = (g.agingMechanisms || [])
        .map((m) => (typeof m === 'string' ? m.trim() : (m?.name || '').trim()))
        .filter(Boolean);

      return {
        id: g.id,
        symbol: String(g.symbol || '').trim(),
        name: String(g.name || '').trim(),
        criteriaIds,
        criteriaLabels,
        criteriaCount: criteriaIds.length,
        mechanisms,
        diseasesCount: Array.isArray(g.diseases) ? g.diseases.length : 0,
        sources: Array.isArray(g.source) ? g.source : [],
        openGenesUrl: `https://open-genes.com/gene/${encodeURIComponent(String(g.symbol || '').trim())}`,
      };
    })
    .sort(
      (a, b) =>
        b.criteriaCount - a.criteriaCount ||
        b.mechanisms.length - a.mechanisms.length ||
        a.symbol.localeCompare(b.symbol, 'en')
    );

  const mammalianLifespanExtendCount = mammalianExtendGenes.length;
  const nonMammalianLifespanExtendCount = nonMammalianExtendIds.size;

  if (mammalianLifespanExtendCount <= 50) {
    throw new Error(`Expected > 50 mammalian lifespan extending genes, got ${mammalianLifespanExtendCount}`);
  }

  const sampleTarget =
    genes.find((g) => g.symbol === 'SIRT6') ||
    genes.find((g) => g.symbol === 'IGF1R') ||
    mammalianExtendRaw[0];

  const rawSampleGene = {
    id: sampleTarget.id,
    symbol: sampleTarget.symbol,
    name: sampleTarget.name,
    ncbiId: sampleTarget.ncbiId,
    uniprot: sampleTarget.uniprot,
    expressionChange: sampleTarget.expressionChange,
    commentCause: sampleTarget.commentCause,
    agingMechanisms: (sampleTarget.agingMechanisms || []).slice(0, 4),
    functionalClusters: (sampleTarget.functionalClusters || []).slice(0, 3),
    diseases: (sampleTarget.diseases || []).slice(0, 2).map((d) => ({
      icdCode: d.icdCode,
      name: d.name,
    })),
    source: sampleTarget.source || [],
  };

  const summary = {
    totalGenes,
    onlyHumanAgeChangeCount,
    onlyHumanAgeChangePct: roundPct(onlyHumanAgeChangeCount, totalGenes),
    humanAgeChangeTotalCount,
    humanAgeChangeTotalPct: roundPct(humanAgeChangeTotalCount, totalGenes),
    multiCriteriaCount,
    multiCriteriaPct: roundPct(multiCriteriaCount, totalGenes),
    withMechanismsCount,
    withMechanismsPct: roundPct(withMechanismsCount, totalGenes),
    mammalianLifespanExtendCount,
    mammalianLifespanExtendPct: roundPct(mammalianLifespanExtendCount, totalGenes),
    nonMammalianLifespanExtendCount,
    nonMammalianLifespanExtendPct: roundPct(nonMammalianLifespanExtendCount, totalGenes),
  };

  for (const [k, v] of Object.entries(summary)) {
    assertValidNumber(v, `summary.${k}`);
  }

  const payload = {
    meta: {
      fetchedAt: new Date().toISOString(),
      sourceUrl: SOURCE_URL,
      citation: CITATION,
      totalGenes,
    },
    summary,
    criteria,
    mechanismsAll: topMechanisms(genes, 12),
    mechanismsMammalianExtend: topMechanisms(mammalianExtendRaw, 12),
    mammalianExtendGenes,
    rawSampleGene,
  };

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.resolve(__dirname, '..', 'data');
  await fs.mkdir(dataDir, { recursive: true });

  const jsonPath = path.join(dataDir, 'open-genes-summary.json');
  const jsPath = path.join(dataDir, 'open-genes-summary.js');

  const jsonFormatted = JSON.stringify(payload, null, 2);
  await fs.writeFile(jsonPath, `${jsonFormatted}\n`, 'utf8');
  await fs.writeFile(
    jsPath,
    `// Auto-generated by scripts/fetch-open-genes.mjs\nwindow.OPEN_GENES_DATA = ${jsonFormatted};\n`,
    'utf8'
  );

  console.log('--- Open Genes Verified Summary ---');
  console.log(`Total genes: ${summary.totalGenes}`);
  console.log(`Only human age-change (key 9 only): ${summary.onlyHumanAgeChangeCount} (${summary.onlyHumanAgeChangePct}%)`);
  console.log(`Multi-criteria (>=2): ${summary.multiCriteriaCount} (${summary.multiCriteriaPct}%)`);
  console.log(`Mammalian lifespan extension (key 6): ${summary.mammalianLifespanExtendCount} (${summary.mammalianLifespanExtendPct}%)`);
  console.log(`Non-mammalian lifespan extension (key 5): ${summary.nonMammalianLifespanExtendCount} (${summary.nonMammalianLifespanExtendPct}%)`);
  console.log(`Criteria count: ${criteria.length}`);
  console.log(`Top mechanism (all): ${payload.mechanismsAll[0].name} (${payload.mechanismsAll[0].count})`);
  console.log(`Top mechanism (mammalian extend): ${payload.mechanismsMammalianExtend[0].name} (${payload.mechanismsMammalianExtend[0].count})`);
  console.log(`Saved:\n  - ${jsonPath}\n  - ${jsPath}`);
}

main().catch((err) => {
  console.error('Failed to extract Open Genes data:', err);
  process.exit(1);
});
