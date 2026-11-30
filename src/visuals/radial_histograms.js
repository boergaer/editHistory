import {EDIT_TYPES} from "./edit_bars.js";
import {fitSvgText} from "./svg_text.js";
import {filterKey, histogramRange, MULTIPLE_HISTOGRAM_COLOR} from "./histogram_filters.js";

export const HISTOGRAM_BASE_RADIUS = 96;
export const HISTOGRAM_BAR_HEIGHT = 31;
const BASE = HISTOGRAM_BASE_RADIUS;
const HEIGHT = HISTOGRAM_BAR_HEIGHT;
const KEY_RADIUS = BASE + HEIGHT + 9;
const LEADER_RADIUS = KEY_RADIUS + 9;
const LABEL_X = LEADER_RADIUS + 14;
const KEY_LINE_HEIGHT = 13;
let nextRangeId = 0;

function keyedBins(bins, sweep) {
    return bins.length <= 8 && sweep * KEY_RADIUS / bins.length >= 18;
}

function labelHeight(attributes) {
    if (!attributes.length) return 0;
    const sweep = 2 * Math.PI / attributes.length;
    return 22 + Math.max(KEY_LINE_HEIGHT, ...attributes.map(attribute =>
        keyedBins(attribute.bins, sweep) ? attribute.bins.length * classLineHeight(attribute) : KEY_LINE_HEIGHT));
}

function classLineHeight(attribute) {
    const longRange = attribute.numeric && attribute.bins.some((bin, index) =>
        bin.low !== bin.high && histogramRange(attribute, bin, index).length > 16);
    return longRange ? 2 * KEY_LINE_HEIGHT : KEY_LINE_HEIGHT;
}

function drawClassLine(row, value, align, width, exact, y = 0) {
    const label = row.append("text").attr("class", "histogram-domain").attr("text-anchor", align).attr("y", y);
    if (!exact) {
        fitSvgText(label, value, width);
        return;
    }
    if (label.text(value).node().getComputedTextLength() > width) {
        label.attr("textLength", width).attr("lengthAdjust", "spacingAndGlyphs");
    }
}

export function histogramHalfHeight(attributes) {
    return Math.max(KEY_RADIUS + 9, Math.ceil(attributes.length / 2) * labelHeight(attributes) / 2);
}

function sectorLabels(attributes, sweep, spacing) {
    const count = attributes.length;
    const bound = histogramHalfHeight(attributes) - spacing / 2;
    const labels = Array.from({length: count}, (_, index) => {
        const angle = (index + 0.5) * sweep;
        const x = LEADER_RADIUS * Math.sin(angle);
        const y = -LEADER_RADIUS * Math.cos(angle);
        return {x, y, side: index < count / 2 ? 1 : -1};
    });
    for (const side of [-1, 1]) {
        const column = labels.filter(label => label.side === side).sort((a, b) => a.y - b.y);
        let previous = -bound - spacing;
        column.forEach((label, index) => {
            const latestY = bound - (column.length - 1 - index) * spacing;
            label.labelY = Math.min(latestY, Math.max(label.y, previous + spacing));
            previous = label.labelY;
        });
    }
    return labels;
}

