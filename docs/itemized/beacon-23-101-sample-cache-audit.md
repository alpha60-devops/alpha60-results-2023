---
layout: default
title: "beacon-23-101 Sample Cache Audit"
author: "Benjamin De Kosnik <bkoz@gnu.org>"
description: "Cache coverage and visualization audit for one media object."
---

# beacon-23-101 sample cache audit

## 1. Media object

| Field | Value |
| --- | --- |
| Media object | Beacon 23 |
| Collection key | `beacon-23-101` |
| imdb_id | [tt9174724](https://www.imdb.com/title/tt9174724/) |
| wikipedia_url | [Beacon 23](https://en.wikipedia.org/wiki/Beacon_23) |
| Sample dates | 2023-11-12-to-2024-02-24 |
| Sample days | 105 |
| BTIH count | 159 |
| Unique BTIH count | 146 |
| Downloaders total | 7,440,997 |
| Uploaders total | 469,316 |
| Data version | `2026-08-05` |
| IP geolocation version | `6:1777968300` |

## 2. Coverage report

- Generated: 2026-08-31T06:28:23Z
- Sample archive directory: `/run/media/bkoz/gold/src/alpha60-samples-raw.gold/beacon-23-101.xz`
- Hour directories: 2476
- Other unparsable sample files: 0
- Hourly discontinuities: 2 (27 missing hours)
- Missing days: 0

Zero-length files are sampler-failure evidence: a sampler killed
before writing the file, or a sampling host whose disk filled
before the write completed. Caching proceeded past every file
listed here.

<details style="margin-bottom: 1rem;">
<summary>Zero-length sample files (1)</summary>
<ul>
<li><code>/run/media/bkoz/gold/src/alpha60-samples-raw.gold/beacon-23-101.xz/2023-12-17-at-11-03.tar.xz</code></li>
</ul>
</details>

### Sample archive discontinuities

- hourly gap: last `2023-12-28 23:03`, resumed `2023-12-29 02:03` — missing 2 hour(s)
- hourly gap: last `2024-02-16 19:03`, resumed `2024-02-17 21:03` — missing 25 hour(s)

## 3. File sizes histogram *median[lowest, highest]*

![Beacon 23 collection size histogram](figures/beacon-23-101-cumulative-detail-btiha-itemized-by-bytes.svg)

## 4. Graphs

### Downloads by week cumulative (normalized start)

<script type="text/javascript" crossorigin="anonymous" id="graph-hover"
	src="../../resources/izzi-graph-hover-txt-polyline-red.js">
</script>

<div class="media-object-audit-week-graph" style="max-width: 100%;">
{% include_relative figures/beacon-23-101-downloads-by-week-beacon-23-101-week.svg %}
</div>
<style>
.media-object-audit-week-graph svg {
  display: block;
  width: 100%;
  height: auto;
}
</style>

### Downloads by day, Saturday and Sunday in gray

![beacon-23-101 downloads by day](figures/beacon-23-101-downloads-by-day-day.svg)

## 5. Cumulative Maps

<script defer type="text/javascript" crossorigin="anonymous" id="geojson-map"
        src="../../resources/izzi-map-leaflet-geojson-v7.8.js"></script>

<!-- https://raw.githubusercontent.com/alpha60-devops/alpha60-results-2023/refs/heads/main/data/ -->

### <a href="https://raw.githubusercontent.com/alpha60-devops/alpha60-results-2023/refs/heads/main/data/geojson.cumulative/beacon-23-101-cumulative-aggregate.geojson.gz" data-map-title="Beacon 23 — beacon-23-101" onclick="leaflet_map_open_window(this.href, this.dataset.mapTitle); return false;" class="table-link" aria-label="Open Beacon 23 (beacon-23-101) cumulative data map in new window" title="Opens interactive map for Beacon 23 (beacon-23-101) data">Swarm Detail</a>

### Geographic Regions

| Africa | Americas | Asia | Europe | Oceania | Unknown |
| --- | --- | --- | --- | --- | --- |
| 2.22 | 23.15 | 19.19 | 50.91 | 1.32 | 0.54 |

### Network infrastructure

[![Beacon 23 cumulative map](figures/beacon-23-101-carto.png)](figures/beacon-23-101-carto-4k.webp){:target="_blank" rel="noopener"}

### Resolution >= 1080p

[![Cumulative >= 1080p](figures/beacon-23-101-data-ge-1080p.webp)](figures/beacon-23-101-data-ge-1080p-4k.webp){:target="_blank" rel="noopener"}

### Resolution < 1080p

[![Cumulative < 1080p](figures/beacon-23-101-data-lt-1080p.webp)](figures/beacon-23-101-data-lt-1080p-4k.webp){:target="_blank" rel="noopener"}
