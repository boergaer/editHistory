const MARGIN = 8;
const GAP = 10;
const SIDE_GAP = 3;
const MAX_HEIGHT = 420;
const MIN_HEIGHT = 98;
const MIN_WIDTH = 128;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function positionAttributeDetails(stage, details) {
    const {left, top} = stage.getBoundingClientRect();
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const box = element => {
        const rect = element.getBoundingClientRect();
        return {
            left: rect.left - left - stage.clientLeft,
            right: rect.right - left - stage.clientLeft,
            top: rect.top - top - stage.clientTop,
            bottom: rect.bottom - top - stage.clientTop,
        };
    };
    const obstacles = Array.from(stage.querySelectorAll(".history-card"), box);

    for (const detail of details) {
        const edge = box(detail.edge.querySelector(".history-card"));
        const onScreen = edge.right > 0 && edge.left < width && edge.bottom > 0 && edge.top < height;
        const placement = onScreen && placeAboveOrBelow(edge, width, height, obstacles);
        detail.panel.style("visibility", placement ? null : "hidden");
        detail.line.style("visibility", placement ? null : "hidden");
        if (!placement) continue;

        const {x, w, top, bottom, above} = placement;
        const room = bottom - top;
        detail.panel.style("width", `${w}px`).style("max-height", `${room}px`)
            .classed("is-compact", room < 210);
        const headerHeight = detail.panel.select("header").node().offsetHeight;
        const controlsHeight = detail.controls.node().offsetHeight;
        detail.panel.style("--plot-height", `${Math.max(44, room - headerHeight - controlsHeight - 55)}px`);
        const h = detail.panel.node().offsetHeight;
        const y = above ? bottom - h : top;
        detail.panel.style("left", `${x}px`).style("top", `${y}px`);
        obstacles.push({left: x, right: x + w, top: y, bottom: y + h});
        const linkX = clamp((edge.left + edge.right) / 2, x, x + w);
        detail.line.attr("x1", linkX).attr("x2", linkX)
            .attr("y1", above ? edge.top : edge.bottom).attr("y2", above ? y + h : y);
    }
}

function placeAboveOrBelow(edge, width, height, obstacles) {
    const center = (edge.left + edge.right) / 2;
    const widths = new Set([460, 390, 330, 280, 235, 180, Math.floor(edge.right - edge.left), MIN_WIDTH]
        .map(value => clamp(value, MIN_WIDTH, Math.max(MIN_WIDTH, width - 2 * MARGIN))));
    let best;
    for (const w of widths) {
        if (w > width - 2 * MARGIN) continue;
        const starts = new Set([center - w / 2, edge.left, edge.right - w]
            .map(value => clamp(value, MARGIN, width - w - MARGIN)));
        for (const x of starts) {
            if (x >= edge.right || x + w <= edge.left) continue;
            const blocked = obstacles.filter(rect => rect.left < x + w + SIDE_GAP && rect.right > x - SIDE_GAP);
            const slots = freeVerticalSlots(blocked, height);
            for (const [start, end] of slots) {
                for (const above of [true, false]) {
                    const y0 = above ? start : Math.max(start, edge.bottom + GAP);
                    const y1 = above ? Math.min(end, edge.top - GAP) : end;
                    const h = Math.min(MAX_HEIGHT, Math.floor(y1 - y0));
                    if (h < MIN_HEIGHT) continue;
                    const top = above ? Math.max(y0, y1 - h) : y0;
                    const bottom = above ? y1 : Math.min(y1, y0 + h);
                    const distance = above ? edge.top - bottom : top - edge.bottom;
                    const score = Math.min(1, w / 390) * Math.min(1, h / 220) * 100 -
                        distance / 4 - Math.abs(x + w / 2 - center) / 16;
                    if (!best || score > best.score) best = {x, w, top, bottom, above, score};
                }
            }
        }
    }
    return best;
}

function freeVerticalSlots(blocked, height) {
    const slots = [];
    let start = MARGIN;
    for (const rect of blocked.sort((a, b) => a.top - b.top)) {
        const end = Math.min(rect.top - GAP, height - MARGIN);
        if (end > start) slots.push([start, end]);
        start = Math.max(start, rect.bottom + GAP);
    }
    if (start < height - MARGIN) slots.push([start, height - MARGIN]);
    return slots;
}
