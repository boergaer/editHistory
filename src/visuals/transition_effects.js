const OPERATION_TYPES = ["insert", "delete", "update"];

export function analyzeTransition(from, to, operations) {
    const sections = {};
    for (const [key, kind, before, after] of [
        ["nodes", "node", from.vertices, to.vertices],
        ["edges", "edge", from.edges, to.edges],
    ]) {
        const ids = new Set([...before.keys(), ...after.keys()]);
        const structure = {insert: [], delete: [], unchanged: []};
        const attributes = Object.fromEntries(OPERATION_TYPES.map(type => [type, new Map()]));
        for (const id of ids) {
            const type = !before.has(id) ? "insert" : !after.has(id) ? "delete" : "unchanged";
            structure[type].push(id);
        }
        for (const {type, target} of operations) {
            if (target.kind !== kind || target.attribute === undefined || !ids.has(target.id)) continue;
            const changed = attributes[type];
            if (!changed.has(target.id)) changed.set(target.id, new Set());
            changed.get(target.id).add(target.attribute);
        }
        sections[key] = {before, after, max: ids.size, structure, attributes};
    }

    const summary = Object.fromEntries(Object.entries(sections).map(([key, {max, structure, attributes}]) => [
        key, {
            max,
            structure: Object.fromEntries(Object.entries(structure).map(([type, ids]) => [type, ids.length])),
            attributes: Object.fromEntries(OPERATION_TYPES.map(type => [type, attributes[type].size])),
        },
    ]));

    function preview(key, category, chosen, selectedAttributes) {
        const {before, after, structure, attributes} = sections[key];
        const marks = new Map();
        const edges = new Map();
        const showBins = category === "attributes";
        for (const type of chosen ? [chosen] : OPERATION_TYPES) {
            const changed = showBins ? attributes[type] : structure[type]?.map(id => [id, null]) ?? [];
            for (const [id, names] of changed) {
                if (showBins && selectedAttributes?.size && ![...names].some(name => selectedAttributes.has(name))) continue;
                const edge = key === "edges" ? before.get(id) ?? after.get(id) : null;
                if (edge) {
                    if (!edges.has(id)) edges.set(id, new Set());
                    edges.get(id).add(type);
                }
                for (const node of edge ? [edge.start, edge.end] : [id]) {
                    if (!marks.has(node)) marks.set(node, new Map());
                    marks.get(node).set(type, key === "edges" ? null : names);
                }
            }
        }
        return {marks, showBins, edges};
    }

    return {summary, preview};
}

export function editContributions(preview, members, attribute) {
    const totals = Object.fromEntries(OPERATION_TYPES.map(type => [type, 0]));
    if (!preview || (attribute !== undefined && !preview.showBins)) return totals;
    for (const id of members) {
        const matched = [...(preview.marks.get(id) ?? [])].filter(([, names]) =>
            attribute === undefined || names === null || names.has(attribute));
        for (const [type] of matched) totals[type] += 1 / matched.length;
    }
    return totals;
}
