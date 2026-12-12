/* Disney+ reference interaction, scoped to every native Izzi panel on the page.
 * https://alpha60-devops.github.io/alpha60-results-animation/docs/disney_plus.html
 * Labels activate red lines; leave/Escape restores the authored SVG exactly.
 * Also supports keyboard focus and tapping a series. Values never change.
 */
'use strict';

function bindAnnualGraph(figure, panel, groups) {
  const output = figure.querySelector('output');
  const plot = figure.querySelector('.annual-results-plot');
  const svg = panel.ownerSVGElement;
  const left = Number(panel.dataset.plotLeft);
  const right = Number(panel.dataset.plotRight);
  const lastWeek = Number(figure.dataset.lastWeek);
  const v2 = figure.dataset.kusamaPicker === 'v2';
  const formatCount = new Intl.NumberFormat();
  const series = new Map(groups.map(group => [group.dataset.collectionKey, group]));
  const observations = new Map();
  const pointsByWeek = new Map();
  for (const point of panel.querySelectorAll('.weekly-point')) {
    const week = Number(point.dataset.week);
    if (!pointsByWeek.has(week)) pointsByWeek.set(week, []);
    pointsByWeek.get(week).push({
      key: point.closest('.izzi-line-series').dataset.collectionKey,
      x: point.cx.baseVal.value, y: point.cy.baseVal.value
    });
  }
  let activeGroup;
  let activeWeek;
  let activePoint;
  let selectedKey = '';
  let selectedWeek;
  let tap;
  let mouseSeries;

  function counts(key) {
    if (!observations.has(key)) {
      const values = series.get(key).dataset.observations.split(' ').map(pair =>
        pair.split(':').map(Number));
      observations.set(key, new Map(values));
    }
    return observations.get(key);
  }

  function placeReadout() {
    const dot = activePoint?.getBoundingClientRect();
    const bounds = plot.getBoundingClientRect();
    const x = dot && dot.left + dot.width / 2;
    const visible = dot && x >= bounds.left && x <= bounds.right;
    output.classList.toggle('at-point', Boolean(visible));
    if (!visible) return;
    const frame = figure.getBoundingClientRect();
    const width = output.offsetWidth, height = output.offsetHeight;
    const left = Math.max(0, Math.min(x - frame.left - width / 2, frame.width - width));
    const above = dot.top - height - 8;
    output.style.left = `${left}px`;
    output.style.top = `${(above >= Math.max(bounds.top, 0) ? above : dot.bottom + 8) - frame.top}px`;
  }
  plot.addEventListener('scroll', placeReadout, {passive: true});
  window.addEventListener('resize', placeReadout);

  function inspect(key, week) {
    const group = series.get(key);
    if (group === activeGroup && week === activeWeek) return;
    if (group !== activeGroup) {
      activeGroup?.classList.remove('is-active');
      group?.classList.add('is-active');
      if (group) panel.dataset.activeSeries = key;
      else delete panel.dataset.activeSeries;
      activeGroup = group;
    }
    activeWeek = week;
    activePoint?.classList.remove('is-inspected');
    activePoint = group?.querySelector(`.weekly-point[data-week="${week}"]`);
    activePoint?.classList.add('is-inspected');
    output.hidden = !group;
    if (!group) return;
    const observed = counts(key);
    const label = `Week ${week}`;
    const value = observed.has(week) ?
      `${formatCount.format(observed.get(week))} downloaders` : 'No weekly result';
    const message = `${group.dataset.series} · ${label} · ${value}`;
    if (output.value !== message) output.value = message;
    placeReadout();
  }

  function choose(key, week) {
    mouseSeries = undefined;
    selectedKey = key;
    selectedWeek = key ? (week ?? Array.from(counts(key).keys()).at(-1)) : undefined;
    inspect(key, selectedWeek);
  }

  function focusPoint(key, week) {
    tap = undefined;
    const group = series.get(key);
    const point = group.querySelector(`.weekly-point[data-week="${week}"]`);
    (point || group).focus({preventScroll: true});
    choose(key, week);
  }

  const picker = figure.hasAttribute('data-kusama-picker')
    ? window.izziKusamaPicker?.(figure, groups, focusPoint, () => inspect(selectedKey, selectedWeek))
    : undefined;

  function clearSelection() {
    picker?.reset(true);
    choose('');
  }

  // A pointer-opened picker can be visible while focus is outside the chart.
  if (picker) document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !figure.contains(event.target) && picker.holds())
      clearSelection();
  });

  function retainedWeek(event, week) {
    const pointer = new DOMPoint(event.clientX, event.clientY);
    const title = mouseSeries.title;
    if (title && pointer.x >= title.left && pointer.x <= title.right &&
        pointer.y >= title.top && pointer.y <= title.bottom) return activeWeek;
    mouseSeries.title = undefined;

    let best = 10, nearWeek;
    for (const dot of mouseSeries.dots) {
      const center = new DOMPoint(dot.cx.baseVal.value, dot.cy.baseVal.value).matrixTransform(dot.getScreenCTM());
      const distance = Math.hypot(pointer.x - center.x, pointer.y - center.y);
      if (distance <= best) { best = distance; nearWeek = Number(dot.dataset.week); }
    }
    if (nearWeek !== undefined) return nearWeek;
    for (const line of mouseSeries.lines) {
      // In local stroke coordinates v1 reaches half the painted width on either
      // side. One full width doubles the screen distance at the current scale.
      const local = pointer.matrixTransform(line.getScreenCTM().inverse());
      const reach = parseFloat(getComputedStyle(line).strokeWidth);
      const points = line.points;
      for (let i = 1; i < points.numberOfItems; ++i) {
        const a = points.getItem(i - 1), b = points.getItem(i);
        const dx = b.x - a.x, dy = b.y - a.y;
        const along = ((local.x - a.x) * dx + (local.y - a.y) * dy) / (dx * dx + dy * dy || 1);
        const t = Math.max(0, Math.min(1, along));
        if (Math.hypot(local.x - a.x - t * dx, local.y - a.y - t * dy) <= reach) return week;
      }
    }
  }

  function pointedObservation(event, retain = false) {
    const target = event.target.closest('.weekly-point, .series-label');
    const group = event.target.closest('.izzi-line-series');
    const title = v2 && target?.classList.contains('series-label')
      ? target.querySelector('text')?.getBoundingClientRect() : undefined;
    const matrix = panel.getScreenCTM();
    let week;
    if (matrix) {
      const {x, y} = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      week = 1 + Math.round((x - left) / (right - left) * (lastWeek - 1));
      if (retain && mouseSeries && mouseSeries.group === activeGroup) {
        const heldWeek = retainedWeek(event, week);
        if (heldWeek !== undefined)
          return {key: activeGroup.dataset.collectionKey, week: heldWeek, title: mouseSeries.title};
      }
      // Several series can occupy the same screen pixels. Resolve by distance
      // to the actual marker centers, with the pinned series winning a tie.
      const onLabel = target?.classList.contains('series-label');
      let best = onLabel ? 1 : (event.pointerType === 'touch' ? 10 : 5);
      let nearest;
      for (const point of pointsByWeek.get(week) || []) {
        const dx = point.x - x, dy = point.y - y;
        const distance = Math.hypot(matrix.a * dx + matrix.c * dy, matrix.b * dx + matrix.d * dy);
        if (distance < best || (distance === best && point.key === selectedKey)) {
          nearest = point;
          best = distance;
        }
      }
      if (nearest) return {key: nearest.key, week, title: nearest.key === group?.dataset.collectionKey ? title : undefined};
      if (x < left || x > right) week = undefined;
    }
    return {key: group?.dataset.collectionKey, title,
      week: target ? Number(target.dataset.week ?? target.dataset.labelWeek) : week};
  }
  svg.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || picker?.holds()) return;
    const mouse = v2 && event.pointerType === 'mouse';
    const pointed = pointedObservation(event, mouse);
    if (mouse && !pointed.key) {
      mouseSeries = undefined;
      inspect(selectedKey, selectedWeek);
      return;
    }
    const key = pointed.key || selectedKey;
    if (key) inspect(key, pointed.week ?? Array.from(counts(key).keys()).at(-1));
    else inspect('');
    if (mouse && activeGroup && mouseSeries?.group !== activeGroup) {
      mouseSeries = {group: activeGroup, title: pointed.title,
        dots: activeGroup.querySelectorAll('.weekly-point'), lines: activeGroup.querySelectorAll('polyline')};
    }
    if (pointed.key) picker?.open(activeGroup, event, false, pointed.title);
  });
  svg.addEventListener('pointerleave', () => {
    mouseSeries = undefined;
    if (!picker?.holds()) inspect(selectedKey, selectedWeek);
  });
  svg.addEventListener('pointerdown', () => { tap = undefined; });
  svg.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch') return;
    tap = pointedObservation(event);
    if (tap.key) {
      inspect(tap.key, tap.week);
      tap.opened = picker?.open(activeGroup, event, false, tap.title);
      if (!tap.opened) choose(tap.key, tap.week);
    }
  });
  svg.addEventListener('click', event => {
    // A touch click may round the coordinates and focus a different series
    // under the finger. Preserve the full-precision tap for keyboard navigation.
    const {key, week, title, opened} = tap || pointedObservation(event);
    tap = undefined;
    if (!key || opened) return;
    inspect(key, week);
    if (!picker?.open(activeGroup, event, false, title)) focusPoint(key, week);
  });
  panel.addEventListener('focusin', event => {
    if (tap && !event.target.matches(':focus-visible')) return;
    const group = event.target.closest('.izzi-line-series');
    const point = event.target.closest('.weekly-point');
    if (group) choose(group.dataset.collectionKey, point ? Number(point.dataset.week) : undefined);
  });
  const focusRegion = picker ? figure : panel;
  focusRegion.addEventListener('focusout', event => {
    const next = event.relatedTarget;
    if (panel.contains(next) || picker?.contains?.(next) ||
        (picker && figure.contains(next) && next.closest('.kusama-orbit'))) return;
    choose('');
  });
  figure.addEventListener('keydown', event => {
    tap = undefined;
    if (event.key === 'Escape') {
      clearSelection();
      return;
    }
    const group = event.target.closest('.izzi-line-series');
    if (group && event.key === 'Enter' && picker?.open(group, null, true)) {
      event.preventDefault();
      return;
    }
    if (event.target.closest('.izzi-line-series') && selectedKey &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const offset = event.key === 'ArrowLeft' ? -1 : 1;
      choose(selectedKey, Math.min(lastWeek, Math.max(1, selectedWeek + offset)));
    }
  });
}

