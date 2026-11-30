import {BAR_HEIGHT, BAR_WIDTH, describeBars, drawEditBars, EDIT_TYPES} from "./edit_bars.js";
import {Glyphs} from "./glyphs.js";
import {createAttributePlot} from "./attribute_plot.js";
import {buildHistograms} from "./histograms.js";
import {drawRadialHistograms, histogramHalfHeight} from "./radial_histograms.js";
import {createVertexSelection} from "./vertex_selection.js";
import {analyzeTransition} from "./transition_effects.js";
import {aggregateAttributeSeries, attributeSeries} from "./attribute_series.js";
import {createHistoryComparison} from "./history_comparison.js";
import {downloadTree, exportTreePng, exportTreeSvg} from "./history_export.js";
import {createHistoryNavigation} from "./history_navigation.js";
import {fitSvgText} from "./svg_text.js";
import {createHistogramFilterControls} from "./histogram_filter_controls.js";
import {evaluateHistogramFilters} from "./histogram_filters.js";
import {createHistogramFilterPaint} from "./histogram_filter_paint.js";
import {createHistogramOverlapDetail} from "./histogram_overlap_detail.js";
import {createEdgePreview} from "./edge_preview.js";

const STATE_WIDTH = 536;
const THUMBNAIL_SIZE = 176;
const COLUMN_WIDTH = STATE_WIDTH + BAR_WIDTH + 30;
const MARGIN = 12;

export function drawHistory(container, history, structures, maxCore, filterKey) {
    const comparison = createHistoryComparison(history);
    const histograms = buildHistograms(history.vertices);
    const visibleAttributes = new Set(histograms.attributes.map(({name}) => name));
    const toolbar = container.append("div").attr("class", "history-comparison");
    const compare = toolbar.append("button").attr("type", "button").attr("data-comparison", "aggregate").text("Vergleichen");
    const undo = toolbar.append("button").attr("type", "button").attr("data-comparison", "undo").text("Rückgängig");
    const status = toolbar.append("span").attr("role", "status");
    const edgeToggle = toolbar.append("button").attr("type", "button").attr("aria-pressed", "false")
        .text("Kanten beim Überfahren zeigen");
    const neighborStatus = container.append("p").attr("class", "neighbor-status").attr("role", "status");
    const edgePreview = createEdgePreview(neighborStatus);
    const selection = createVertexSelection(edgePreview);
    edgeToggle.on("click", () => {
        const enabled = edgeToggle.attr("aria-pressed") === "false";
        edgeToggle.attr("aria-pressed", String(enabled));
        selection.setNeighborPreview(enabled);
    });
    const formats = toolbar.append("div").attr("class", "history-export").attr("role", "group").attr("aria-label", "Baum exportieren");
    const exportButtons = formats.selectAll("button").data(["svg", "png"]).join("button")
        .attr("type", "button").attr("data-export", format => format)
        .text(format => `${format.toUpperCase()} exportieren`);
    const exportStatus = container.append("p").attr("class", "export-status").attr("role", "status").property("hidden", true);
    if (histograms.attributes.length) {
        const chooser = container.append("details").attr("class", "histogram-visibility");
        chooser.append("summary").text("Histogramme auswählen");
        const options = chooser.append("fieldset").attr("aria-label", "Angezeigte Knotenattribute");
        const labels = options.selectAll("label").data(histograms.attributes).join("label");
        labels.append("input").attr("type", "checkbox").attr("value", ({name}) => name).property("checked", true)
            .on("change", function (_, {name}) {
                if (this.checked) visibleAttributes.add(name);
                else visibleAttributes.delete(name);
                updateHistogramVisibility();
            });
        labels.append("span").text(({name}) => name);
    }
    const filters = createHistogramFilterControls(container, histograms, filterKey, updateFilters);
    const viewport = container.append("div").attr("class", "history-viewport")
        .attr("role", "region").attr("aria-label", "Historienbaum").attr("tabindex", 0);
    const attributePlot = createAttributePlot(container, viewport);
    const overlap = createHistogramOverlapDetail(viewport);
    const navigation = createHistoryNavigation(toolbar, viewport, () => {
        attributePlot.position();
        overlap.position();
    });

    exportButtons.on("click", async (_, format) => {
        exportStatus.property("hidden", true);
        exportButtons.property("disabled", true);
        try {
            const snapshot = exportTreeSvg(viewport.select(".history-tree").node(), filters.active());
            const blob = format === "png" ? await exportTreePng(snapshot) : snapshot.blob;
            downloadTree(blob, format);
        } catch (error) {
            exportStatus.property("hidden", false).text(`Export fehlgeschlagen. ${error.message}`);
        } finally {
            exportButtons.property("disabled", false);
        }
    });

    function updateSelection() {
        compare.property("disabled", !comparison.canCompare);
        undo.property("disabled", !comparison.canUndo);
        const count = comparison.selectedCount;
        status.text(`${count} ${count === 1 ? "Zustand" : "Zustände"} ausgewählt`);
        viewport.selectAll(".history-state").classed("is-compared", state => comparison.isSelected(state.id));
        viewport.selectAll(".state-select").attr("aria-pressed", state => String(comparison.isSelected(state.id)));
    }

    function toggle(id) {
        comparison.toggle(id);
        updateSelection();
    }

    function updateFilters(active) {
        overlap.close();
        const matches = active.length ? evaluateHistogramFilters(history, histograms, active) : new Map();
        viewport.select(".histogram-filter-paints").selectAll("pattern").remove();
        selection.setFilterMatches(matches);
        filters.showMatchLegends(!viewport.select("[data-overlap]").empty(),
            !viewport.select("circle.is-filter-overflow").empty());
        viewport.selectAll(".history-state").each(function ({id}) {
            const summary = d3.select(this).select(".state-filter-summary");
            if (summary.empty()) return;
            const result = matches.get(id);
            const labels = result ? active.map(filter => ({text: `${filter.name}: ${result.counts.get(filter.key)}`, color: filter.color})) : [];
            if (result?.multiple) labels.push({text: `${result.multiple} Mehrfachtreffer`});
            const label = labels.map(item => item.text).join(" · ");
            summary.select("title").text(label);
            const text = summary.select("text").text("");
            text.selectAll("tspan").data(labels).join("tspan").attr("fill", item => item.color ?? null)
                .text((item, index) => index ? ` · ${item.text}` : item.text);
            if (text.node().getComputedTextLength() > STATE_WIDTH - 24) fitSvgText(text, label, STATE_WIDTH - 24);
        });
    }

    function updateHistogramVisibility() {
        viewport.selectAll(".histogram-sector").attr("aria-hidden", function () {
            return visibleAttributes.has(this.dataset.attribute) ? null : "true";
        });
    }

    function render() {
        overlap.close();
        selection.resetBindings();
        attributePlot.resetBindings();
        viewport.select(".history-tree").remove();
        navigation(renderHistoryTree(viewport, history, comparison.view, structures, maxCore, histograms,
            selection, edgePreview, attributePlot, toggle, filters.open, overlap.open));
        updateHistogramVisibility();
        updateSelection();
        updateFilters(filters.active());
    }

    compare.on("click", () => {
        if (comparison.aggregate()) {
            render();
            undo.node().focus();
        }
    });
    undo.on("click", () => {
        if (comparison.undo()) {
            render();
            (comparison.canCompare ? compare : viewport).node().focus();
        }
    });
    viewport.on("click.comparison", event => {
        if (event.target.closest(".attribute-detail, .histogram-overlap-detail")) return;
        const state = event.target.closest(".history-state");
        if (!event.altKey && !(event.shiftKey && state)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.altKey) {
            if (comparison.alternate()) {
                render();
                viewport.node().focus();
            }
        } else {
            toggle(state.dataset.state);
        }
    }, {capture: true});
    render();

    const legend = container.append("ul").attr("class", "legend edit-legend").attr("aria-label", "Editieroperationen");
    const entries = legend.selectAll("li").data(Object.values(EDIT_TYPES)).join("li");
    entries.append("span").attr("class", "swatch").attr("aria-hidden", "true")
        .style("background-color", entry => entry.color);
    entries.append("span").text(entry => entry.label);
    return () => {
        overlap.close();
        attributePlot.resetBindings();
    };
}

