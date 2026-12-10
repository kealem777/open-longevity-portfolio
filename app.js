(function () {
  'use strict';

  const TIER_COLORS = {
    causation: '#10B981',
    association: '#22D3EE',
    observation: '#64748B',
  };

  const TIER_LABELS = {
    causation: 'Прямое вмешательство / защита',
    association: 'Генетическая ассоциация / регуляция',
    observation: 'Наблюдательная корреляция / ухудшение',
  };

  const state = {
    data: null,
    criteriaTier: 'all',
    mechanismScope: 'all',
    searchQuery: '',
    selectedMechanism: 'all',
    sortBy: 'criteria',
    showAllGenes: false,
  };

  function formatInt(num) {
    return Number(num).toLocaleString('ru-RU');
  }

  function formatPct(num) {
    return `${Number(num).toFixed(1).replace('.', ',')}%`;
  }

  function formatDateRu(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ru-RU', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function loadData() {
    if (window.OPEN_GENES_DATA) {
      return window.OPEN_GENES_DATA;
    }
    const res = await fetch('./data/open-genes-summary.json');
    if (!res.ok) {
      throw new Error(`Не удалось загрузить данные: HTTP ${res.status}`);
    }
    return res.json();
  }

  function renderMetaAndKpis(data) {
    const { meta, summary, rawSampleGene } = data;

    document.getElementById('meta-citation').textContent = meta.citation;
    document.getElementById('meta-fetched-at').textContent = formatDateRu(meta.fetchedAt);
    document.getElementById('meta-total-genes').textContent = `${formatInt(summary.totalGenes)} генов`;

    document.getElementById('kpi-total').textContent = formatInt(summary.totalGenes);
    document.getElementById('kpi-only9').textContent = formatInt(summary.onlyHumanAgeChangeCount);
    document.getElementById('kpi-only9-pct').textContent = `${formatPct(summary.onlyHumanAgeChangePct)} — только критерий #9 (человек)`;
    document.getElementById('kpi-multi').textContent = formatInt(summary.multiCriteriaCount);
    document.getElementById('kpi-multi-pct').textContent = `${formatPct(summary.multiCriteriaPct)} — ≥ 2 критериев`;
    document.getElementById('kpi-mammal').textContent = formatInt(summary.mammalianLifespanExtendCount);
    document.getElementById('kpi-mammal-pct').textContent = `${formatPct(summary.mammalianLifespanExtendPct)} — строго критерий #6`;

    if (rawSampleGene) {
      document.getElementById('raw-gene-label').textContent = `${rawSampleGene.symbol} (ID ${rawSampleGene.id})`;
      document.getElementById('raw-json-preview').textContent = JSON.stringify(rawSampleGene, null, 2);
    }
  }

  function positionTooltip(tooltipEl, containerEl, event) {
    const rect = containerEl.getBoundingClientRect();
    const x = event.clientX - rect.left + 14;
    const y = event.clientY - rect.top - 12;
    tooltipEl.style.left = `${Math.min(Math.max(x, 8), Math.max(containerEl.clientWidth - 290, 8))}px`;
    tooltipEl.style.top = `${Math.max(y, 8)}px`;
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function renderCriteriaChart() {
    const wrap = document.getElementById('chart-criteria-wrap');
    const tooltip = document.getElementById('chart-criteria-tooltip');
    const existingSvg = wrap.querySelector('svg');
    if (existingSvg) existingSvg.remove();

    const allCriteria = state.data.criteria;
    const items =
      state.criteriaTier === 'all'
        ? allCriteria
        : allCriteria.filter((c) => c.tier === state.criteriaTier);

    const rowHeight = 38;
    const labelWidth = 305;
    const rightPad = 110;
    const topPad = 14;
    const width = 920;
    const barAreaWidth = width - labelWidth - rightPad;
    const height = topPad + items.length * rowHeight + 14;
    const maxCount = Math.max(...items.map((d) => d.count), 1);

    const svg = createSvgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'svg-chart',
      role: 'img',
      'aria-label': 'Диаграмма распределения 12 критериев Open Genes',
    });

    items.forEach((item, idx) => {
      const y = topPad + idx * rowHeight;
      const barWidth = Math.max((item.count / maxCount) * barAreaWidth, 4);
      const color = TIER_COLORS[item.tier] || TIER_COLORS.observation;

      const g = createSvgEl('g', {
        class: 'bar-row',
        tabindex: '0',
      });

      const bg = createSvgEl('rect', {
        class: 'bar-bg',
        x: 0,
        y: y,
        width: width,
        height: rowHeight - 4,
        rx: 6,
        fill: 'transparent',
      });

      const labelText = createSvgEl('text', {
        x: 10,
        y: y + 21,
        fill: '#E2E8F0',
        'font-size': '13',
        'font-family': 'Inter, sans-serif',
      });
      labelText.textContent = `#${item.id}  ${item.shortLabel}`;

      const track = createSvgEl('rect', {
        x: labelWidth,
        y: y + 8,
        width: barAreaWidth,
        height: 18,
        rx: 5,
        fill: 'rgba(148, 163, 184, 0.1)',
      });

      const bar = createSvgEl('rect', {
        class: 'bar-fill',
        x: labelWidth,
        y: y + 8,
        width: barWidth,
        height: 18,
        rx: 5,
        fill: color,
      });

      const valText = createSvgEl('text', {
        x: labelWidth + barAreaWidth + 12,
        y: y + 21,
        fill: '#CBD5E1',
        'font-size': '12.5',
        'font-family': 'JetBrains Mono, monospace',
      });
      valText.textContent = `${formatInt(item.count)} (${formatPct(item.pct)})`;

      g.append(bg, labelText, track, bar, valText);

      const showTip = (ev) => {
        tooltip.innerHTML = `
          <strong>Критерий #${escapeHtml(item.id)}: ${formatInt(item.count)} генов (${formatPct(item.pct)})</strong>
          <div>${escapeHtml(item.label)}</div>
          <div style="margin-top:5px;color:#94A3B8">Уровень: ${escapeHtml(TIER_LABELS[item.tier] || '')}</div>
        `;
        tooltip.hidden = false;
        if (ev && typeof ev.clientX === 'number') {
          positionTooltip(tooltip, wrap, ev);
        } else {
          tooltip.style.left = '24px';
          tooltip.style.top = `${y + 10}px`;
        }
      };

      const hideTip = () => {
        tooltip.hidden = true;
      };

      g.addEventListener('mousemove', showTip);
      g.addEventListener('mouseenter', showTip);
      g.addEventListener('mouseleave', hideTip);
      g.addEventListener('focus', () => showTip(null));
      g.addEventListener('blur', hideTip);

      svg.appendChild(g);
    });

    wrap.prepend(svg);
  }

  function renderMechanismsChart() {
    const wrap = document.getElementById('chart-mechanisms-wrap');
    const tooltip = document.getElementById('chart-mechanisms-tooltip');
    const callout = document.getElementById('mechanisms-callout');
    const existingSvg = wrap.querySelector('svg');
    if (existingSvg) existingSvg.remove();

    const isMammalian = state.mechanismScope === 'mammalian';
    const items = isMammalian
      ? state.data.mechanismsMammalianExtend
      : state.data.mechanismsAll;
    const totalN = isMammalian
      ? state.data.summary.mammalianLifespanExtendCount
      : state.data.summary.totalGenes;
    const barColor = isMammalian ? '#10B981' : '#22D3EE';

    callout.innerHTML = isMammalian
      ? `<strong>Фокус на 78 генах продления жизни млекопитающих:</strong> путь <span class="mono">INS/IGF-1</span> занимает <strong>2-е место (15 генов · 19,2%)</strong>, рядом со старением межклеточного взаимодействия (19,2%), стерильным воспалением (12,8%) и нестабильностью ядерной ДНК (11,5%).`
      : `<strong>Что видно по всей базе (2 405 генов):</strong> с большим отрывом лидируют «транскрипционные изменения» (444 гена · 18,5%) за счёт массовых замеров экспрессии с возрастом, тогда как <span class="mono">INS/IGF-1</span> даже не попадает в топ-10.`;

    const rowHeight = 36;
    const labelWidth = 370;
    const rightPad = 115;
    const topPad = 12;
    const width = 920;
    const barAreaWidth = width - labelWidth - rightPad;
    const height = topPad + items.length * rowHeight + 12;
    const maxPct = Math.max(...items.map((d) => d.pct), 1);

    const svg = createSvgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'svg-chart',
      role: 'img',
      'aria-label': 'Диаграмма механизмов старения Open Genes',
    });

    items.forEach((item, idx) => {
      const y = topPad + idx * rowHeight;
      const barWidth = Math.max((item.pct / maxPct) * barAreaWidth, 4);

      const g = createSvgEl('g', {
        class: 'bar-row',
        tabindex: '0',
      });

      const bg = createSvgEl('rect', {
        class: 'bar-bg',
        x: 0,
        y: y,
        width: width,
        height: rowHeight - 4,
        rx: 6,
        fill: 'transparent',
      });

      const shortName = item.name.length > 44 ? `${item.name.slice(0, 42)}…` : item.name;
      const labelText = createSvgEl('text', {
        x: 10,
        y: y + 20,
        fill: '#E2E8F0',
        'font-size': '12.5',
        'font-family': 'Inter, sans-serif',
      });
      labelText.textContent = shortName;

      const track = createSvgEl('rect', {
        x: labelWidth,
        y: y + 7,
        width: barAreaWidth,
        height: 18,
        rx: 5,
        fill: 'rgba(148, 163, 184, 0.1)',
      });

      const bar = createSvgEl('rect', {
        class: 'bar-fill',
        x: labelWidth,
        y: y + 7,
        width: barWidth,
        height: 18,
        rx: 5,
        fill: barColor,
      });

      const valText = createSvgEl('text', {
        x: labelWidth + barAreaWidth + 12,
        y: y + 20,
        fill: '#CBD5E1',
        'font-size': '12.5',
        'font-family': 'JetBrains Mono, monospace',
      });
      valText.textContent = `${formatPct(item.pct)} (${item.count})`;

      g.append(bg, labelText, track, bar, valText);

      const showTip = (ev) => {
        tooltip.innerHTML = `
          <strong>${escapeHtml(item.name)}</strong>
          <div>${formatInt(item.count)} из ${formatInt(totalN)} генов (${formatPct(item.pct)})</div>
        `;
        tooltip.hidden = false;
        if (ev && typeof ev.clientX === 'number') {
          positionTooltip(tooltip, wrap, ev);
        } else {
          tooltip.style.left = '24px';
          tooltip.style.top = `${y + 10}px`;
        }
      };

      const hideTip = () => {
        tooltip.hidden = true;
      };

      g.addEventListener('mousemove', showTip);
      g.addEventListener('mouseenter', showTip);
      g.addEventListener('mouseleave', hideTip);
      g.addEventListener('focus', () => showTip(null));
      g.addEventListener('blur', hideTip);

      svg.appendChild(g);
    });

    wrap.prepend(svg);
  }

  function populateMechanismSelect(genes) {
    const select = document.getElementById('gene-mechanism-filter');
    const mechCounts = new Map();
    for (const g of genes) {
      for (const m of g.mechanisms) {
        mechCounts.set(m, (mechCounts.get(m) || 0) + 1);
      }
    }
    const sorted = [...mechCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
    for (const [name, count] of sorted) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = `${name} (${count})`;
      select.appendChild(opt);
    }
  }

  function renderGeneTable() {
    const tbody = document.getElementById('gene-table-body');
    const counter = document.getElementById('explorer-counter');
    const toggleBtn = document.getElementById('toggle-show-all');

    const query = state.searchQuery.trim().toLowerCase();
    let filtered = state.data.mammalianExtendGenes.filter((g) => {
      if (state.selectedMechanism !== 'all' && !g.mechanisms.includes(state.selectedMechanism)) {
        return false;
      }
      if (query) {
        const hay = `${g.symbol} ${g.name} ${g.mechanisms.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered = [...filtered].sort((a, b) => {
      if (state.sortBy === 'symbol') {
        return a.symbol.localeCompare(b.symbol, 'en');
      }
      if (state.sortBy === 'mechanisms') {
        return b.mechanisms.length - a.mechanisms.length || b.criteriaCount - a.criteriaCount || a.symbol.localeCompare(b.symbol, 'en');
      }
      return b.criteriaCount - a.criteriaCount || b.mechanisms.length - a.mechanisms.length || a.symbol.localeCompare(b.symbol, 'en');
    });

    const totalMatches = filtered.length;
    const isDefaultSlice = !state.showAllGenes && totalMatches > 12;
    const visible = isDefaultSlice ? filtered.slice(0, 12) : filtered;

    counter.textContent = `Показано ${visible.length} из ${totalMatches}`;
    toggleBtn.hidden = totalMatches <= 12;
    toggleBtn.textContent = state.showAllGenes
      ? 'Свернуть до топ-12'
      : `Показать все ${totalMatches} генов`;

    if (visible.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="table-empty">По вашему фильтру гены не найдены. Попробуйте сбросить поиск.</td></tr>';
      return;
    }

    tbody.innerHTML = visible
      .map((g) => {
        const mechsHtml = g.mechanisms.length
          ? g.mechanisms.slice(0, 4).map((m) => `<span class="mech-tag">${escapeHtml(m)}</span>`).join('') +
            (g.mechanisms.length > 4 ? `<span class="mech-tag">+${g.mechanisms.length - 4}</span>` : '')
          : '<span class="mech-tag">Не указаны</span>';

        const sourcesText = g.sources.length ? g.sources.join(', ') : 'Open Genes';

        return `
          <tr>
            <td>
              <a class="gene-symbol-link" href="${escapeHtml(g.openGenesUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(g.symbol)} ↗</a>
              <span class="gene-fullname">${escapeHtml(g.name)}</span>
            </td>
            <td><span class="crit-pill">${g.criteriaCount} крит.</span></td>
            <td><div class="mech-tags">${mechsHtml}</div></td>
            <td class="mono">${g.diseasesCount > 0 ? `${g.diseasesCount} забол.` : '—'}</td>
            <td class="mono" style="color:#94A3B8;font-size:0.78rem">${escapeHtml(sourcesText)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function bindEvents() {
    document.querySelectorAll('.filter-btn[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn[data-tier]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.criteriaTier = btn.dataset.tier || 'all';
        renderCriteriaChart();
      });
    });

    document.querySelectorAll('.toggle-btn[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.toggle-btn[data-scope]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.mechanismScope = btn.dataset.scope || 'all';
        renderMechanismsChart();
      });
    });

    document.getElementById('gene-search').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      state.showAllGenes = false;
      renderGeneTable();
    });

    document.getElementById('gene-mechanism-filter').addEventListener('change', (e) => {
      state.selectedMechanism = e.target.value;
      state.showAllGenes = false;
      renderGeneTable();
    });

    document.getElementById('gene-sort').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderGeneTable();
    });

    document.getElementById('toggle-show-all').addEventListener('click', () => {
      state.showAllGenes = !state.showAllGenes;
      renderGeneTable();
    });
  }

  async function init() {
    try {
      state.data = await loadData();
      renderMetaAndKpis(state.data);
      renderCriteriaChart();
      renderMechanismsChart();
      populateMechanismSelect(state.data.mammalianExtendGenes);
      renderGeneTable();
      bindEvents();
    } catch (err) {
      console.error(err);
      document.getElementById('gene-table-body').innerHTML =
        `<tr><td colspan="5" class="table-empty">Ошибка загрузки данных: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  init();
})();
