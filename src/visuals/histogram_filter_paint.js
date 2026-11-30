import {MANY_FILTERS_COLOR} from "./histogram_filters.js";

let nextPatternId = 0;

export function createHistogramFilterPaint(svg) {
    const definitions = svg.append("defs").attr("class", "histogram-filter-paints");
    const patterns = new WeakMap();

    return function fillFor(group) {
        if (group.filters.length === 1) return group.filters[0].color;
        if (group.filters.length > 3) return MANY_FILTERS_COLOR;
        if (patterns.has(group)) return patterns.get(group);

        const id = `filter-overlap-${++nextPatternId}`;
        definitions.append("pattern").attr("id", id)
            .attr("patternUnits", "objectBoundingBox").attr("patternContentUnits", "objectBoundingBox")
            .attr("width", 1).attr("height", 1)
            .selectAll("rect").data(group.filters.slice(0, 2)).join("rect")
            .attr("x", (_, index) => index / 2).attr("width", 0.5).attr("height", 1)
            .attr("fill", filter => filter.color);
        const fill = `url(#${id})`;
        patterns.set(group, fill);
        return fill;
    };
}