export function drawRadialHistograms(container, model, state, cardWidth,
    bindSelection, bindAttribute, openFilter, openOverlap) {
    const {attributes, byState, maxima} = model;
    if (!attributes.length) return;
    const sweep = 2 * Math.PI / attributes.length;
    const counts = byState.get(state);
    const arc = d3.arc();
    const labelWidth = cardWidth / 2 - LABEL_X - 8;
    const spacing = labelHeight(attributes);
    const labels = sectorLabels(attributes, sweep, spacing);
    const group = container.append("g").attr("class", "radial-histograms")
        .attr("role", "group").attr("aria-label", "Verteilung der Knotenattribute");

    attributes.forEach((attribute, index) => {
        const {name, numeric, min, max, bins} = attribute;
        const {buckets, missing} = counts[index];
        const maximum = maxima[index];
        const start = index * sweep;
        const gap = Math.min(0.06, sweep / 8);
        const binSweep = (sweep - 2 * gap) / bins.length;
        const hasKeys = keyedBins(bins, sweep);
        const range = (bin, binIndex) => histogramRange(attribute, bin, binIndex);
        const section = group.append("g").attr("class", "histogram-sector")
            .attr("data-attribute", name).attr("data-index", index).attr("data-missing", missing)
            .attr("data-maximum", maximum);
        const domain = numeric
            ? min === max ? attribute.numberLabels.get(min) : `${attribute.numberLabels.get(min)}–${attribute.numberLabels.get(max)}`
            : `${bins.length} ${bins.length === 1 ? "Kategorie" : "Kategorien"}`;
        section.append("title").text(`${name} · ${domain} · Häufigkeit 0–${maximum} · ${missing} ohne Wert`);

        const marks = section.selectAll(".histogram-bin").data(bins).join("g")
            .attr("class", "histogram-bin")
            .attr("data-count", (_, bin) => buckets[bin].length)
            .attr("data-low", bin => bin.low ?? null).attr("data-high", bin => bin.high ?? null)
            .attr("data-category", bin => numeric ? null : JSON.stringify(bin.value));
        const overlapTriggers = section.append("g");
        marks.each(function (bin, binIndex) {
            const count = buckets[binIndex].length;
            const startAngle = start + gap + binIndex * binSweep;
            const space = Math.min(0.028, binSweep / 6);
            const shape = {innerRadius: BASE, startAngle: startAngle + space / 2,
                endAngle: startAngle + binSweep - space / 2};
            const radius = BASE + HEIGHT * count / maximum;
            const mark = d3.select(this);
            mark.append("path").attr("class", "histogram-baseline")
                .attr("d", arc({...shape, outerRadius: BASE + 1.6}));
            if (count) mark.append("path").attr("class", "histogram-bar").attr("data-radius", radius)
                .attr("d", arc({...shape, outerRadius: radius}));

            const description = `${name} · ${range(bin, binIndex)} · ${count} Knoten`;
            mark.attr("role", "img").attr("aria-label", description)
                .append("title").text(description);
            if (hasKeys) {
                const middle = startAngle + binSweep / 2;
                const point = [KEY_RADIUS * Math.sin(middle), -KEY_RADIUS * Math.cos(middle)];
                mark.append("text").attr("class", "histogram-bin-key").attr("aria-hidden", "true")
                    .attr("x", point[0]).attr("y", point[1]).attr("text-anchor", "middle")
                    .attr("dominant-baseline", "central").attr("display", "none").text(binIndex + 1);
            }
            if (!count) return;
            const overlay = mark.append("path").attr("class", "histogram-selection")
                .attr("data-selected", 0).attr("aria-hidden", "true");
            const editLayer = mark.append("g").attr("class", "histogram-edit-overlay").attr("aria-hidden", "true");
            const filterLayer = mark.append("g").attr("class", "histogram-filter-matches").attr("aria-hidden", "true");
            const trigger = overlapTriggers.append("path").attr("class", "histogram-overlap-trigger").attr("data-export-omit", "")
                .attr("data-bin", binIndex).attr("role", "button").attr("tabindex", 0)
                .attr("aria-expanded", "false").attr("display", "none");
            trigger.append("title");
            let combinations = [];
            const showOverlap = () => {
                if (combinations.length) openOverlap(trigger.node(), {
                    state, attribute: name, range: range(bin, binIndex), count, combinations,
                });
            };
            trigger.on("click", showOverlap).on("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (!event.repeat) showOverlap();
            });
            bindSelection(mark, buckets[binIndex], description, (selected, highlighted, edits, filtered = []) => {
                const selectedRadius = BASE + (radius - BASE) * selected / count;
                mark.classed("is-highlighted", highlighted);
                overlay.attr("d", selected ? arc({...shape, outerRadius: selectedRadius}) : null)
                    .attr("data-selected", selected).attr("data-radius", selected ? selectedRadius : null);
                let inner = BASE;
                const segments = Object.entries(edits ?? {}).filter(([, value]) => value > 0).map(([type, value]) => {
                    const outer = inner + (radius - BASE) * value / count;
                    const segment = {type, innerRadius: inner, outerRadius: outer};
                    inner = outer;
                    return segment;
                });
                editLayer.selectAll("path").data(segments).join("path")
                    .attr("data-edit-operation", d => d.type)
                    .attr("data-inner-radius", d => d.innerRadius).attr("data-outer-radius", d => d.outerRadius)
                    .attr("fill", d => EDIT_TYPES[d.type].color).attr("d", segment => arc({...shape, ...segment}));

                combinations = filtered.filter(item => item.group.filters.length > 1);
                const multiple = d3.sum(combinations, item => item.count);
                const singles = filtered.filter(item => item.group.filters.length === 1);
                const stack = singles
                    .map(({group, count}) => ({key: group.key, count, color: group.filters[0].color}));
                if (multiple) stack.push({key: "overlap", count: multiple, color: MULTIPLE_HISTOGRAM_COLOR});
                let filterRadius = BASE;
                const filterShape = selected || segments.length
                    ? {...shape, startAngle: (shape.startAngle + shape.endAngle) / 2}
                    : shape;
                filterLayer.selectAll("path").data(stack, item => item.key).join("path")
                    .attr("data-filtered", item => item.count)
                    .attr("data-overlap", item => item.key === "overlap" ? "" : null)
                    .attr("fill", item => item.color)
                    .attr("d", item => {
                        const innerRadius = filterRadius;
                        filterRadius += (radius - BASE) * item.count / count;
                        return arc({...filterShape, innerRadius, outerRadius: filterRadius});
                    });
                const overlapShape = filterLayer.node().querySelector("[data-overlap]")?.getAttribute("d") ?? null;
                trigger.attr("d", overlapShape).attr("display", multiple ? null : "none");
                const detailLabel = `Filterkombinationen · ${name} ${range(bin, binIndex)} · ${multiple} Mehrfachtreffer`;
                trigger.attr("aria-label", detailLabel).select("title").text(detailLabel);
                const parts = singles.map(({group, count}) => `${group.filters[0].name}: ${count}`);
                if (multiple) parts.push(`${multiple} Mehrfachtreffer`);
                const label = parts.length ? `${description} · ${parts.join(" · ")}` : description;
                mark.attr("aria-label", label).select("title").text(label);
            }, name, binIndex);
        });

        const {x, y, side, labelY} = labels[index];
        const lineHeight = classLineHeight(attribute);
        const labelTop = labelY - (hasKeys ? bins.length * lineHeight : KEY_LINE_HEIGHT) / 2;
        section.append("path").attr("class", "histogram-leader").attr("aria-hidden", "true")
            .attr("d", `M${x},${y}H${side * LEADER_RADIUS}L${side * (LABEL_X - 15)},${labelTop - 5}`);
        const filter = section.append("g")
            .attr("transform", `translate(${side * (LABEL_X - 7)},${labelTop - 6})`);
        bindAttribute(filter, name);
        filter.append("rect").attr("class", "histogram-filter-target").attr("data-export-omit", "")
            .attr("x", -7).attr("y", -8).attr("width", 14).attr("height", 16).attr("rx", 3);
        filter.append("path").attr("class", "histogram-filter-icon").attr("d", "M-4,-4H4L1,0V4L-1,3V0Z");
        filter.append("title").text(`Detailplot filtern · ${name}`);

        const control = section.append("g").attr("transform", `translate(${side * LABEL_X},${labelTop})`);
        const align = side > 0 ? "start" : "end";
        const textX = side * 12;
        const nameText = control.append("text").attr("class", "histogram-label").attr("text-anchor", align)
            .attr("x", textX).attr("y", -2);
        fitSvgText(nameText, name, labelWidth - 14);
        control.append("title").text(name);
        const summary = control.append("text").attr("class", "histogram-domain").attr("text-anchor", align)
            .attr("x", textX).attr("y", 12);
        fitSvgText(summary, domain, labelWidth - 14);
        if (!hasKeys) return;

        const id = `histogram-ranges-${++nextRangeId}`;
        const ranges = section.append("g").attr("id", id).attr("class", "histogram-ranges")
            .attr("transform", `translate(${side * LABEL_X + textX},${labelTop})`);
        bins.forEach((bin, binIndex) => {
            const value = `${binIndex + 1} · ${range(bin, binIndex)}`;
            const description = `Filter anlegen · ${name} · ${range(bin, binIndex)}`;
            const row = ranges.append("g").attr("class", "histogram-save-filter")
                .attr("role", "button").attr("tabindex", 0).attr("aria-label", description)
                .attr("transform", `translate(0,${12 + binIndex * lineHeight})`);
            row.append("title").text(description);
            row.append("rect").attr("class", "histogram-filter-target").attr("data-export-omit", "")
                .attr("x", side > 0 ? -10 : 14 - labelWidth).attr("y", -10)
                .attr("width", labelWidth - 4).attr("height", lineHeight).attr("rx", 2);
            row.append("path").attr("class", "histogram-save-icon").attr("data-export-omit", "").attr("aria-hidden", "true")
                .attr("transform", `translate(${-side * 6},-3)`).attr("d", "M-2.5,0H2.5M0,-2.5V2.5");
            const lines = lineHeight > KEY_LINE_HEIGHT ? value.split("; ") : [value];
            drawClassLine(row, lines[0] + (lines.length > 1 ? ";" : ""), align, labelWidth - 14, numeric);
            if (lines.length > 1) {
                drawClassLine(row, lines[1], align, labelWidth - 14, numeric, KEY_LINE_HEIGHT);
            }
            const edit = () => openFilter(filterKey(name, binIndex));
            row.on("click", edit).on("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (!event.repeat) edit();
            });
        });
        ranges.attr("display", "none");
        control.attr("class", "histogram-label-control").attr("role", "button").attr("tabindex", 0)
            .attr("aria-label", `Werteklassen · ${name}`).attr("aria-controls", id)
            .attr("aria-expanded", "false");
        control.insert("rect", "text").attr("class", "histogram-filter-target").attr("data-export-omit", "")
            .attr("x", side > 0 ? 0 : -labelWidth).attr("y", -16).attr("width", labelWidth)
            .attr("height", 17).attr("rx", 4);
        const caret = control.append("path").attr("class", "histogram-disclosure-icon")
            .attr("transform", `translate(${side * 5},-6)`).attr("d", "M-2,-3L2,0L-2,3Z");
        function toggleRanges() {
            const expanded = control.attr("aria-expanded") === "true";
            control.attr("aria-expanded", String(!expanded));
            ranges.attr("display", expanded ? "none" : null);
            marks.select(".histogram-bin-key").attr("display", expanded ? "none" : null);
            summary.attr("display", expanded ? null : "none");
            caret.attr("d", expanded ? "M-2,-3L2,0L-2,3Z" : "M-3,-2H3L0,2Z");
        }
        control.on("click", toggleRanges).on("keydown", event => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            if (!event.repeat) toggleRanges();
        });
    });
}
