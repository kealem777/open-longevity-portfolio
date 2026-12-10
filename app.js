(function () {
  'use strict';

  const TIER_COLORS = {
    causation: '#38BDF8',
    association: '#F8FAFC',
    observation: '#6483A3',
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

  function animateKpiValue(el, target) {
    if (!el) return;
    const finalText = formatInt(target);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || target <= 0) {
      el.textContent = finalText;
      return;
    }

    const duration = 900;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatInt(Math.round(target * eased));
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = finalText;
      }
    };
    requestAnimationFrame(tick);
  }

  function renderMetaAndKpis(data) {
    const { meta, summary, rawSampleGene } = data;

    document.getElementById('meta-citation').textContent = meta.citation;
    document.getElementById('meta-fetched-at').textContent = formatDateRu(meta.fetchedAt);
    document.getElementById('meta-total-genes').textContent = `${formatInt(summary.totalGenes)} генов`;

    const kpiTargets = [
      [document.getElementById('kpi-total'), summary.totalGenes],
      [document.getElementById('kpi-only9'), summary.onlyHumanAgeChangeCount],
      [document.getElementById('kpi-multi'), summary.multiCriteriaCount],
      [document.getElementById('kpi-mammal'), summary.mammalianLifespanExtendCount],
    ];
    kpiTargets.forEach(([el, val]) => {
      if (el) el.textContent = formatInt(val);
    });

    const kpiGrid = document.getElementById('kpi-grid');
    if (kpiGrid && 'IntersectionObserver' in window) {
      let played = false;
      const kpiObs = new IntersectionObserver(
        (entries) => {
          if (played) return;
          if (entries.some((e) => e.isIntersecting)) {
            played = true;
            kpiTargets.forEach(([el, val]) => animateKpiValue(el, val));
            kpiObs.disconnect();
          }
        },
        { threshold: 0.25 }
      );
      kpiObs.observe(kpiGrid);
    }

    document.getElementById('kpi-only9-pct').textContent = `${formatPct(summary.onlyHumanAgeChangePct)} — только критерий #9 (человек)`;
    document.getElementById('kpi-multi-pct').textContent = `${formatPct(summary.multiCriteriaPct)} — ≥ 2 критериев`;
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

    const rowHeight = 40;
    const labelWidth = 305;
    const rightPad = 120;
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

    const defs = createSvgEl('defs');
    const critGradients = [
      { id: 'grad-crit-causation', stops: [['0%', '#0284C7'], ['65%', '#38BDF8'], ['100%', '#E0F2FE']] },
      { id: 'grad-crit-association', stops: [['0%', '#6366F1'], ['65%', '#A5B4FC'], ['100%', '#FFFFFF']] },
      { id: 'grad-crit-observation', stops: [['0%', '#475569'], ['100%', '#94A3B8']] },
    ];
    for (const cg of critGradients) {
      const lg = createSvgEl('linearGradient', { id: cg.id, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
      for (const [offset, color] of cg.stops) {
        lg.appendChild(createSvgEl('stop', { offset, 'stop-color': color }));
      }
      defs.appendChild(lg);
    }
    svg.appendChild(defs);

    // Subtle vertical gridlines
    [0.25, 0.5, 0.75, 1].forEach((frac) => {
      svg.appendChild(
        createSvgEl('line', {
          x1: labelWidth + barAreaWidth * frac,
          y1: topPad,
          x2: labelWidth + barAreaWidth * frac,
          y2: height - 14,
          stroke: 'rgba(186, 230, 253, 0.10)',
          'stroke-width': '1',
          'stroke-dasharray': '4 5',
        })
      );
    });

    items.forEach((item, idx) => {
      const y = topPad + idx * rowHeight;
      const barWidth = Math.max((item.count / maxCount) * barAreaWidth, 5);
      const gradId = `url(#grad-crit-${item.tier || 'observation'})`;
      const valColor = item.tier === 'causation' ? '#7DD3FC' : item.tier === 'association' ? '#E0E7FF' : '#93B4D1';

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
        y: y + 22,
        fill: '#E0F2FE',
        'font-size': '13',
        'font-family': 'Inter, sans-serif',
      });
      labelText.textContent = `#${item.id}  ${item.shortLabel}`;

      const track = createSvgEl('rect', {
        x: labelWidth,
        y: y + 8,
        width: barAreaWidth,
        height: 19,
        rx: 6,
        fill: 'rgba(148, 163, 184, 0.11)',
      });

      const bar = createSvgEl('rect', {
        class: 'bar-fill bar-fill-rect',
        x: labelWidth,
        y: y + 8,
        width: barWidth,
        height: 19,
        rx: 6,
        fill: gradId,
        style: `--bar-delay: ${idx * 42}ms`,
      });

      const valText = createSvgEl('text', {
        x: labelWidth + barAreaWidth + 12,
        y: y + 22,
        fill: valColor,
        'font-size': '12.5',
        'font-weight': '600',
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

  const MECHANISM_GRADIENTS = [
    ['#0284C7', '#38BDF8', '#7DD3FC'],
    ['#4F46E5', '#818CF8', '#C7D2FE'],
    ['#9333EA', '#C084FC', '#E9D5FF'],
    ['#E11D48', '#FB7185', '#FDA4AF'],
    ['#D97706', '#FBBF24', '#FDE68A'],
    ['#0891B2', '#22D3EE', '#A5F3FC'],
    ['#2563EB', '#60A5FA', '#BFDBFE'],
    ['#C026D3', '#E879F9', '#F5D0FE'],
    ['#EA580C', '#FB923C', '#FED7AA'],
    ['#0D9488', '#2DD4BF', '#99F6E4'],
    ['#6366F1', '#A5B4FC', '#E0E7FF'],
    ['#64748B', '#CBD5E1', '#F8FAFC'],
  ];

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

    callout.innerHTML = isMammalian
      ? `<strong>Фокус на 78 генах продления жизни млекопитающих:</strong> путь <span class="mono">INS/IGF-1</span> занимает <strong>2-е место (15 генов · 19,2%)</strong>, рядом со старением межклеточного взаимодействия (19,2%), стерильным воспалением (12,8%) и нестабильностью ядерной ДНК (11,5%).`
      : `<strong>Что видно по всей базе (2 405 генов):</strong> с большим отрывом лидируют «транскрипционные изменения» (444 гена · 18,5%) за счёт массовых замеров экспрессии с возрастом, тогда как <span class="mono">INS/IGF-1</span> даже не попадает в топ-10.`;

    const rowHeight = 38;
    const labelWidth = 385;
    const rightPad = 120;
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

    const defs = createSvgEl('defs');
    items.forEach((_, idx) => {
      const [from, to] = MECHANISM_GRADIENTS[idx % MECHANISM_GRADIENTS.length];
      const lg = createSvgEl('linearGradient', {
        id: `grad-mech-${idx}`,
        x1: '0%',
        y1: '0%',
        x2: '100%',
        y2: '0%',
      });
      lg.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': from }));
      lg.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': to }));
      defs.appendChild(lg);
    });
    svg.appendChild(defs);

    // Subtle vertical dashed gridlines
    [0.25, 0.5, 0.75, 1].forEach((frac) => {
      svg.appendChild(
        createSvgEl('line', {
          x1: labelWidth + barAreaWidth * frac,
          y1: topPad,
          x2: labelWidth + barAreaWidth * frac,
          y2: height - 12,
          stroke: 'rgba(186, 230, 253, 0.10)',
          'stroke-width': '1',
          'stroke-dasharray': '4 5',
        })
      );
    });

    items.forEach((item, idx) => {
      const y = topPad + idx * rowHeight;
      const barWidth = Math.max((item.pct / maxPct) * barAreaWidth, 5);
      const [, , labelColor] = MECHANISM_GRADIENTS[idx % MECHANISM_GRADIENTS.length];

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

      const rankText = createSvgEl('text', {
        x: 8,
        y: y + 21,
        fill: labelColor,
        'font-size': '11.5',
        'font-weight': '700',
        'font-family': 'JetBrains Mono, monospace',
      });
      rankText.textContent = String(idx + 1).padStart(2, '0');

      const shortName = item.name.length > 41 ? `${item.name.slice(0, 39)}…` : item.name;
      const labelText = createSvgEl('text', {
        x: 34,
        y: y + 21,
        fill: '#F1F5F9',
        'font-size': '12.5',
        'font-family': 'Inter, sans-serif',
      });
      labelText.textContent = shortName;

      const track = createSvgEl('rect', {
        x: labelWidth,
        y: y + 7,
        width: barAreaWidth,
        height: 20,
        rx: 6,
        fill: 'rgba(148, 163, 184, 0.11)',
      });

      const bar = createSvgEl('rect', {
        class: 'bar-fill bar-fill-rect',
        x: labelWidth,
        y: y + 7,
        width: barWidth,
        height: 20,
        rx: 6,
        fill: `url(#grad-mech-${idx})`,
        style: `--bar-delay: ${idx * 42}ms`,
      });

      const valText = createSvgEl('text', {
        x: labelWidth + barAreaWidth + 12,
        y: y + 21,
        fill: labelColor,
        'font-size': '12.5',
        'font-weight': '600',
        'font-family': 'JetBrains Mono, monospace',
      });
      valText.textContent = `${formatPct(item.pct)} (${item.count})`;

      g.append(bg, rankText, labelText, track, bar, valText);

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

  const CASE2_STAGES = {
    '1': {
      badge: 'Этап 01 · Биология',
      badgeClass: 'pill pill-amber mono',
      title: 'Стресс, повреждение ДНК и необратимый арест деления',
      body: 'При укорочении теломер, окислительном или онкогенном стрессе клетка уходит в сенесценцию: останавливает деление через пути <span class="inline-code">p16INK4A</span> и <span class="inline-code">p21CIP1</span>, но не погибает. Напротив, она активирует антиапоптотические каскады защиты и надолго остаётся в ткани.',
      evidence: 'Ключевые маркеры: p16INK4A, p21CIP1, активность SA-β-gal · Xu et al., Nature Medicine (2018)',
    },
    '2': {
      badge: 'Этап 02 · SASP и эффект свидетеля',
      badgeClass: 'pill pill-amber mono',
      title: 'Токсичный секретом SASP разрушает соседние здоровые ткани',
      body: 'Сенесцентные клетки выделяют коктейль провоспалительных цитокинов, хемокинов и протеаз (SASP: <span class="inline-code">IL-6</span>, <span class="inline-code">IL-1β</span>, <span class="inline-code">TNF-α</span>, <span class="inline-code">MMPs</span>). В эксперименте Xu et al. пересадка всего ~10 000 таких клеток молодым мышам вызывала стойкую физическую дисфункцию и запускала сенесценцию в здоровых клетках хозяина.',
      evidence: 'Пересадка ~10 000 сенесцентных клеток → стойкая физическая дисфункция и рост риска смерти · Xu et al. (2018)',
    },
    '3': {
      badge: 'Этап 03 · Механизм сенолитиков',
      badgeClass: 'pill pill-cyan mono',
      title: 'Интермиттирующий удар D+Q по путям выживания (SCAPs)',
      body: '«Клетки-зомби» выживают за счёт про-выживательных сетей SCAPs (BCL-2/BCL-xL, PI3K/AKT, эфрины). Комбинация <strong>дазатиниба и кверцетина (D+Q)</strong> временно отключает эти щиты по схеме «hit-and-run» (редкими курсами), не требуя постоянного присутствия препарата в крови.',
      evidence: 'Схема у старых мышей (24–27 мес.): интермиттирующий пероральный приём D+Q раз в 2 недели · Xu et al. (2018)',
    },
    '4': {
      badge: 'Этап 04 · Результаты и честные границы',
      badgeClass: 'pill pill-emerald mono',
      title: 'Избирательный апоптоз: +36% у старых мышей vs пилот биомаркеров у людей',
      body: 'Лишённые защиты сенесцентные клетки уходят в апоптоз, а здоровые клетки остаются целыми. У старых мышей (24–27 мес.) D+Q увеличил <strong>остаточную медианную продолжительность жизни на +36%</strong> (коэффициент риска смертности <code class="inline-code">HR = 0,65</code>). У людей в пилоте Фазы 1 (<code class="inline-code">N = 9</code>) пока показано только снижение маркеров <code class="inline-code">p16/p21</code> в жировой ткани на 11-й день.',
      evidence: 'Мыши: Xu et al., Nat Med 2018 (doi:10.1038/s41591-018-0092-9) · Люди: Hickson et al., EBioMedicine 2019 (N=9)',
    },
  };

  function selectCase2Stage(stageId) {
    const item = CASE2_STAGES[stageId];
    if (!item) return;

    document.querySelectorAll('.stage-tab').forEach((tab) => {
      const active = tab.dataset.stage === stageId;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.diagram-pin').forEach((pin) => {
      pin.classList.toggle('is-selected', pin.dataset.stage === stageId);
    });

    const badge = document.getElementById('stage-badge');
    badge.className = item.badgeClass;
    badge.textContent = item.badge;
    document.getElementById('stage-heading').textContent = item.title;
    document.getElementById('stage-body').innerHTML = item.body;
    document.getElementById('stage-evidence').textContent = item.evidence;
  }

  function bindCase2Events() {
    const stageEl = document.getElementById('infographic-stage');
    if (!stageEl) return;

    document.querySelectorAll('.layer-pills .filter-btn[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.layer-pills .filter-btn[data-layer]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        stageEl.dataset.layer = btn.dataset.layer || 'factcheck';
      });
    });

    document.querySelectorAll('.stage-tab[data-stage]').forEach((tab) => {
      tab.addEventListener('click', () => selectCase2Stage(tab.dataset.stage));
    });

    document.querySelectorAll('.diagram-pin[data-stage]').forEach((pin) => {
      pin.addEventListener('click', () => selectCase2Stage(pin.dataset.stage));
      pin.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectCase2Stage(pin.dataset.stage);
        }
      });
    });

    // Interactive 3D hologram tilt + parallax + iridescent sheen
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      let holoRaf = 0;
      let targetVars = null;

      const applyHolo = () => {
        holoRaf = 0;
        if (!targetVars) return;
        stageEl.style.setProperty('--rx', `${targetVars.rx.toFixed(2)}deg`);
        stageEl.style.setProperty('--ry', `${targetVars.ry.toFixed(2)}deg`);
        stageEl.style.setProperty('--mx', `${targetVars.mx.toFixed(1)}%`);
        stageEl.style.setProperty('--my', `${targetVars.my.toFixed(1)}%`);
        stageEl.style.setProperty('--img-x', `${targetVars.imgX.toFixed(1)}px`);
        stageEl.style.setProperty('--img-y', `${targetVars.imgY.toFixed(1)}px`);
        stageEl.style.setProperty('--svg-x', `${targetVars.svgX.toFixed(1)}px`);
        stageEl.style.setProperty('--svg-y', `${targetVars.svgY.toFixed(1)}px`);
      };

      stageEl.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const rect = stageEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        const nx = (xPct / 100) * 2 - 1;
        const ny = (yPct / 100) * 2 - 1;

        stageEl.classList.add('is-tilting');
        targetVars = {
          rx: -ny * 5.2,
          ry: nx * 6.2,
          mx: xPct,
          my: yPct,
          imgX: -nx * 10,
          imgY: -ny * 7,
          svgX: nx * 6,
          svgY: ny * 4,
        };
        if (!holoRaf) holoRaf = requestAnimationFrame(applyHolo);
      });

      stageEl.addEventListener('pointerleave', () => {
        stageEl.classList.remove('is-tilting');
        targetVars = {
          rx: 0,
          ry: 0,
          mx: 50,
          my: 50,
          imgX: 0,
          imgY: 0,
          svgX: 0,
          svgY: 0,
        };
        if (!holoRaf) holoRaf = requestAnimationFrame(applyHolo);
      });
    }
  }

  // Case 03: NIA ITP 9-Slide Interactive Deck
  const ITP_PAIRED_DATA = [
    { name: 'Рапамицин (42 ppm)', male: 23, female: 26 },
    { name: 'Акарбоза (1000 ppm)', male: 22, female: 5 },
    { name: '17α-эстрадиол (14.4 ppm)', male: 19, female: 0 },
    { name: 'Канаглифлозин (180 ppm)', male: 14, female: 0 },
    { name: 'Астаксантин (4000 ppm)', male: 12, female: 0 },
    { name: 'Меклизин (800 ppm)', male: 8, female: 0 },
  ];

  function buildItpPairedSvg() {
    const width = 820;
    const rowH = 44;
    const labelW = 245;
    const barMaxW = 450;
    const topPad = 34;
    const height = topPad + ITP_PAIRED_DATA.length * rowH + 10;
    const maxVal = 30;

    let rows = '';
    ITP_PAIRED_DATA.forEach((d, idx) => {
      const y = topPad + idx * rowH;
      const mW = d.male > 0 ? Math.max((d.male / maxVal) * barMaxW, 6) : 3;
      const fW = d.female > 0 ? Math.max((d.female / maxVal) * barMaxW, 6) : 3;
      const fLabel = d.female > 0 ? `+${d.female}%` : '0% (н/з)';

      rows += `
        <text x="6" y="${y + 20}" fill="#E2E8F0" font-size="13" font-family="Inter, sans-serif" font-weight="600">${escapeHtml(d.name)}</text>
        <rect x="${labelW}" y="${y + 3}" width="${barMaxW}" height="12" rx="4" fill="rgba(186,230,253,0.12)" />
        <rect x="${labelW}" y="${y + 3}" width="${mW}" height="12" rx="4" fill="#38BDF8" />
        <text x="${labelW + mW + 8}" y="${y + 13}" fill="#BAE6FD" font-size="11.5" font-family="JetBrains Mono, monospace" font-weight="700">+${d.male}%</text>
        <rect x="${labelW}" y="${y + 19}" width="${barMaxW}" height="12" rx="4" fill="rgba(186,230,253,0.12)" />
        <rect x="${labelW}" y="${y + 19}" width="${fW}" height="12" rx="4" fill="${d.female > 0 ? '#FDE68A' : '#6483A3'}" />
        <text x="${labelW + fW + 8}" y="${y + 29}" fill="${d.female > 0 ? '#FDE68A' : '#93B4D1'}" font-size="11.5" font-family="JetBrains Mono, monospace" font-weight="700">${fLabel}</text>
      `;
    });

    return `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;max-height:270px;display:block" role="img" aria-label="Сравнение продления жизни в программе NIA ITP: самцы против самок">
        <circle cx="${labelW + 8}" cy="14" r="5" fill="#38BDF8" />
        <text x="${labelW + 20}" y="18" fill="#E0F2FE" font-size="12" font-family="Inter, sans-serif">Самцы (медиана)</text>
        <circle cx="${labelW + 175}" cy="14" r="5" fill="#FDE68A" />
        <text x="${labelW + 187}" y="18" fill="#E0F2FE" font-size="12" font-family="Inter, sans-serif">Самки (медиана; н/з — не значимо)</text>
        ${rows}
      </svg>
    `;
  }

  const CASE3_SLIDES = [
    {
      num: '01',
      tag: 'Титульный слайд',
      thumbTitle: 'Половой диморфизм NIA ITP',
      title: 'Половой диморфизм в фармакологии долголетия',
      lead: 'Что 20 лет золотого стандарта NIA ITP показали о разнице мужского и женского старения у млекопитающих.',
      bodyHtml: `
        <div class="slide-grid-3">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#FFFFFF">UM-HET3</div>
            <div class="slide-stat-label">Генетически гетерогенные мыши вместо инбредных клонов</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#38BDF8">3 центра</div>
            <div class="slide-stat-label">Независимая параллельная проверка (JAX, Michigan, UT Health)</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#FDE68A">5 из 6</div>
            <div class="slide-stat-label">Топовых геропротекторов работают преимущественно или только у самцов</div>
          </div>
        </div>
      `,
      footer: 'NIA Interventions Testing Program · Питч-дек по 5 рецензируемым публикациям (2014–2024)',
      notes: 'Задача этого слайда — за 10 секунд задать интригу для инвестора и широкой аудитории: даже в самом строгом тесте долголетия большинство молекул срабатывают только у одного пола. Детали протоколов вынесены на следующие слайды.',
    },
    {
      num: '02',
      tag: 'Методология',
      thumbTitle: 'Золотой стандарт ITP',
      title: 'Почему данным NIA ITP доверяют больше одиночных статей',
      lead: 'Обычные исследования часто «проваливаются» при повторении из-за одной линии мышей или особенностей вивария.',
      bodyHtml: `
        <div class="slide-grid-2">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#00D9F5;font-size:1.35rem">Стандартная статья</div>
            <ul class="slide-list" style="margin-top:8px">
              <li>Инбредные мыши (часто C57BL/6 — генетический «клон»)</li>
              <li>Одна лаборатория и малая выборка</li>
              <li>Высокий риск случайного положительного эффекта</li>
            </ul>
          </div>
          <div class="slide-stat-box" style="border-color:rgba(56,189,248,0.5)">
            <div class="slide-stat-val" style="color:#38BDF8;font-size:1.35rem">Дизайн NIA ITP</div>
            <ul class="slide-list" style="margin-top:8px">
              <li>4-линейный гибрид <strong>UM-HET3</strong> (генетическое разнообразие)</li>
              <li>Одновременный тест в 3 штатах США с общим протоколом</li>
              <li>Единая диета, жёсткая статистика по обоим полам раздельно</li>
            </ul>
          </div>
        </div>
      `,
      footer: 'Платформа NIA ITP · Jackson Laboratory · Univ. of Michigan · UT Health San Antonio',
      notes: 'Для инвестора в биотех критично отделить шум от воспроизводимых сигналов. ITP — это фильтр качества: если молекула прошла все три сайта на UM-HET3, вероятность лабораторного артефакта минимальна.',
    },
    {
      num: '03',
      tag: 'Главный график',
      thumbTitle: 'Самцы vs Самки',
      title: 'Главный инсайт: самцы и самки стареют по-разному',
      lead: 'Сравнение медианного продления жизни (максимальные дозы из опубликованных когорт NIA ITP).',
      bodyHtml: `
        <div class="slide-stat-box" style="padding:14px 18px">
          ${buildItpPairedSvg()}
        </div>
      `,
      footer: 'Источники: Miller 2014; Harrison 2014; Strong 2016; Miller 2020; Harrison 2024',
      notes: 'Ключевая проверка фактчекинга: никогда не усреднять эффект по полам! Для 17α-эстрадиола, канаглифлозина, астаксантина и меклизина статистически значимое продление жизни получено у самцов, тогда как у самок прибавка 0%.',
    },
    {
      num: '04',
      tag: 'Универсальный эталон',
      thumbTitle: 'Рапамицин (+23% / +26%)',
      title: 'Рапамицин: единственный «двухполый» лидер программы',
      lead: 'Ингибитор пути mTOR уверенно работает и у самцов, и у самок — даже при позднем старте терапии.',
      bodyHtml: `
        <div class="slide-grid-3">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#38BDF8">+23%</div>
            <div class="slide-stat-label">Медианная жизнь у самцов (доза 42 ppm)</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#FDE68A">+26%</div>
            <div class="slide-stat-label">Медианная жизнь у самок (доза 42 ppm)</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#FFFFFF">mTOR</div>
            <div class="slide-stat-label">Активация аутофагии и снижение темпа клеточного роста</div>
          </div>
        </div>
      `,
      footer: 'Miller et al., Aging Cell, 2014 · doi:10.1111/acel.12194',
      notes: 'Важная оговорка для клиники: у рапамицина есть дозозависимые метаболические и иммунные побочные эффекты, поэтому в биотехе активно ищут интермиттирующие режимы и селективные рапалоги.',
    },
    {
      num: '05',
      tag: 'Метаболический путь',
      thumbTitle: 'Акарбоза и Канаглифлозин',
      title: 'Контроль пиков глюкозы даёт до +22% самцам, но почти не помогает самкам',
      lead: 'Два уже одобренных для людей противодиабетических препарата показали резкий перекос по полу.',
      bodyHtml: `
        <div class="slide-grid-2">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#38BDF8">Акарбоза (1000 ppm)</div>
            <ul class="slide-list" style="margin-top:8px">
              <li>Блокирует расщепление сложных углеводов в кишечнике</li>
              <li>Самцы: <strong>+22%</strong> к медианной жизни</li>
              <li>Самки: всего <strong>+5%</strong> (слабый ответ)</li>
            </ul>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#00D9F5">Канаглифлозин (180 ppm)</div>
            <ul class="slide-list" style="margin-top:8px">
              <li>Ингибитор SGLT2 (выведение избытка глюкозы с мочой)</li>
              <li>Самцы: <strong>+14%</strong> к медианной жизни</li>
              <li>Самки: <strong>0%</strong> (эффект не значим)</li>
            </ul>
          </div>
        </div>
      `,
      footer: 'Harrison et al., Aging Cell, 2014 (doi:10.1111/acel.12170) · Miller et al., JCI Insight, 2020 (doi:10.1172/jci.insight.140019)',
      notes: 'Фактчек-деталь: статья по канаглифлозину опубликована в JCI Insight (2020), а не в Aging Cell. Почему самцы сильнее реагируют на сглаживание постпрандиальной глюкозы — одна из самых горячих тем в геронтологии.',
    },
    {
      num: '06',
      tag: 'Сигнальный парадокс',
      thumbTitle: '17α-эстрадиол (+19%)',
      title: '17α-эстрадиол: +19% у самцов без феминизации',
      lead: 'Негормональный стереоизомер эстрогена улучшает метаболизм самцов, не затрагивая репродуктивную функцию.',
      bodyHtml: `
        <div class="slide-grid-3">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#00D9F5">+19%</div>
            <div class="slide-stat-label">Медианная жизнь у самцов (14.4 ppm)</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#94A3B8">0%</div>
            <div class="slide-stat-label">Нет значимого продления у самок</div>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#C084FC">Метаболизм</div>
            <div class="slide-stat-label">Снижение висцерального жира, воспаления и защита мышц</div>
          </div>
        </div>
      `,
      footer: 'Strong et al., Aging Cell, 2016 · doi:10.1111/acel.12496',
      notes: '17α-эстрадиол показывает, что сигнальные пути половых гормонов можно разделять: препарат запускает защитные метаболические каскады у стареющих самцов без классического эстрогенного эффекта.',
    },
    {
      num: '07',
      tag: 'Новые данные 2024',
      thumbTitle: 'Астаксантин и Меклизин',
      title: 'Свежая волна NIA ITP (2024): каротиноид и блокатор рецепторов',
      lead: 'Два новых попадания подтверждают общий тренд — положительный результат снова ограничен самцами.',
      bodyHtml: `
        <div class="slide-grid-2">
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#38BDF8">+12% · Астаксантин</div>
            <p class="slide-stat-label" style="margin-top:8px">Доза 4000 ppm: защита митохондрий и снижение окислительного стресса. Значимый эффект только у самцов (у самок — 0%).</p>
          </div>
          <div class="slide-stat-box">
            <div class="slide-stat-val" style="color:#00D9F5">+8% · Меклизин</div>
            <p class="slide-stat-label" style="margin-top:8px">Доза 800 ppm (старый антигистаминный препарат / модулятор mTORC1): значимое продление жизни у самцов, 0% у самок.</p>
          </div>
        </div>
      `,
      footer: 'Harrison et al., GeroScience, 2024 · doi:10.1007/s11357-023-01011-0',
      notes: 'Меклизин — отличный пример перепрофилирования (drug repurposing): безопасный известный препарат, отобранный по биоинформатическим скринингам, прошёл строгую проверку ITP.',
    },
    {
      num: '08',
      tag: 'Фактчекинг и отсев',
      thumbTitle: 'Что НЕ сработало в ITP',
      title: 'Фильтр от хайпа: что провалилось в тестах NIA ITP',
      lead: 'Отрицательные результаты ценны не меньше положительных — они экономят годы работы и бюджеты.',
      bodyHtml: `
        <div class="slide-grid-2">
          <div class="slide-stat-box" style="border-color:rgba(255,77,121,0.4)">
            <div class="slide-stat-val" style="color:#FF4D79;font-size:1.35rem">Не продлили жизнь в ITP</div>
            <ul class="slide-list" style="margin-top:8px">
              <li><strong>Ресвератрол</strong> (популярный антиоксидант — 0% на стандартной диете)</li>
              <li><strong>Метформин</strong> (в монотерапии ITP статистически не продлил жизнь)</li>
              <li><strong>Куркумин, рыбий жир, экстракт зелёного чая</strong></li>
            </ul>
          </div>
          <div class="slide-stat-box" style="border-color:rgba(251,191,36,0.4)">
            <div class="slide-stat-val" style="color:#FBBF24;font-size:1.35rem">Урок воспроизводимости</div>
            <ul class="slide-list" style="margin-top:8px">
              <li><strong>Аспирин</strong> дал +7% у самцов в раннем блоке, но <strong>не воспроизвёлся</strong> в повторной когорте</li>
              <li>Популярность в медиа и БАДах ≠ доказанное продление жизни млекопитающих</li>
            </ul>
          </div>
        </div>
      `,
      footer: 'Сводные отчёты NIA ITP · Проверка отрицательных когорт',
      notes: 'Этот слайд сразу вызывает уважение у учёных: мы не продаём «волшебные таблетки», а честно показываем, как строгий дизайн эксперимента отсекает популярные заблуждения.',
    },
    {
      num: '09',
      tag: 'Выводы для практики',
      thumbTitle: 'Выводы и трансляция',
      title: 'Что это значит для R&D, инвесторов и трансляции к человеку',
      lead: 'Четыре принципа проектирования антивозрастных исследований и коммуникации о них.',
      bodyHtml: `
        <ul class="slide-list">
          <li><strong>1. Разделяйте полы в анализе:</strong> клинический дизайн и доклиника обязаны учитывать половой диморфизм (гормональный фон, метаболизм глюкозы, фармакокинетика).</li>
          <li><strong>2. Комбинации важнее монотерапии:</strong> в ITP рапамицин + акарбоза показывают синергию, закрывая слабые стороны отдельных путей.</li>
          <li><strong>3. Мыши UM-HET3 — это старт, а не финиш:</strong> +20% у мышей не означает автоматического переноса дозы и эффекта на человека без клинических испытаний.</li>
          <li><strong>4. Прозрачность повышает доверие:</strong> честный показ провалов (ресвератрол, аспирин) делает научный питч убедительнее для фондов и экспертов.</li>
        </ul>
      `,
      footer: 'Open Longevity Portfolio · Кейс 03 (Формат: исследование → презентация)',
      notes: 'Финальный аккорд питч-дека: связывает фундаментальную науку с практическими решениями для стартапов и образовательных программ.',
    },
  ];

  function renderSlideHtml(slide) {
    return `
      <div class="slide-top">
        <span class="slide-num-tag">Слайд ${slide.num} / 09 · ${escapeHtml(slide.tag)}</span>
        <span class="mono" style="font-size:0.76rem;color:#94A3B8">NIA ITP · Проверено по DOI</span>
      </div>
      <div>
        <h4 class="slide-title">${escapeHtml(slide.title)}</h4>
        <p class="slide-lead">${escapeHtml(slide.lead)}</p>
      </div>
      <div class="slide-body">${slide.bodyHtml}</div>
      <div class="slide-footer">
        <span>${escapeHtml(slide.footer)}</span>
        <span class="mono">← / → навигация</span>
      </div>
    `;
  }

  function initCase3Deck() {
    const viewport = document.getElementById('deck-viewport');
    const thumbsEl = document.getElementById('deck-thumbs');
    const counterEl = document.getElementById('deck-counter');
    const progressEl = document.getElementById('deck-progress-fill');
    const notesBox = document.getElementById('deck-notes');
    const notesText = document.getElementById('deck-notes-text');
    const printAllEl = document.getElementById('deck-print-all');
    if (!viewport || !thumbsEl) return;

    let currentIdx = 0;

    thumbsEl.innerHTML = CASE3_SLIDES.map(
      (s, i) => `
        <button type="button" class="deck-thumb${i === 0 ? ' is-active' : ''}" data-slide-idx="${i}" role="tab" aria-selected="${i === 0}">
          <span class="deck-thumb-num">${s.num}</span>
          <span class="deck-thumb-title">${escapeHtml(s.thumbTitle)}</span>
        </button>
      `
    ).join('');

    function goToSlide(idx) {
      currentIdx = (idx + CASE3_SLIDES.length) % CASE3_SLIDES.length;
      const slide = CASE3_SLIDES[currentIdx];

      viewport.innerHTML = renderSlideHtml(slide);
      viewport.classList.remove('is-slide-anim');
      void viewport.offsetWidth;
      viewport.classList.add('is-slide-anim');
      counterEl.textContent = `${slide.num} / 09`;
      progressEl.style.width = `${((currentIdx + 1) / CASE3_SLIDES.length) * 100}%`;
      notesText.textContent = slide.notes;

      thumbsEl.querySelectorAll('.deck-thumb').forEach((btn, i) => {
        const active = i === currentIdx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }

    document.getElementById('deck-prev').addEventListener('click', () => goToSlide(currentIdx - 1));
    document.getElementById('deck-next').addEventListener('click', () => goToSlide(currentIdx + 1));

    thumbsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.deck-thumb[data-slide-idx]');
      if (!btn) return;
      goToSlide(Number(btn.dataset.slideIdx));
    });

    const notesBtn = document.getElementById('deck-notes-toggle');
    notesBtn.addEventListener('click', () => {
      const willShow = notesBox.hidden;
      notesBox.hidden = !willShow;
      notesBtn.classList.toggle('is-active', willShow);
      notesBtn.setAttribute('aria-expanded', String(willShow));
    });

    const fsBtn = document.getElementById('deck-fullscreen');
    fsBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await viewport.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_) {
        // Ignore fullscreen API refusal in embedded contexts
      }
    });

    document.getElementById('deck-print-pdf').addEventListener('click', () => {
      printAllEl.innerHTML = CASE3_SLIDES.map(
        (s) => `<div class="print-slide-page">${renderSlideHtml(s)}<div class="deck-notes" style="margin-top:14px"><strong>Заметки спикера</strong><p>${escapeHtml(s.notes)}</p></div></div>`
      ).join('');
      document.body.classList.add('printing-deck');
      window.print();
    });

    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-deck');
      printAllEl.innerHTML = '';
    });

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') goToSlide(currentIdx - 1);
      else if (e.key === 'ArrowRight') goToSlide(currentIdx + 1);
    });

    goToSlide(0);
  }

  // Case 04: Final 35s 16:9 (1920x1080, 30 fps) Video Player & 3 Chapters
  const CASE4_CHAPTERS = [
    {
      id: 0,
      num: '01',
      timeLabel: '00:00 – 00:12',
      startSec: 0,
      endSec: 12.0,
      title: 'Царапины на диске ДНК: резервная копия молодости',
      shortSub: 'Гипотеза эпигенетического шума старения',
      hudBadge: 'Nature · 2020 · Глава 1/3',
      subtitle: 'Старение — не поломка самой ДНК, а царапины эпигенетического шума. Осталась ли у клетки резервная копия молодости?',
      voiceover: 'Что если старение — это не поломка самой ДНК, а просто царапины эпигенетического шума поверх диска? Учёные из Гарварда проверили дерзкую гипотезу: сохранилась ли внутри старых клеток резервная копия молодости?',
      klingPrompt: 'Финальный монтаж 16:9 (1080p, 30 fps) с чистой русской озвучкой, перекодированный в веб-универсальный H.264/AAC (+faststart).',
      factcheck: 'Информационная теория старения: последовательность ДНК в старых нейронах во многом сохранна, но сбивается паттерн метилирования и чтения генов (Lu et al., Nature, 2020).',
    },
    {
      id: 1,
      num: '02',
      timeLabel: '00:12 – 00:24',
      startSec: 12.0,
      endSec: 24.0,
      title: '3 фактора OSK без c-Myc и восстановление зрения',
      shortSub: 'Oct4, Sox2, Klf4 → рост зрительного нерва',
      hudBadge: 'OSK без c-Myc · Глава 2/3',
      subtitle: 'Учёные взяли 3 фактора Яманаки (Oct4, Sox2, Klf4) без онкогена c-Myc: возрастные метки откатились, и зрение мышей вернулось.',
      voiceover: 'Они ввели в сетчатку мышей три фактора Яманаки — Oct4, Sox2 и Klf4, специально убрав опасный онкоген c-Myc. Клетки откатили возрастные метки без опухолей: повреждённый зрительный нерв пророс заново, и зрение вернулось.',
      klingPrompt: 'Кристальные белковые комплексы стыкуются с хроматином и расплетают его; сохранённая чистая дорожка диктора AAC 44.1 kHz.',
      factcheck: 'Ключевое отличие безопасности: исключение c-Myc предотвратило образование тератом и потерю идентичности нейронов сетчатки у мышей (doi:10.1038/s41586-020-2975-4).',
    },
    {
      id: 2,
      num: '03',
      timeLabel: '00:24 – 00:35',
      startSec: 24.0,
      endSec: 35.18,
      title: 'Ферменты TET1/TET2 и фактчек (мыши ≠ люди)',
      shortSub: 'Честный научный фактчек по Nature 2020',
      hudBadge: 'TET1/TET2 · Глава 3/3',
      subtitle: 'Без TET1 и TET2 откат не работает. Фактчек: пока доказано лишь на мышах — но дверь в эпигенетическую медицину открыта.',
      voiceover: 'Главный секрет сработал только при участии ферментов TET1 и TET2, которые буквально стирают возрастной шум. Важный фактчек: пока это доказано лишь на мышах — но дверь в эпигенетическую медицину уже открыта.',
      klingPrompt: 'Финальный монтаж с чистой русской озвучкой + FFmpeg H.264 web-мастеринг с быстрым стартом в браузере (+faststart).',
      factcheck: 'Обязательное условие результата: нокдаун деметилаз TET1 или TET2 полностью блокировал омоложение метилома и рост аксонов. Клинические испытания на людях — следующий шаг.',
    },
  ];

  function initCase4ReelPlayer() {
    const video = document.getElementById('reel-video');
    const frameEl = document.getElementById('reel-frame');
    const storyboardList = document.getElementById('storyboard-list');
    if (!video || !storyboardList) return;

    const bigPlayBtn = document.getElementById('reel-big-play');
    const playBtn = document.getElementById('reel-play-btn');
    const restartBtn = document.getElementById('reel-restart-btn');
    const muteBtn = document.getElementById('reel-mute-btn');
    const ccBtn = document.getElementById('reel-cc-btn');
    const fsBtn = document.getElementById('reel-fs-btn');
    const timerEl = document.getElementById('reel-timer');
    const hudEl = document.getElementById('reel-hud-badge');
    const subtitleEl = document.getElementById('reel-subtitles');
    const voiceoverEl = document.getElementById('scene-voiceover');
    const klingEl = document.getElementById('scene-kling');
    const factcheckEl = document.getElementById('scene-factcheck');

    const TOTAL_FALLBACK = 35;
    let activeChapterIdx = 0;

    storyboardList.innerHTML = CASE4_CHAPTERS.map(
      (sc, idx) => `
        <button type="button" class="scene-card${idx === 0 ? ' is-active' : ''}" data-scene-idx="${idx}" role="tab" aria-selected="${idx === 0}">
          <div class="scene-card-top">
            <span>Глава ${sc.num} / 03</span>
            <span>${sc.timeLabel}</span>
          </div>
          <strong>${escapeHtml(sc.title)}</strong>
          <span class="scene-sub">${escapeHtml(sc.shortSub)}</span>
        </button>
      `
    ).join('');

    function formatSec(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      return `00:${String(s).padStart(2, '0')}`;
    }

    function getChapterForTime(t) {
      for (let i = CASE4_CHAPTERS.length - 1; i >= 0; i -= 1) {
        if (t >= CASE4_CHAPTERS[i].startSec) return CASE4_CHAPTERS[i];
      }
      return CASE4_CHAPTERS[0];
    }

    function syncChapterUi(idx) {
      const ch = CASE4_CHAPTERS[idx];
      if (!ch) return;
      activeChapterIdx = idx;
      hudEl.textContent = ch.hudBadge;
      subtitleEl.textContent = ch.subtitle;
      voiceoverEl.textContent = ch.voiceover;
      klingEl.textContent = ch.klingPrompt;
      factcheckEl.textContent = ch.factcheck;

      storyboardList.querySelectorAll('.scene-card').forEach((card, i) => {
        const active = i === idx;
        card.classList.toggle('is-active', active);
        card.setAttribute('aria-selected', String(active));
      });
    }

    function updateProgressUi() {
      const dur = video.duration && Number.isFinite(video.duration) ? video.duration : TOTAL_FALLBACK;
      const cur = video.currentTime || 0;
      timerEl.textContent = `${formatSec(cur)} / ${formatSec(dur)}`;

      const ch = getChapterForTime(cur);
      if (ch.id !== activeChapterIdx) {
        syncChapterUi(ch.id);
      }

      CASE4_CHAPTERS.forEach((item, i) => {
        const fill = document.getElementById(`reel-seg-${i}`);
        if (!fill) return;
        const end = i === CASE4_CHAPTERS.length - 1 ? dur : item.endSec;
        const span = Math.max(end - item.startSec, 0.1);
        const pct = Math.max(0, Math.min(1, (cur - item.startSec) / span)) * 100;
        fill.style.width = `${pct}%`;
      });
    }

    function seekToChapter(idx, autoplay = true) {
      const ch = CASE4_CHAPTERS[idx];
      if (!ch) return;
      syncChapterUi(idx);
      const jump = () => {
        video.currentTime = ch.startSec + 0.02;
        updateProgressUi();
        if (autoplay) video.play().catch(() => {});
      };
      if (video.readyState >= 1) {
        jump();
      } else {
        video.addEventListener('loadedmetadata', jump, { once: true });
      }
    }

    function togglePlay() {
      if (video.ended) {
        video.currentTime = 0;
        syncChapterUi(0);
        video.play().catch(() => {});
      } else if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    video.addEventListener('play', () => {
      playBtn.textContent = '⏸ Пауза';
      bigPlayBtn.classList.add('is-hidden');
    });

    video.addEventListener('pause', () => {
      playBtn.textContent = video.ended ? '↺ Смотреть снова' : '▶ Смотреть 16:9 (35 с)';
      bigPlayBtn.classList.remove('is-hidden');
    });

    video.addEventListener('ended', () => {
      playBtn.textContent = '↺ Смотреть снова';
      bigPlayBtn.classList.remove('is-hidden');
      updateProgressUi();
    });

    video.addEventListener('loadedmetadata', updateProgressUi);
    video.addEventListener('timeupdate', updateProgressUi);

    bigPlayBtn.addEventListener('click', togglePlay);
    playBtn.addEventListener('click', togglePlay);
    video.addEventListener('click', togglePlay);

    restartBtn.addEventListener('click', () => seekToChapter(0, true));

    muteBtn.addEventListener('click', () => {
      video.muted = !video.muted;
      muteBtn.textContent = video.muted ? '🔇' : '🔊';
    });

    ccBtn.addEventListener('click', () => {
      const hidden = subtitleEl.classList.toggle('is-hidden');
      ccBtn.classList.toggle('is-active', !hidden);
    });

    if (fsBtn && frameEl) {
      fsBtn.addEventListener('click', async () => {
        try {
          if (!document.fullscreenElement) await frameEl.requestFullscreen();
          else await document.exitFullscreen();
        } catch (_) {
          // Ignore fullscreen denial
        }
      });
    }

    storyboardList.addEventListener('click', (e) => {
      const card = e.target.closest('.scene-card[data-scene-idx]');
      if (!card) return;
      seekToChapter(Number(card.dataset.sceneIdx), true);
    });

    document.getElementById('reel-timeline').addEventListener('click', (e) => {
      const btn = e.target.closest('.reel-seg-btn[data-scene]');
      if (!btn) return;
      seekToChapter(Number(btn.dataset.scene), true);
    });

    syncChapterUi(0);
    updateProgressUi();
  }

  function initScrollytelling() {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealEls = Array.from(document.querySelectorAll('[data-reveal], .chapter-opener'));
    const parallaxEls = Array.from(document.querySelectorAll('.chapter-watermark[data-parallax]'));
    const progressFill = document.getElementById('scroll-progress-fill');
    const railItems = Array.from(document.querySelectorAll('.story-rail a[data-rail-target]'));
    const navItems = Array.from(document.querySelectorAll('.site-nav a[data-nav-target]'));
    const sectionIds = ['top', 'case-01', 'case-02', 'case-03', 'case-04', 'methodology'];
    const sectionEls = sectionIds
      .map((id) => ({ id, el: document.getElementById(id) }))
      .filter((entry) => entry.el);

    if (!reducedMotion) {
      document.documentElement.classList.add('js-anim');
    }

    function revealVisibleNow() {
      const vh = window.innerHeight || 900;
      for (const el of revealEls) {
        if (el.classList.contains('is-visible')) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh * 0.94) {
          el.classList.add('is-visible');
        }
      }
    }

    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    } else {
      const revealObs = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              revealObs.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
      );
      revealEls.forEach((el) => revealObs.observe(el));
      revealVisibleNow();
    }

    const bgToggleBtn = document.getElementById('toggle-bg-anim');
    if (bgToggleBtn) {
      const syncMotionPause = () => {
        const isActive = bgToggleBtn.getAttribute('aria-pressed') !== 'false';
        document.body.classList.toggle('motion-paused', !isActive);
      };
      syncMotionPause();
      if ('MutationObserver' in window) {
        new MutationObserver(syncMotionPause).observe(bgToggleBtn, {
          attributes: true,
          attributeFilter: ['aria-pressed'],
        });
      }
    }

    let ticking = false;
    function updateScrollEffects() {
      ticking = false;
      const scrollTop = window.scrollY || window.pageYOffset || 0;
      const docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );

      if (progressFill) {
        const pct = Math.max(0, Math.min(100, (scrollTop / docHeight) * 100));
        progressFill.style.width = `${pct.toFixed(2)}%`;
      }

      revealVisibleNow();

      const vh = window.innerHeight || 900;
      if (!reducedMotion && !document.body.classList.contains('motion-paused')) {
        for (const el of parallaxEls) {
          const parent = el.closest('.chapter-opener');
          if (!parent) continue;
          const rect = parent.getBoundingClientRect();
          if (rect.bottom < -120 || rect.top > vh + 120) continue;
          const factor = Number(el.dataset.parallax) || 0.18;
          const centerOffset = rect.top + rect.height / 2 - vh / 2;
          const deltaY = Math.max(-70, Math.min(70, centerOffset * factor));
          el.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
        }
      }

      const midpoint = vh * 0.42;
      let activeId = sectionEls[0]?.id || 'top';
      for (const { id, el } of sectionEls) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= midpoint) {
          activeId = id;
        }
      }

      railItems.forEach((item) => {
        item.classList.toggle('is-active', item.dataset.railTarget === activeId);
      });
      navItems.forEach((item) => {
        item.classList.toggle('is-active', item.dataset.navTarget === activeId);
      });
    }

    function requestScrollTick() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScrollEffects);
      }
    }

    window.addEventListener('scroll', requestScrollTick, { passive: true });
    window.addEventListener('resize', requestScrollTick, { passive: true });
    updateScrollEffects();
  }

  async function init() {
    initScrollytelling();
    bindCase2Events();
    initCase3Deck();
    initCase4ReelPlayer();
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
