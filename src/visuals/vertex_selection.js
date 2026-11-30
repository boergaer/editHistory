import {editContributions} from "./transition_effects.js";

function combinedVertexPreview(previews) {
    if (previews.length < 2) return previews[0];
    const marks = new Map();
    for (const preview of previews) {
        for (const [id, operations] of preview.marks) {
            if (!marks.has(id)) marks.set(id, new Map());
            for (const type of operations.keys()) marks.get(id).set(type, null);
        }
    }
    return {marks};
}

export function createVertexSelection(edgePreview) {
    const directSelection = new Set();
    const selectedBins = new Map();
    let selected = new Set();
    const bindings = [];
    let pointer;
    let focused;
    let editPointer;
    let editFocus;
    let neighborPreview = false;
    let selectedEdit;
    const openEdgeDetails = new Map();

    function render() {
        const active = pointer ?? focused;
        const highlighted = active?.attribute === undefined ? active?.members : undefined;
        const activeEdit = editPointer ?? (pointer ? undefined : editFocus);
        const preview = openEdgeDetails.get(activeEdit) ?? activeEdit?.preview;
        const previews = [...new Set([selectedEdit?.preview, ...openEdgeDetails.values(), preview].filter(Boolean))];
        const vertexPreview = combinedVertexPreview(previews);
        for (const binding of bindings) {
            const {element, members, update, attribute, filtered} = binding;
            let count = 0;
            let hovered = binding === active;
            for (const id of members) {
                if (selected.has(id)) count++;
                if (highlighted?.has(id)) hovered = true;
            }
            updatePressed(binding, count);
            const edits = attribute === undefined ? vertexPreview : preview;
            update?.(count, hovered && !preview, edits && editContributions(edits, members, attribute), filtered);
        }
        const vertex = neighborPreview && active?.element.classed("vertex") ? active.members.values().next().value : undefined;
        edgePreview.update(vertex, previews);
    }

    function updatePressed({element, members, binKey}, count) {
        if (binKey !== undefined) {
            element.attr("aria-pressed", String(selectedBins.has(binKey)))
                .attr("aria-description", count ? `${count} von ${members.size} Knoten ausgewählt` : null);
        } else {
            element.attr("aria-pressed", count === 0 ? "false" : count === members.size ? "true" : "mixed");
        }
    }

    function bind(state, element, ids, name, update, attribute, binIndex) {
        const members = new Set(ids);
        if (!members.size) return;
        const binKey = binIndex === undefined ? undefined : JSON.stringify([state, attribute, binIndex]);
        const binding = {state, element, members, update, attribute, binKey};
        bindings.push(binding);
        const toggle = () => {
            if (binKey !== undefined) {
                if (!selectedBins.delete(binKey)) selectedBins.set(binKey, members);
            } else {
                const remove = [...members].every(id => directSelection.has(id));
                for (const id of members) {
                    if (remove) directSelection.delete(id);
                    else directSelection.add(id);
                }
            }
            selected = new Set(directSelection);
            for (const bucket of selectedBins.values()) {
                for (const id of bucket) selected.add(id);
            }
            render();
        };

        element.classed("vertex-control", true)
            .attr("role", "button").attr("tabindex", 0).attr("aria-label", name).attr("aria-pressed", "false")
            .on("pointerenter.selection", () => { pointer = binding; render(); })
            .on("pointerleave.selection", () => { if (pointer === binding) pointer = undefined; render(); })
            .on("pointerdown.selection", () => { focused = undefined; })
            .on("focus.selection", function () {
                if (this.matches(":focus-visible")) focused = binding;
                render();
            })
            .on("blur.selection", () => { if (focused === binding) focused = undefined; render(); })
            .on("click.selection", toggle)
            .on("keydown.selection", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                focused = binding;
                if (!event.repeat) toggle();
            });
        if (selected.size) {
            const count = [...members].filter(id => selected.has(id)).length;
            updatePressed(binding, count);
            update?.(count, false);
        }
    }

    function setFilterMatches(matches) {
        for (const binding of bindings) {
            const nodes = matches.get(binding.state)?.nodes;
            const groups = new Map();
            for (const id of binding.members) {
                const group = nodes?.get(id);
                if (!group) continue;
                if (!groups.has(group)) groups.set(group, []);
                groups.get(group).push(id);
            }
            binding.filtered = [...groups]
                .sort(([a], [b]) => a.filters.length - b.filters.length || a.key.localeCompare(b.key))
                .map(([group, members]) => ({group, members, count: members.length}));
        }
        render();
    }

    function bindEdit(element, getPreview, selectable) {
        const source = {preview: undefined, element};
        const show = () => {
            source.preview ??= getPreview();
            render();
        };
        element.on("pointerenter.edit-preview", () => { editPointer = source; show(); })
            .on("pointerleave.edit-preview", () => { if (editPointer === source) editPointer = undefined; render(); })
            .on("focus.edit-preview", function () {
                if (this.matches(":focus-visible")) {
                    editFocus = source;
                    show();
                }
            })
            .on("blur.edit-preview", () => { if (editFocus === source) editFocus = undefined; render(); });
        if (selectable) {
            const toggle = () => {
                selectedEdit?.element.attr("aria-pressed", "false");
                selectedEdit = selectedEdit === source ? undefined : source;
                selectedEdit?.element.attr("aria-pressed", "true");
                show();
            };
            element.attr("role", "button").attr("aria-pressed", "false")
                .on("click.edit-preview", toggle)
                .on("keydown.edit-preview", event => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    if (!event.repeat) toggle();
                });
        }
        return (open, attributes) => {
            if (open) {
                source.preview ??= getPreview();
                openEdgeDetails.set(source, attributes?.size ? getPreview(attributes) : source.preview);
            } else {
                openEdgeDetails.delete(source);
            }
            render();
        };
    }

    function resetBindings() {
        bindings.length = 0;
        pointer = focused = editPointer = editFocus = selectedEdit = undefined;
        openEdgeDetails.clear();
        edgePreview.reset();
    }

    function setNeighborPreview(enabled) {
        neighborPreview = enabled;
        render();
    }

    return {bind, bindEdit, resetBindings, setFilterMatches, setNeighborPreview};
}