function renderHistoryTree(viewport, original, history, structures, maxCore, histograms,
    selection, edgePreview, attributePlot, toggle, openFilter, openOverlap) {
    const halfHeight = histogramHalfHeight(histograms.attributes);
    const chartY = (histograms.attributes.length ? 75 : 54) + halfHeight;
    const stateHeight = chartY + halfHeight + 30;
    const children = new Map();
    const edges = history.edges;
    for (const {from, to} of edges.values()) {
        if (!children.has(from)) children.set(from, []);
        children.get(from).push(history.vertices.get(to));
    }
    const root = d3.hierarchy(history.vertices.get(history.root), state => children.get(state.id))
        .sort((a, b) => a.data.time - b.data.time || a.data.id.localeCompare(b.data.id));
    d3.tree().nodeSize([stateHeight + 14, COLUMN_WIDTH])(root);

    const nodes = root.descendants();
    const links = root.links();
    const [top, bottom] = d3.extent(nodes, node => node.x);
    const width = root.height * COLUMN_WIDTH + STATE_WIDTH + MARGIN * 2;
    const height = bottom - top + stateHeight + MARGIN * 2;
    const x = node => node.y + STATE_WIDTH / 2 + MARGIN;
    const y = node => node.x - top + stateHeight / 2 + MARGIN;

    const svg = viewport.append("svg").attr("class", "history-tree")
        .attr("viewBox", `0 0 ${width} ${height}`).attr("width", width).attr("height", height)
        .attr("role", "group").attr("aria-label", "Historienbaum mit Zuständen und Übergängen");
    const filterFill = createHistogramFilterPaint(svg);
    const scene = svg.append("g").attr("class", "history-scene");
    const layers = scene.append("g").attr("class", "history-links");

    for (const {source, target} of links) {
        const fromX = x(source) + STATE_WIDTH / 2;
        const toX = x(target) - STATE_WIDTH / 2;
        const forkX = fromX + 8;
        const from = source.data.id;
        const to = target.data.id;
        layers.append("path").attr("class", "history-link").attr("data-from", from).attr("data-to", to)
            .attr("data-aggregated", String(Boolean(edges.get(to).aggregated)))
            .attr("d", `M${fromX},${y(source)}H${forkX}V${y(target)}H${toX - 1}`);
        layers.append("path").attr("class", "history-arrow")
            .attr("d", `M${toX - 7},${y(target) - 4}L${toX - 1},${y(target)}L${toX - 7},${y(target) + 4}Z`);
    }

    for (const {source, target} of links) {
        const from = source.data.id;
        const to = target.data.id;
        const transition = edges.get(to);
        const {aggregated, operations} = transition;
        const {summary, preview} = analyzeTransition(source.data.graph, target.data.graph, aggregated ? transition.changes : operations);
        const label = aggregated ? " · verdichtet" : "";
        const chart = scene.append("g").attr("class", "transition-bars")
            .attr("data-from", from).attr("data-to", to)
            .attr("data-aggregated", String(Boolean(aggregated)))
            .attr("transform", `translate(${(x(source) + x(target) - BAR_WIDTH) / 2},${y(target) - BAR_HEIGHT / 2})`)
            .attr("role", "group").attr("aria-label", `${from} → ${to}${label}. ${describeBars(summary)}`);
        drawEditBars(chart, summary, (kind, type, trigger, onToggle) => {
            const series = aggregated ? aggregateAttributeSeries(original, transition, kind)
                : attributeSeries(source.data, target.data, operations, kind);
            attributePlot.open(source.data, target.data, series, kind, type, trigger, onToggle);
        },
        (element, key, category, type, selectable) => selection.bindEdit(element,
            attributes => preview(key, category, type, attributes), selectable));
    }

    for (const node of nodes) {
        const {id, time, graph} = node.data;
        const detail = `${graph.n} Knoten · ${graph.m} ${graph.m === 1 ? "Kante" : "Kanten"}`;
        const state = scene.append("g").datum(node.data).attr("class", "history-state")
            .attr("data-state", id).attr("data-time", time).attr("data-depth", node.depth)
            .attr("transform", `translate(${x(node) - STATE_WIDTH / 2},${y(node) - stateHeight / 2})`)
            .attr("role", "group").attr("aria-label", `${id}, Zeit ${time}, ${detail}`);
        state.append("rect").attr("class", "history-card")
            .attr("width", STATE_WIDTH).attr("height", stateHeight).attr("rx", 9);
        const selectState = state.append("g").attr("class", "state-select")
            .attr("role", "button").attr("tabindex", 0).attr("aria-label", `Zustand ${id} für Vergleich auswählen`)
            .on("click", () => toggle(id))
            .on("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                if (!event.repeat) toggle(id);
            });
        selectState.append("rect").attr("class", "state-select-hit").attr("data-export-omit", "")
            .attr("x", 7).attr("y", 6).attr("width", STATE_WIDTH - 14).attr("height", 25).attr("rx", 4);
        selectState.append("title").text(id);
        fitSvgText(selectState.append("text").attr("class", "state-name").attr("x", 12).attr("y", 24),
            id, STATE_WIDTH - 24);
        const metadata = `Zeit ${time} · ${detail}`;
        const metadataText = state.append("text").attr("class", "state-detail").attr("x", 12).attr("y", 43);
        fitSvgText(metadataText, metadata, STATE_WIDTH - 24);
        metadataText.append("title").text(metadata);
        if (histograms.attributes.length) {
            const summary = state.append("g").attr("class", "state-filter-summary");
            summary.append("title");
            summary.append("text").attr("x", 12).attr("y", 62);
        }
        const composite = state.append("g").attr("transform", `translate(${STATE_WIDTH / 2},${chartY})`);
        const thumbnail = composite.append("g").attr("class", "k-core-thumbnail").attr("transform",
            `translate(${-THUMBNAIL_SIZE / 2},${-THUMBNAIL_SIZE / 2})`);
        const bindSelection = (...args) => selection.bind(id, ...args);
        Glyphs.drawPackedCircles(thumbnail, structures.get(id), THUMBNAIL_SIZE, THUMBNAIL_SIZE, maxCore, bindSelection, filterFill);
        thumbnail.insert("circle", ":first-child").attr("class", "k-core-hit").attr("data-export-omit", "")
            .attr("cx", THUMBNAIL_SIZE / 2).attr("cy", THUMBNAIL_SIZE / 2).attr("r", THUMBNAIL_SIZE / 2)
            .attr("aria-hidden", "true");
        const edgeStatus = state.append("text").attr("class", "edge-preview-status").attr("data-export-omit", "")
            .attr("x", 12).attr("y", stateHeight - 10);
        edgePreview.register(id, graph, thumbnail, edgeStatus, STATE_WIDTH - 24);
        drawRadialHistograms(composite, histograms, id, STATE_WIDTH,
            bindSelection, attributePlot.bindAttribute, openFilter, openOverlap);
    }
    return svg;
}
