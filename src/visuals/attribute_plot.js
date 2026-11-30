import {EDIT_TYPES} from "./edit_bars.js";
import {categoryLabel} from "./histograms.js";
import {positionAttributeDetails} from "./attribute_detail_layout.js";

let nextDetailId = 0;

export function createAttributePlot(container, viewport) {
    const connector = viewport.append("svg").attr("class", "attribute-connector").attr("aria-hidden", "true");
    const details = new Map();
    const attributeButtons = new Map();
    let nodeAttributes = new Set();
    let latest;
    const observer = new ResizeObserver(position);

    function position() {
        if (details.size) positionAttributeDetails(viewport.node(), [...details.values()]);
    }

    function close(detail, restoreFocus = true) {
        details.delete(detail.trigger);
        observer.unobserve(detail.panel.node());
        if (!details.size) observer.disconnect();
        detail.trigger.setAttribute("aria-expanded", "false");
        detail.trigger.removeAttribute("aria-controls");
        detail.panel.remove();
        detail.line.remove();
        detail.onToggle?.(false);
        if (latest === detail) latest = [...details.values()].at(-1);
        position();
        if (restoreFocus) detail.trigger.focus({preventScroll: true});
    }

    function render(detail) {
        const {kind, names, controls, select, series, output, from, to, expandedLists} = detail;
        const chosen = detail.attributes ?? nodeAttributes;
        const options = [{label: "Alle Attribute", attributes: []},
            ...names.map(name => ({label: name, attributes: [name]}))];
        let selectedIndex = chosen.size ? options.findIndex(option => option.attributes.length === chosen.size &&
            option.attributes.every(name => chosen.has(name))) : 0;
        if (selectedIndex === -1) {
            options.push({label: [...chosen].sort().join(", "), summary: true});
            selectedIndex = options.length - 1;
        }
        detail.options = options;
        controls.property("hidden", names.length === 1 && !options[selectedIndex].summary);
        select.selectAll("option").data(options).join("option")
            .property("disabled", option => Boolean(option.summary))
            .text(option => option.label);
        select.property("selectedIndex", selectedIndex);

        const matching = series.filter(entry => !chosen.size || chosen.has(entry.target.attribute));
        detail.onToggle?.(true, chosen);
        output.selectChildren().remove();
        if (!matching.length) {
            output.append("p").attr("role", "status").text("Für die ausgewählten Attribute gibt es hier keine Änderungen.");
            return;
        }

        const numeric = matching.filter(entry => entry.numeric);
        if (numeric.length) {
            const values = numeric.flatMap(entry => entry.values);
            const lower = Math.min(0, d3.min(values));
            const upper = Math.max(0, d3.max(values));
            const scale = d3.scaleLinear().domain([lower, upper === lower ? lower + 1 : upper]);
            drawChart(output, numeric, from.time, to.time, scale, "Numerische Werte", expandedLists);
        }
        for (const entry of matching.filter(entry => !entry.numeric)) {
            const scale = d3.scalePoint().domain([...new Set(entry.values)]);
            drawChart(output, [entry], from.time, to.time, scale, seriesName(entry), expandedLists);
        }
    }

    function setNodeAttributes(attributes) {
        nodeAttributes = attributes;
        for (const [name, buttons] of attributeButtons) {
            for (const button of buttons) button.attr("aria-pressed", String(attributes.has(name)));
        }
        for (const detail of details.values()) {
            if (detail.kind === "node") {
                detail.attributes = undefined;
                render(detail);
            }
        }
        position();
    }

    function bindAttribute(button, name) {
        if (!attributeButtons.has(name)) attributeButtons.set(name, []);
        attributeButtons.get(name).push(button);
        const toggle = () => {
            const attributes = new Set(nodeAttributes);
            if (!attributes.delete(name)) attributes.add(name);
            setNodeAttributes(attributes);
        };
        button.attr("class", "histogram-attribute-filter").attr("role", "button").attr("tabindex", 0)
            .attr("aria-label", `Detailplot filtern · ${name}`)
            .attr("aria-pressed", String(nodeAttributes.has(name))).on("click", toggle)
            .on("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (!event.repeat) toggle();
            });
    }

    container.on("keydown.detail", event => {
        if (event.key !== "Escape") return;
        const detail = details.get(event.target) ??
            [...details.values()].find(({panel}) => panel.node().contains(event.target)) ?? latest;
        if (!detail) return;
        event.preventDefault();
        close(detail);
    });

    function open(from, to, allSeries, kind, type, trigger, onToggle) {
        if (details.has(trigger)) {
            close(details.get(trigger));
            return;
        }
        const series = allSeries.filter(entry => type === undefined || entry.types.includes(type));
        if (!series.length) return;
        const id = `attribute-detail-${++nextDetailId}`;
        const panel = viewport.append("section").attr("class", "attribute-detail")
            .attr("id", id).attr("aria-labelledby", `${id}-title`);
        const header = panel.append("header");
        const kindLabel = kind === "node" ? "Knotenattribute" : "Kantenattribute";
        const typeLabel = type === undefined ? "" : ` · ${EDIT_TYPES[type].label}`;
        const names = [...new Set(series.map(entry => entry.target.attribute))].sort();
        const attributeLabel = names.length === 1 ? ` · ${names[0]}` : "";
        const heading = header.append("h2").attr("id", `${id}-title`).attr("tabindex", -1);
        heading.append("span").text(`${from.id} → ${to.id}`);
        heading.append("small").text(` ${kindLabel}${typeLabel}${attributeLabel}`);
        const closeButton = header.append("button").attr("type", "button").text("Schließen");
        const controls = panel.append("div").attr("class", "attribute-controls");
        const select = controls.append("label").text("Attribut ").append("select");
        const output = panel.append("div").attr("class", "attribute-detail-plots");
        const detail = {
            from, to, kind, series, trigger, names, panel, controls, select, output, onToggle,
            edge: trigger.closest(".transition-bars"), line: connector.append("line"),
            attributes: kind === "edge" ? new Set() : undefined, expandedLists: new Set(),
        };
        details.set(trigger, detail);
        latest = detail;
        trigger.setAttribute("aria-expanded", "true");
        trigger.setAttribute("aria-controls", id);
        closeButton.on("click", () => close(detail));
        select.on("change", function () {
            const option = detail.options[this.selectedIndex];
            if (!option?.attributes) return;
            const attributes = new Set(option.attributes);
            const openNodePlots = [...details.values()].filter(candidate => candidate.kind === "node");
            if (kind === "node" && openNodePlots.length === 1) setNodeAttributes(attributes);
            else {
                detail.attributes = attributes;
                render(detail);
                position();
            }
        });
        render(detail);
        position();
        observer.observe(viewport.node());
        observer.observe(panel.node());
        heading.node().focus({preventScroll: true});
    }

    function resetBindings() {
        for (const detail of details.values()) close(detail, false);
        attributeButtons.clear();
    }

    return {open, bindAttribute, resetBindings, position};
}

