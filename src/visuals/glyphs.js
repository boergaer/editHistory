import {Coloring} from "./coloring.js";
import {EDIT_TYPES} from "./edit_bars.js";

export class Glyphs {
    static drawBubbleChart = (container, data, width, height, max_core) => {
        const svg = container.append("svg")
            .attr("class", "football-structure")
            .attr("viewBox", `0 0 ${width} ${height}`)
            .attr("role", "img")
            .attr("aria-label", "k-Core-Hierarchie als verschachtelte Kreise");

        Glyphs.drawPackedCircles(svg, data, width, height, max_core);
    };

    static drawPackedCircles = (container, data, width, height, max_core, bindSelection, filterFill) => {
        const root = d3.hierarchy(data)
            .sum(d => d.value ?? 0)
            .sort((a, b) => b.value - a.value);
        d3.pack().size([width, height]).padding(3)(root);

        const circles = container.selectAll("circle")
            .data(root.descendants().slice(1))
            .join("circle")
            .attr("class", d => d.children ? "core" : "vertex")
            .attr("data-core", d => d.data._core)
            .attr("data-vertex-id", d => d.data._id ?? null)
            .attr("cx", d => d.x)
            .attr("cy", d => d.y)
            .attr("r", d => d.r)
            .attr("fill", d => Coloring.color(d.data._core, max_core));

        circles.append("title")
            .text(d => d.children
                ? `Schale ${d.data._core}`
                : `${d.data.name} · Kernzahl ${d.data._core}`);

        if (!bindSelection) return;
        circles.each(function (node) {
            const mark = d3.select(this);
            const {data} = node;
            // Children that are cores belong to higher shells.
            const ids = shellMembers(node);
            if (node.children) {
                bindSelection(mark, ids, `Schale ${data._core} · ${ids.length} Knoten`);
            } else {
                if (data._core > 0) {
                    container.insert("circle", () => this).attr("class", "vertex-frame-backing")
                        .attr("cx", node.x).attr("cy", node.y).attr("r", node.r).attr("aria-hidden", "true");
                }
                const fill = mark.attr("fill");
                const title = `${data.name} · Kernzahl ${data._core}`;
                const outline = container.append("g").attr("class", "edit-vertex-outline")
                    .attr("data-edit-vertex", data._id).attr("aria-hidden", "true")
                    .attr("transform", `translate(${node.x},${node.y})`);
                const band = Math.min(0.65, node.r * 0.24);
                const arc = d3.arc().innerRadius(node.r - band).outerRadius(node.r);
                bindSelection(mark, ids, title, (count, highlighted, edits, filtered = []) => {
                    mark.classed("is-selected", count > 0).classed("is-highlighted", highlighted);
                    const group = filtered[0]?.group;
                    const label = group ? `${title} · Filter: ${group.filters.map(filter => filter.name).join(", ")}` : title;
                    mark.classed("is-filter-match", Boolean(group))
                        .classed("is-filter-overflow", (group?.filters.length ?? 0) > 3)
                        .attr("data-filter-count", group?.filters.length ?? null)
                        .attr("fill", group ? filterFill(group) : fill).attr("aria-label", label);
                    mark.select("title").text(label);
                    const types = edits ? Object.keys(edits).filter(type => edits[type] > 0) : [];
                    mark.classed("is-edit-marked", types.length > 0);
                    const step = 2 * Math.PI / types.length;
                    const gap = types.length > 1 ? 0.12 : 0;
                    outline.selectAll("path").data(types).join("path")
                        .attr("data-edit-operation", type => type).attr("fill", type => EDIT_TYPES[type].color)
                        .attr("d", (_, i) => arc({startAngle: i * step + gap, endAngle: (i + 1) * step - gap}));
                });
            }
        });
    };
}

export function shellMembers(node) {
    if (!node.children) return [node.data._id];
    return node.children.filter(child => !child.children).map(child => child.data._id);
}