document.querySelectorAll('[data-izzi-layout="standard"]').forEach(panel => {
  if (panel.dataset.hoverReady) return;
  const groups = [...panel.querySelectorAll('.izzi-line-series')];
  if (!groups.length) return;
  const weekly = panel.closest('[data-annual-year], [data-sample-weeks]');
  panel.dataset.hoverReady = 'true';
  if (weekly) {
    bindAnnualGraph(weekly, panel, groups);
    return;
  }
  const saved = new Map(groups.map(group => {
    const texts = [...group.querySelectorAll('.series-label text')];
    const lines = [...group.querySelectorAll('polyline')];
    const markers = [...group.querySelectorAll('circle, path, rect, polygon, line')];
    return [group, {texts, lines, markers,
      sizes: texts.map(t => parseFloat(getComputedStyle(t).fontSize)),
      styles: [...texts, ...lines, ...markers].map(el => [el, el.getAttribute('style')])}];
  }));
  let active = null;
  function restore() {
    saved.forEach(data => data.styles.forEach(([el, style]) => {
      if (style === null) el.removeAttribute('style'); else el.setAttribute('style', style);
    }));
    active = null;
    delete panel.dataset.activeSeries;
  }
  function select(group) {
    restore();
    saved.forEach(data => {
      data.lines.forEach(el => { el.style.stroke = 'rgba(128, 128, 128, 0.2)'; });
      data.markers.forEach(el => { el.style.fillOpacity = '0'; });
    });
    if (!group) return;
    active = group;
    panel.dataset.activeSeries = group.dataset.series;
    const data = saved.get(group);
    data.texts.forEach((el, i) => {
      el.style.fontSize = `${data.sizes[i] * 1.5}px`; el.style.fill = 'black';
    });
    data.lines.forEach(el => { el.style.stroke = 'red'; });
    data.markers.forEach(el => {
      el.style.fillOpacity = '1'; el.style.fill = 'red'; el.style.stroke = 'red';
    });
  }
  function atLabel(group, x, y) {
    return saved.get(group).texts.some(el => {
      const r = el.getBoundingClientRect();
      return x >= r.left - 5 && x <= r.right + 5 && y >= r.top - 5 && y <= r.bottom + 5;
    });
  }
  function nearLine(group, x, y) {
    return saved.get(group).lines.some(line => {
      const matrix = line.getScreenCTM();
      if (!matrix) return false;
      const points = Array.from(line.points, p => new DOMPoint(p.x, p.y).matrixTransform(matrix));
      return points.slice(1).some((b, i) => {
        const a = points[i], dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (y-a.y)*dy) / (dx*dx+dy*dy || 1)));
        return Math.hypot(x-a.x-t*dx, y-a.y-t*dy) <= 15;
      });
    });
  }
  panel.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') select(null); });
  panel.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    if (active && (atLabel(active, e.clientX, e.clientY) || nearLine(active, e.clientX, e.clientY))) return;
    select(groups.find(g => atLabel(g, e.clientX, e.clientY)) || null);
  });
  panel.addEventListener('pointerleave', restore);
  panel.addEventListener('focusin', e => {
    const group = e.target.closest('.izzi-line-series');
    if (group && saved.has(group)) select(group);
  });
  panel.addEventListener('focusout', e => { if (!panel.contains(e.relatedTarget)) restore(); });
  panel.addEventListener('click', e => {
    const group = e.target.closest('.izzi-line-series');
    if (group && saved.has(group)) select(group);
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') restore();
    else if (e.key === 'Enter' || e.key === ' ') {
      const group = e.target.closest('.izzi-line-series');
      if (group && saved.has(group)) { e.preventDefault(); select(group); }
    }
  });
});