function seriesName({target}) {
    return `${target.id} · ${target.attribute}`;
}

function drawChart(output, series, start, end, y, title, expandedLists) {
    const width = 450;
    const height = y.ticks ? 130 : Math.max(115, y.domain().length * 27 + 55);
    const left = y.ticks ? 62 : 120;
    const right = width - 23;
    const top = 13;
    const bottom = height - 40;
    // Opposite finite bounds can have an infinite difference. Halving keeps it finite.
    const timeDivisor = Number.isFinite(end - start) ? 1 : 2;
    const timeScale = d3.scaleLinear([start / timeDivisor, end / timeDivisor], [left, right]);
    const x = time => timeScale(time / timeDivisor);
    y.range([bottom - 5, top + 5]);
    if (y.padding) y.padding(0.5);

    const figure = output.append("figure").attr("class", "attribute-chart");
    figure.append("figcaption").text(title);
    const viewport = figure.append("div").attr("class", "attribute-chart-viewport");
    const svg = viewport.append("svg").attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img").attr("aria-label", `${title} über Zeit ${start} bis ${end}`)
        .attr("preserveAspectRatio", "none")
        .attr("data-time-start", start).attr("data-time-end", end);
    const innerTicks = timeScale.ticks(4).filter(tick => timeScale(tick) - left >= 30 && right - timeScale(tick) >= 30);
    const ticks = [...new Set([start / timeDivisor, ...innerTicks, end / timeDivisor])];
    svg.append("g").attr("class", "time-axis").attr("transform", `translate(0,${bottom})`)
        .call(d3.axisBottom(timeScale).tickValues(ticks).tickFormat(tick => String(tick * timeDivisor)));
    const axis = d3.axisLeft(y).tickSize(left - right);
    if (y.ticks) axis.ticks(4);
    else axis.tickFormat(value => categoryLabel(value));
    svg.append("g").attr("class", "attribute-grid").attr("transform", `translate(${left},0)`)
        .call(axis).selectAll("text").attr("x", -8).attr("text-anchor", "end");
    svg.append("text").attr("x", (left + right) / 2).attr("y", height - 4).attr("text-anchor", "middle").text("Zeit");
    const line = d3.line().x(([time]) => x(time)).y(([, value]) => y(value));

    const groups = svg.selectAll(".attribute-series").data(series).join("g")
        .attr("class", "attribute-series").attr("data-entity", entry => entry.target.id)
        .attr("data-attribute", entry => entry.target.attribute)
        .attr("data-mode", entry => entry.continuous ? "continuous" : "discrete");
    groups.append("title").text(seriesName);
    groups.selectAll("path.trace").data(entry => entry.pieces).join("path").attr("class", "trace")
        .attr("data-operation", piece => piece.type)
        .attr("data-points", piece => JSON.stringify(piece.points))
        .attr("stroke", piece => EDIT_TYPES[piece.type].color).attr("d", piece => line(piece.points));
    groups.selectAll("circle").data(entry => entry.markers).join("circle")
        .attr("data-time", point => point.time).attr("data-operation", point => point.type)
        .attr("cx", point => x(point.time)).attr("cy", point => y(point.value))
        .attr("r", point => point.boundary ? 4.5 : 3.2)
        .attr("fill", point => (point.originalType ?? point.type) === "delete" ? "#fff" : EDIT_TYPES[point.type].color)
        .attr("stroke", point => (point.originalType ?? point.type) === "delete" ? EDIT_TYPES[point.type].color : "#24392e")
        .append("title").text(point =>
            `Zeit ${point.time} · ${EDIT_TYPES[point.originalType ?? point.type].label} · ${categoryLabel(point.value)}`);
    const disclosure = figure.append("details").property("open", expandedLists.has(title))
        .on("toggle", function () {
            if (this.open) expandedLists.add(title);
            else expandedLists.delete(title);
        });
    disclosure.append("summary").text(`Einzelwerte (${series.length})`);
    const labels = disclosure.append("ul").attr("class", "attribute-series-labels");
    labels.selectAll("li").data(series).join("li")
        .text(entry => `${seriesName(entry)} · ${entry.continuous ? "kontinuierlich erfasst" : "diskret"}`);
}
