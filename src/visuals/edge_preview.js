import {EDIT_TYPES} from "./edit_bars.js";
import {fitSvgText} from "./svg_text.js";

export function createEdgePreview(status) {
    const states = new Map();
    const edgeDefinitions = new Map();
    let activeVertex;
    let activeEdits = [];

    function register(id, graph, thumbnail, statusText, textWidth) {
        const positions = new Map();
        const vertices = thumbnail.selectAll("circle.vertex");
        vertices.each(node => positions.set(node.data._id, node));
        const incident = new Map();
        for (const [edgeId, edge] of graph.edges) {
            edgeDefinitions.set(edgeId, edge);
            const {start, end} = edge;
            for (const vertex of [start, end]) {
                if (!incident.has(vertex)) incident.set(vertex, []);
                incident.get(vertex).push(edgeId);
            }
        }
        const layer = thumbnail.append("g").attr("class", "neighbor-preview").attr("aria-hidden", "true");
        states.set(id, {graph, vertices, positions, incident, layer, statusText, textWidth});
    }

    function update(vertex, previews) {
        const edits = previews.filter(preview => preview.edges.size);
        const vertexChanged = vertex !== activeVertex;
        if (!vertexChanged && edits.length === activeEdits.length && edits.every((edit, i) => edit === activeEdits[i])) return;
        activeVertex = vertex;
        activeEdits = edits;
        const selectedEdges = new Map();
        for (const edit of edits) {
            for (const [id, types] of edit.edges) {
                if (!selectedEdges.has(id)) selectedEdges.set(id, new Set());
                for (const type of types) selectedEdges.get(id).add(type);
            }
        }
        const announcements = [];
        for (const [id, {graph, vertices, positions, incident, layer, statusText, textWidth}] of states) {
            const edges = new Map();
            const neighbors = (incident.get(vertex) ?? []).map(edgeId => {
                edges.set(edgeId, new Set());
                const {start, end} = graph.edges.get(edgeId);
                return positions.get(start === vertex ? end : start);
            });
            if (vertexChanged) {
                const neighborNodes = new Set(neighbors);
                vertices.classed("is-neighbor-endpoint", node => node.data._id === vertex || neighborNodes.has(node));
            }
            const missing = [];
            for (const [edgeId, types] of selectedEdges) {
                if (graph.edges.has(edgeId)) {
                    edges.set(edgeId, types);
                } else {
                    const {start, end} = edgeDefinitions.get(edgeId);
                    const absentNodes = [start, end].filter(nodeId => !positions.has(nodeId));
                    missing.push({id: edgeId, start, end, absentNodes});
                }
            }
            drawEdges(layer, graph, positions, edges, vertex, neighbors);
            const note = showMissingEdges(statusText, textWidth, missing);
            if (note) announcements.push(`${id}, ${note}.`);
            if (positions.has(vertex)) {
                const names = neighbors.map(node => node.data.name).join(", ");
                const count = `${neighbors.length} ${neighbors.length === 1 ? "direkte Verbindung" : "direkte Verbindungen"}`;
                announcements.push(`${id}, ${count}${names ? `: ${names}` : ""}.`);
            }
        }
        status.text(announcements.join(" "));
    }

    function reset() {
        states.clear();
        edgeDefinitions.clear();
        activeVertex = undefined;
        activeEdits = [];
        status.text("");
    }

    return {register, update, reset};
}

function showMissingEdges(text, width, missing) {
    if (!missing.length) {
        if (text.attr("aria-label")) text.attr("aria-label", null).text("");
        return "";
    }
    const nodes = [...new Set(missing.flatMap(edge => edge.absentNodes))];
    const edgesLabel = missing.length === 1 ? `Kante ${missing[0].id} fehlt` : `${missing.length} Kanten fehlen`;
    const parts = [edgesLabel];
    if (nodes.length) parts.push(nodes.length === 1 ? `Endknoten ${nodes[0]} fehlt` : `${nodes.length} Endknoten fehlen`);
    const summary = parts.join(" · ");
    const description = missing.map(({id, start, end, absentNodes}) => {
        const nodeInfo = absentNodes.length ? ` · fehlende Endknoten ${absentNodes.join(", ")}` : "";
        return `Kante ${id} (${start} – ${end}) fehlt${nodeInfo}`;
    }).join(". ");
    if (text.attr("aria-label") !== description) {
        fitSvgText(text, summary, width);
        text.attr("aria-label", description).append("title").text(description);
    }
    return summary;
}

function drawEdges(layer, graph, positions, edges, vertex, neighbors) {
    const links = [];
    for (const [id, operations] of edges) {
        const {start, end} = graph.edges.get(id);
        const source = positions.get(start);
        const target = positions.get(end);
        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const distance = Math.hypot(dx, dy);
        const x = dx / distance;
        const y = dy / distance;
        const neighbor = start === vertex ? end : end === vertex ? start : null;
        const types = operations.size ? [...operations] : [null];
        // For a selected edge, leave a visible stroke even when the packed circles almost touch.
        const inset = operations.size ? Math.min(1, Math.max(0, distance - 12) / (source.r + target.r)) : 1;
        for (const [index, type] of types.entries()) {
            links.push({id, neighbor, type, index, count: types.length,
                x1: source.x + x * source.r * inset, y1: source.y + y * source.r * inset,
                x2: target.x - x * target.r * inset, y2: target.y - y * target.r * inset});
        }
    }
    links.sort((a, b) => Number(a.neighbor !== null) - Number(b.neighbor !== null));
    layer.classed("has-neighbor-focus", neighbors.length > 0);
    layer.selectAll("line").data(links).join("line")
        .attr("data-edge-id", link => link.id)
        .attr("data-neighbor-id", link => link.neighbor)
        .attr("data-edge-operation", link => link.type)
        .style("stroke", ({type}) => EDIT_TYPES[type]?.color ?? null)
        .attr("stroke-dasharray", ({count}) => count > 1 ? `3 ${3 * (count - 1)}` : null)
        .attr("stroke-dashoffset", ({count, index}) => count > 1 ? index * 3 : null)
        .attr("x1", link => link.x1).attr("y1", link => link.y1)
        .attr("x2", link => link.x2).attr("y2", link => link.y2);
    layer.selectAll("circle").data(neighbors).join("circle")
        .attr("cx", target => target.x).attr("cy", target => target.y)
        .attr("r", target => target.r + 0.65);
}
