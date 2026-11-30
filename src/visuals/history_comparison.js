function sameSelection(a, b) {
    return a.size === b.size && [...a].every(id => b.has(id));
}

export function createHistoryComparison(history) {
    const previous = [];
    let view = history;
    let selected = new Set();

    return {
        get view() { return view; },
        get selected() { return new Set(selected); },
        get selectedCount() { return selected.size; },
        isSelected(id) { return selected.has(id); },
        get canCompare() {
            return selected.size >= 2 && (!view.selected || !sameSelection(view.selected, selected));
        },
        get canUndo() { return previous.length > 0; },
        toggle(id) {
            if (!view.vertices.has(id)) return;
            if (!selected.delete(id)) selected.add(id);
        },
        aggregate() {
            if (!this.canCompare) return false;
            const next = history.aggregate(selected);
            previous.push({view, selected: new Set(view.selected ?? selected)});
            view = next;
            return true;
        },
        undo() {
            if (!this.canUndo) return false;
            ({view, selected} = previous.pop());
            return true;
        },
        alternate() {
            return view.selected && sameSelection(view.selected, selected) ? this.undo() : this.aggregate();
        },
    };
}
