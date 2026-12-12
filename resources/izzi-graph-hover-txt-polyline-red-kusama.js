/* Kusama title picker for the annual Izzi line graph. The chart owns the
 * selected series and week. This extension groups nearby final observations. */
(() => {
  'use strict';

  const source = new URL(document.currentScript.src);
  function asset(name) {
    const url = new URL(name, source);
    url.search = source.search;
    return url.href;
  }

  let renderer;
  function loadRenderer() {
    if (!renderer) {
      renderer = new Promise((resolve, reject) => {
        const loader = document.createElement('script');
        loader.src = asset('izzi-visualization.js');
        loader.onload = resolve;
        loader.onerror = () => { loader.remove(); reject(new Error('Could not load Izzi')); };
        document.head.append(loader);
      }).then(() => window.createIzziVisualization({locateFile: asset}))
        .then(module => module.cwrap('render', 'string', ['string']))
        .catch(error => { renderer = undefined; throw error; });
    }
    return renderer;
  }

  function containsPoint(rect, point) {
    return point && point.x >= rect.left && point.x <= rect.right &&
      point.y >= rect.top && point.y <= rect.bottom;
  }

  function endpointCenter(dot) {
    const matrix = dot.getScreenCTM();
    return matrix && new DOMPoint(dot.cx.baseVal.value, dot.cy.baseVal.value).matrixTransform(matrix);
  }

  // Keep the Wasm ring at its native size wherever all its targets fit. Near a
  // viewport edge, use the visible arc, adding rings for crowded corners.
  function viewportSlots(count, radius, hit, origin, frame) {
    const turn = 2 * Math.PI;
    function slot(r, angle) {
      return {r, angle, x: origin.x + r * Math.cos(angle), y: origin.y + r * Math.sin(angle)};
    }
    function fits(p) {
      return p.x - hit >= frame.left && p.x + hit <= frame.right &&
        p.y - hit >= frame.top && p.y + hit <= frame.bottom;
    }
    const usual = Array.from({length: count}, (_, i) => slot(radius, turn * i / count));
    if (usual.every(fits)) return usual;
    const inward = Math.atan2(frame.top + frame.height / 2 - origin.y,
                              frame.left + frame.width / 2 - origin.x);
    const step = 2 * hit + 4;
    const slots = [];
    for (let r = radius; r <= Math.hypot(frame.width, frame.height) && slots.length < count; r += step) {
      const n = Math.max(2, Math.floor(Math.PI / Math.asin(Math.min(1, step / (2 * r)))));
      const arc = Array.from({length: n}, (_, i) => slot(r, inward + turn * i / n)).filter(fits);
      const used = Math.min(count - slots.length, arc.length);
      for (let i = 0; i < used; ++i) slots.push(arc[Math.floor(i * arc.length / used)]);
    }
    return slots.length === count ? slots : usual;
  }

  function positionAtContact(svg, box, origin) {
    const frame = box.getBoundingClientRect();
    svg.setAttribute('viewBox', [frame.left - origin.x, frame.top - origin.y, frame.width, frame.height].join(' '));
    const ring = svg.querySelector(':scope > circle');
    const leaves = [...svg.querySelectorAll('[role="button"]')];
    const radius = ring.r.baseVal.value;
    const hit = leaves[0].querySelector('circle').r.baseVal.value;
    const slots = viewportSlots(leaves.length, radius, hit, origin, frame);
    const rings = new Set([radius]);
    for (const [i, leaf] of leaves.entries()) {
      const {r, angle, x, y} = slots[i];
      if (!rings.has(r)) {
        const next = ring.cloneNode(false);
        next.setAttribute('r', r);
        ring.after(next);
        rings.add(r);
      }
      const side = Math.cos(angle) < -1e-8 ? -1 : 1;
      const title = leaf.querySelector('text');
      const gap = Math.abs(title.x.baseVal[0].value) - radius;
      function room(direction) {
        const vx = Math.cos(direction), vy = Math.sin(direction);
        const across = vx > 0 ? frame.right - x : x - frame.left;
        const down = vy > 0 ? frame.bottom - y : y - frame.top;
        return Math.min(vx ? across / Math.abs(vx) : Infinity, vy ? down / Math.abs(vy) : Infinity);
      }
      // Turn a long edge title toward open space without laying it back across the hub.
      const needed = gap + title.getComputedTextLength() + 4;
      let direction = angle, space = room(angle);
      for (let step = 1; space < needed && step <= 6; ++step) {
        for (const offset of [step, -step]) {
          const candidate = angle + offset * Math.PI / 12;
          const available = room(candidate);
          if (available > space) { direction = candidate; space = available; }
          if (space >= needed) break;
        }
      }
      const rotation = angle - (side < 0 ? Math.PI : 0);
      leaf.setAttribute('transform', 'rotate(' + rotation * 180 / Math.PI + ')');
      for (const circle of leaf.querySelectorAll('circle')) circle.setAttribute('cx', side * r);
      const local = direction - rotation;
      const tx = side * r + gap * Math.cos(local), ty = gap * Math.sin(local);
      const leftward = Math.cos(direction) < -1e-8;
      title.setAttribute('x', tx);
      title.setAttribute('y', ty);
      title.setAttribute('text-anchor', leftward ? 'end' : 'start');
      title.setAttribute('transform', 'rotate(' + ((local - (leftward ? Math.PI : 0)) * 180 / Math.PI) + ' ' + tx + ' ' + ty + ')');
    }
    return slots;
  }

  let nextOrbitId = 0;
  window.izziKusamaPicker = function (figure, groups, choose, restore) {
    const plot = figure.querySelector('.annual-results-plot');
    const version = figure.dataset.kusamaPicker === 'v2' ? 'v2' : 'v1';
    const centered = version === 'v2';
    const endpoints = new Map();
    for (const group of groups) {
      // The annual chart emits the measured weekly points in chronological order.
      const points = group.querySelectorAll('circle.weekly-point');
      const dot = points[points.length - 1];
      if (dot) endpoints.set(group, {dot, text: group.querySelector('.series-label text')});
    }
    const box = document.createElement('div');
    box.className = 'kusama-orbit';
    box.hidden = true;
    box.dataset.kusamaVersion = version;
    box.id = 'izzi-kusama-orbit-' + ++nextOrbitId;
    (centered ? document.body : figure).append(box);

    let current, held, pointer, isolated;
    function close() {
      if (centered && current) {
        current.group.removeAttribute('aria-controls');
        current.group.removeAttribute('aria-expanded');
      }
      current = undefined;
      box.hidden = true;
      box.replaceChildren();
    }

    function inOrbit() {
      if (!current || !pointer) return false;
      if (containsPoint(current.anchor, pointer)) return true;
      if (box.hidden) return false;
      if (!centered) return containsPoint(box.getBoundingClientRect(), pointer);
      if (box.contains(document.elementFromPoint(pointer.x, pointer.y))) return true;
      // Empty space between the hub and a leaf is traversable without
      // intercepting clicks on the surrounding page.
      const dx = pointer.x - current.origin.x, dy = pointer.y - current.origin.y;
      return current.slots.some(({angle, r}) => {
        const along = Math.max(0, Math.min(r, dx * Math.cos(angle) + dy * Math.sin(angle)));
        return Math.hypot(dx - along * Math.cos(angle), dy - along * Math.sin(angle)) <= 13;
      });
    }

    function dismissOutside() {
      if (current && !inOrbit() && !box.contains(document.activeElement) &&
          !(current.focus && document.activeElement === current.group)) {
        close();
        restore();
      }
    }

    // Capture movement across the SVG/HTML boundary before chart hit testing.
    const surface = centered ? document : figure;
    surface.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || (centered && !current && !held)) return;
      pointer = {x: event.clientX, y: event.clientY};
      if (held && !held.some(rect => containsPoint(rect, pointer))) {
        held = undefined;
        restore();
      }
      dismissOutside();
    }, true);
    surface.addEventListener('pointerleave', event => {
      // Lifting a finger ends the pointer stream. Keep a tapped orbit open
      // for the second tap on a leaf.
      if (event.pointerType === 'touch') return;
      if (held) restore();
      pointer = held = undefined;
      dismissOutside();
    });
    document.addEventListener('pointerdown', event => {
      if ((!centered && event.pointerType !== 'touch') || (!current && !held)) return;
      if (current) current.openingTap = false;
      pointer = {x: event.clientX, y: event.clientY};
      held = undefined;
      if (current && !inOrbit()) { close(); restore(); }
    }, true);
    function leaveFocus(event) {
      if (!box.contains(event.relatedTarget)) queueMicrotask(dismissOutside);
    }
    figure.addEventListener('focusout', leaveFocus);
    if (centered) box.addEventListener('focusout', leaveFocus);

    function position(svg, anchor) {
      const ink = svg.getBBox();
      const padding = 10;
      const width = Math.ceil(ink.width) + 2 * padding;
      const height = Math.ceil(ink.height) + 2 * padding;
      svg.setAttribute('viewBox', [ink.x-padding, ink.y-padding, width, height].join(' '));
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);
      const frame = figure.getBoundingClientRect();
      const bounds = plot.getBoundingClientRect();
      const left = Math.max(0, bounds.left), right = Math.min(innerWidth, bounds.right);
      const top = Math.max(0, bounds.top), bottom = Math.min(innerHeight, bounds.bottom);
      const above = anchor.top - top, below = bottom - anchor.bottom;
      const available = Math.max(above, below, 72);
      const w = Math.max(1, Math.min(width + 18, right - left));
      const h = Math.max(1, Math.min(height + 18, available, bottom - top));
      const x = Math.max(left, Math.min((anchor.left + anchor.right - w) / 2, right - w));
      const y = Math.max(top, Math.min(above >= below ? anchor.top-h+1 : anchor.bottom-1, bottom-h));
      Object.assign(box.style, {width: w+'px', height: h+'px', left: (x-frame.left)+'px', top: (y-frame.top)+'px'});
      // Start at the ring even when long outer titles require scrolling.
      box.scrollLeft = -ink.x + padding - box.clientWidth / 2;
      box.scrollTop = -ink.y + padding - box.clientHeight / 2;
    }

    function focusLeaf(leaf = box.querySelector('[aria-pressed="true"]')) {
      if (!leaf) return;
      leaf.focus({preventScroll: true});
      if (centered) return;
      const dot = leaf.querySelector('circle').getBoundingClientRect();
      const bounds = box.getBoundingClientRect();
      if (dot.left < bounds.left || dot.right > bounds.left + box.clientWidth)
        box.scrollLeft += (dot.left + dot.right) / 2 - bounds.left - box.clientWidth / 2;
      if (dot.top < bounds.top || dot.bottom > bounds.top + box.clientHeight)
        box.scrollTop += (dot.top + dot.bottom) / 2 - bounds.top - box.clientHeight / 2;
    }

    async function draw(cluster) {
      try {
        const render = await loadRenderer();
        if (current !== cluster) return;
        const members = [...cluster.members].map(([key, item]) => [key, item.label]);
        const markup = render(JSON.stringify({kind: 'kusama-picker', members}));
        const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
        if (svg.localName !== 'svg') throw new Error('Invalid Kusama SVG');
        const key = cluster.group.dataset.collectionKey;
        for (const leaf of svg.querySelectorAll('[data-collection-key]')) {
          leaf.setAttribute('aria-pressed', String(leaf.dataset.collectionKey === key));
        }
        box.replaceChildren(document.adoptNode(svg));
        box.hidden = false;
        if (centered) {
          cluster.slots = positionAtContact(svg, box, cluster.origin);
          cluster.group.setAttribute('aria-expanded', 'true');
        } else position(svg, cluster.anchor);
        if (cluster.focus) focusLeaf();
      } catch (error) {
        if (current !== cluster) return;
        held = [cluster.anchor];
        close();
        console.warn('Kusama title picker:', error);
      }
    }

    function open(group, event, focus = false, triggerTitle) {
      if (current) {
        if (focus) {
          current.focus = true;
          if (!box.hidden) focusLeaf();
        }
        return true;
      }
      const active = endpoints.get(group);
      if (!active || isolated === group) return false;
      if (event) pointer = {x: event.clientX, y: event.clientY};
      else if (centered) {
        pointer = undefined;
        active.dot.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      }
      const title = centered ? triggerTitle : active.text?.getBoundingClientRect();
      const anchor = title?.width && (!event || containsPoint(title, pointer))
        ? title : active.dot.getBoundingClientRect();
      if (event && !containsPoint(anchor, pointer)) return false;

      const center = endpointCenter(active.dot);
      if (!center) return false;
      const members = new Map();
      for (const [candidate, {dot, text}] of endpoints) {
        const point = candidate === group ? center : endpointCenter(dot);
        if (!point || Math.hypot(point.x - center.x, point.y - center.y) > 10) continue;
        const key = candidate.dataset.collectionKey;
        members.set(key, {
          label: text?.textContent.trim() || candidate.dataset.series || key,
          week: Number(dot.dataset.week),
          rect: text?.getBoundingClientRect() ?? dot.getBoundingClientRect()
        });
      }
      if (members.size < 2) { isolated = group; return false; }
      held = undefined;
      current = {group, anchor, members, focus, origin: event ? pointer : center, center,
        openingTap: centered && event?.type === 'pointerup' && event.pointerType === 'touch'};
      if (centered) {
        group.setAttribute('aria-controls', box.id);
        group.setAttribute('aria-expanded', 'false');
      }
      draw(current);
      return true;
    }

    function holdCluster(at) {
      held = [current.anchor, ...Array.from(current.members.values(), member => member.rect)];
      // Ignore pointer jitter directly under the leaf as it disappears.
      if (at) held.push(new DOMRect(at.x - 3, at.y - 3, 6, 6));
    }

    function activate(event) {
      const leaf = event.target.closest('[data-collection-key]');
      const key = leaf?.dataset.collectionKey;
      const item = current?.members.get(key);
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      // A browser can retarget the opening tap's compatibility click to a
      // newly painted leaf. Selection begins with the next press.
      if (event.type === 'click' && current.openingTap) return;
      holdCluster(event.type === 'click' ? {x: event.clientX, y: event.clientY} : pointer);
      close();
      choose(key, item.week);
    }
    // Hiding the tapped title can send its compatibility mousedown to the
    // plot background. Keep the opening series active until a leaf is chosen.
    function keepOpeningTapFocus(event) {
      if (current?.openingTap) event.preventDefault();
    }
    box.addEventListener('mousedown', keepOpeningTapFocus);
    if (centered) plot.addEventListener('mousedown', keepOpeningTapFocus);
    box.addEventListener('click', activate);
    box.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') activate(event);
      if (event.key === 'Tab') {
        const leaves = [...box.querySelectorAll('[role="button"]')];
        const next = leaves[leaves.indexOf(event.target) + (event.shiftKey ? -1 : 1)];
        if (next) { event.preventDefault(); focusLeaf(next); }
        else if (centered) reset();
      }
    });

    function reset(hold = false) {
      const returnTo = box.contains(document.activeElement) && current?.group;
      if (hold && current) holdCluster(pointer);
      if (!hold) held = undefined;
      isolated = undefined;
      close();
      if (returnTo) returnTo.focus({preventScroll: true});
    }
    function layoutChanged(event) {
      if (centered && current && event.type === 'scroll') {
        const point = endpointCenter(endpoints.get(current.group).dot);
        // Keyboard opening may just have scrolled the final dot into view.
        if (point && Math.hypot(point.x - current.center.x, point.y - current.center.y) < 0.01) return;
      }
      const wasOpen = Boolean(current);
      reset();
      if (wasOpen) restore();
    }
    plot.addEventListener('scroll', layoutChanged, {passive: true});
    window.addEventListener('resize', layoutChanged);
    window.addEventListener('scroll', layoutChanged, {passive: true});
    document.fonts?.addEventListener('loadingdone', layoutChanged);
    return {version, open, reset, holds: () => Boolean(current || held), contains: node => box.contains(node)};
  };
})();
