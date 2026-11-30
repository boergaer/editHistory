export const EDIT_TYPES = {
    insert: {label: "Eingefügt", color: "#11ee44", light: "#e1fae8"},
    delete: {label: "Gelöscht", color: "#ee1144", light: "#fce1e8"},
    update: {label: "Aktualisiert", color: "#dddd22", light: "#f7f7db"},
};
const UNCHANGED = "#fafafa";
const MIN_EDGE_TARGET_WIDTH = 20;
export const BAR_WIDTH = 246;
export const BAR_HEIGHT = 182;

export function drawEditBars(chart, summary, openAttributes, bindPreview) {
    const left = 100;
    const right = BAR_WIDTH - 24;
    chart.append("rect").attr("class", "history-card")
        .attr("width", BAR_WIDTH).attr("height", BAR_HEIGHT).attr("rx", 9);
    chart.append("line").attr("class", "transition-axis")
        .attr("x2", BAR_WIDTH).attr("y1", BAR_HEIGHT / 2).attr("y2", BAR_HEIGHT / 2);

    drawPair("nodes", "Knoten", "Knotenattribute", 25, 34, 56);
    drawPair("edges", "Kanten", "Kantenattribute", 161, 103, 124);

    function drawPair(key, name, attributeName, scaleY, structureY, attributeY) {
        const {max, structure, attributes} = summary[key];
        const x = d3.scaleLinear([0, max || 1], [left, right]);
        const axis = chart.append("g").attr("class", "edit-scale")
            .attr("data-scale", key).attr("data-max", max)
            .attr("transform", `translate(0,${scaleY})`);
        const ticks = max === 0 ? [0] : max <= 4 ? d3.range(max + 1) : [0, max];
        const tick = axis.selectAll("g").data(ticks).join("g").attr("transform", value => `translate(${x(value)},0)`);
        tick.append("line").attr("y1", -2).attr("y2", 2);
        tick.append("text").attr("y", key === "nodes" ? -6 : 13).text(value => value);
        axis.append("line").attr("x1", left).attr("x2", x(max));

        const structureBar = chart.append("g").attr("data-bar", `${key}-structure`);
        const structureChanges = structure.insert || structure.delete;
        const edgeControls = key === "edges" && structureChanges;
        const structureAll = edgeControls ? edgeAction(structureBar, "all", 5, structureY - 4, BAR_WIDTH - 10, 18) : structureBar;
        const structureLabel = label(structureAll, name, structureY + 6);
        if (structureChanges) {
            bindPreview(focusable(edgeControls ? structureAll : structureLabel, `${name} · alle Strukturänderungen`),
                key, "structure", undefined, key === "edges");
        }
        track(structureAll, structureY, 10, UNCHANGED);
        let offset = 0;
        for (const type of ["insert", "delete", "unchanged"]) {
            const count = structure[type];
            if (!count) continue;
            let group = structureAll;
            if (edgeControls && type !== "unchanged") {
                const width = x(offset + count) - x(offset);
                const targetWidth = Math.max(width, MIN_EDGE_TARGET_WIDTH);
                // If two tiny changes touch, grow the first target left and the second right.
                const start = type === "insert" && structure.delete ? x(offset + count) - targetWidth : x(offset);
                group = edgeAction(structureBar, type, start, structureY - 4, targetWidth, 18);
            }
            const rect = segment(group, type, count, offset, structureY, 10,
                EDIT_TYPES[type]?.color ?? UNCHANGED, x);
            if (structureChanges && (key !== "edges" || type !== "unchanged")) {
                const operation = type === "unchanged" ? undefined : type;
                const control = edgeControls ? group : rect;
                if (operation) focusable(control, `${name} · ${EDIT_TYPES[type].label}`);
                bindPreview(control, key, "structure", operation, key === "edges");
            }
            offset += count;
        }

        const attributeBar = chart.append("g").attr("data-bar", `${key}-attributes`);
        const kind = key === "nodes" ? "node" : "edge";
        const hasEdits = Object.values(attributes).some(Boolean);
        let attributeAll = attributeBar;
        if (hasEdits) {
            const trigger = attributeBar.append("g");
            hitBox(trigger, 5, attributeY - 3, kind === "edge" ? BAR_WIDTH - 10 : left - 10, 25);
            if (kind === "edge") {
                attributeAll = trigger.attr("data-edge-action", "all");
            }
            label(trigger, attributeName, attributeY + 10);
            const onToggle = bindPreview(trigger, key, "attributes");
            addDetailTrigger(trigger, `${attributeName} · alle Änderungen`, kind, undefined, onToggle);
        } else {
            label(attributeBar, attributeName, attributeY + 10);
        }
        Object.entries(EDIT_TYPES).forEach(([type, colors], index) => {
            const y = attributeY + 7 * index;
            const backdrop = track(attributeAll, y, 5, attributes[type] ? colors.light : UNCHANGED);
            if (hasEdits && kind === "node") bindPreview(backdrop, key, "attributes");
            if (!attributes[type]) return;
            const typeWidth = x(attributes[type]) - left;
            let trigger;
            if (kind === "edge") {
                trigger = edgeAction(attributeBar, type, left, y - 1, Math.max(typeWidth, MIN_EDGE_TARGET_WIDTH), 7);
                segment(trigger, type, attributes[type], 0, y, 5, colors.color, x);
            } else {
                segment(attributeBar, type, attributes[type], 0, y, 5, colors.color, x);
                trigger = attributeBar.append("g");
                hitBox(trigger, left, y - 1, typeWidth, 7);
            }
            trigger.select(".detail-hit").append("title").text(`${colors.label} · ${attributes[type]}`);
            const onToggle = bindPreview(trigger, key, "attributes", type);
            addDetailTrigger(trigger, `${attributeName} · ${colors.label} · ${attributes[type]}`, kind, type, onToggle);
        });
    }

    function hitBox(group, x, y, width, height) {
        group.append("rect").attr("class", "detail-hit").attr("data-export-omit", "")
            .attr("x", x).attr("y", y).attr("width", width).attr("height", height);
    }

    function edgeAction(bar, type, x, y, width, height) {
        const group = bar.append("g").attr("data-edge-action", type);
        hitBox(group, x, y, width, height);
        return group;
    }

    function label(group, text, y) {
        return group.append("text").attr("class", "bar-label").attr("x", 11).attr("y", y)
            .attr("dominant-baseline", "middle").text(text);
    }

    function track(group, y, height, fill) {
        return group.append("rect").attr("class", "edit-track")
            .attr("x", left).attr("y", y).attr("width", right - left).attr("height", height).attr("fill", fill);
    }

    function segment(group, type, count, offset, y, height, fill, x) {
        if (!count) return;
        const rect = group.append("rect").attr("data-segment", type).attr("data-count", count)
            .attr("x", x(offset)).attr("y", y).attr("width", x(offset + count) - x(offset))
            .attr("height", height).attr("fill", fill);
        rect.append("title").text(`${EDIT_TYPES[type]?.label ?? "Strukturell unverändert"} · ${count}`);
        return rect;
    }

    function focusable(mark, name) {
        return mark.attr("tabindex", 0).attr("role", "img").attr("aria-label", name);
    }

    function addDetailTrigger(trigger, name, kind, type, onToggle) {
        const open = element => openAttributes(kind, type, element, kind === "edge" ? onToggle : undefined);
        trigger.attr("class", "detail-trigger").attr("role", "button").attr("tabindex", 0)
            .attr("data-detail-kind", kind).attr("data-detail-type", type ?? "all")
            .attr("aria-label", `Verläufe öffnen · ${name}`)
            .attr("aria-expanded", "false")
            .on("click", function () { open(this); })
            .on("keydown", function (event) {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    if (!event.repeat) open(this);
                }
            });
    }
}

export function describeBars(summary) {
    const describe = counts => Object.entries(counts)
        .map(([type, count]) => `${EDIT_TYPES[type]?.label ?? "unverändert"} ${count}`).join(", ");
    const {nodes, edges} = summary;
    return `Knoten, Skala 0–${nodes.max}, ${describe(nodes.structure)}. Knotenattribute, ${describe(nodes.attributes)}. `
        + `Kanten, Skala 0–${edges.max}, ${describe(edges.structure)}. Kantenattribute, ${describe(edges.attributes)}.`;
}
