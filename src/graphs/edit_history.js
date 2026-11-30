import {Graph} from "./graph.js";
import {Vertex} from "./vertex.js";
import {Edge} from "./edge.js";
import {Mvn} from "./mvn.js";
import {applyTransition, createSnapshot, entities, entityKey} from "./history_edits.js";

export class EditHistory extends Graph {
    // Indexed by child ID: every non-root state has one incoming transition.
    #incoming = super.edges;

    constructor(graph, {id = "0", time = null} = {}) {
        super(new Map([[id, {id, time, graph}]]));
        this.root = id;
    }

    get edges() {
        return new Map(this.#incoming);
    }

    static fromEdits(input) {
        const {root, transitions} = input ?? {};
        if (typeof root?.id !== "string" || !root.id || !Number.isFinite(root.time)) {
            throw new Error("The root requires an ID and a finite time.");
        }
        if (!Array.isArray(root.nodes) || !Array.isArray(root.edges) || !Array.isArray(transitions)) {
            throw new Error("Expected arrays for root.nodes, root.edges and transitions.");
        }

        const edgeEndpoints = new Map();
        const initial = createSnapshot(root, edgeEndpoints);
        const history = new EditHistory(toGraph(initial), root);
        const snapshots = new Map([[root.id, initial]]);

        for (const input of [...transitions].sort((a, b) => a.time - b.time)) {
            const {id, parent, time, operations} = input;
            const predecessor = history.vertices.get(parent);
            if (typeof id !== "string" || !id || history.vertices.has(id) ||
                !predecessor || !Number.isFinite(time) || time <= predecessor.time) {
                throw new Error(`Invalid state ${id}: expected a unique ID and a later time than its predecessor ${parent}.`);
            }

            const snapshot = structuredClone(snapshots.get(parent));
            const recorded = applyTransition(snapshot, edgeEndpoints, operations, predecessor.time, time, id);
            snapshots.set(id, snapshot);
            history.vertices.set(id, {id, time, graph: toGraph(snapshot)});
            history.#incoming.set(id, freezeRecord({from: parent, to: id, operations: recorded}));
        }

        return history;
    }

    compare(from, to) {
        if (!this.vertices.has(from) || !this.vertices.has(to)) {
            throw new Error(`Unknown state in comparison ${from} → ${to}.`);
        }

        const transitions = [];
        for (let current = to; current !== from;) {
            const transition = this.#incoming.get(current);
            if (!transition) return null;
            transitions.push(transition);
            current = transition.from;
        }
        transitions.reverse();

        const before = entities(this.vertices.get(from).graph);
        const after = entities(this.vertices.get(to).graph);
        const tracks = new Map();

        for (const {operations, from: start, to: end} of transitions) {
            for (const {type, target, samples, implicit} of operations) {
                const key = entityKey(target);
                if (!tracks.has(key)) tracks.set(key, []);
                tracks.get(key).push({from: start, to: end, type, samples, ...(implicit && {implicit})});
            }
        }

        const changes = [];
        for (const key of new Set([...before.keys(), ...after.keys()])) {
            const first = before.get(key);
            const last = after.get(key);
            if (first?.value === last?.value) continue;

            changes.push({
                type: first === undefined ? "insert" : last === undefined ? "delete" : "update",
                target: (first ?? last).target,
                before: first?.value ?? null,
                after: last?.value ?? null,
                segments: tracks.get(key) ?? [],
            });
        }

        return {from, to, transitions, changes};
    }

    aggregate(stateIds) {
        if (typeof stateIds === "string" || !stateIds?.[Symbol.iterator]) {
            throw new TypeError("Pass a collection of state IDs to aggregate.");
        }
        const requested = new Set(stateIds);
        if (requested.size === 0) throw new RangeError("Select at least one state to aggregate.");
        for (const id of requested) {
            if (!this.vertices.has(id)) throw new Error(`Unknown state in aggregation: ${id}.`);
        }

        // Each visited incoming edge identifies a distinct relevant child branch of its parent.
        const visited = new Set();
        const branchCounts = new Map();
        for (const id of requested) {
            for (let child = id; this.#incoming.has(child) && !visited.has(child);) {
                visited.add(child);
                const {from} = this.#incoming.get(child);
                branchCounts.set(from, (branchCounts.get(from) ?? 0) + 1);
                child = from;
            }
        }
        const selected = new Set();
        const ancestors = new Set();
        const vertices = new Map();
        for (const [id, state] of this.vertices) {
            if (requested.has(id)) selected.add(id);
            else if ((branchCounts.get(id) ?? 0) > 1) ancestors.add(id);
            else continue;
            vertices.set(id, state);
        }
        const edges = new Map();
        const original = this;
        let root;
        for (const id of vertices.keys()) {
            let parent = this.#incoming.get(id)?.from;
            while (parent !== undefined && !vertices.has(parent)) parent = this.#incoming.get(parent)?.from;
            if (parent === undefined) {
                root = id;
                continue;
            }
            const incoming = this.#incoming.get(id);
            if (incoming.from === parent) {
                // Direct bars use the recorded edits. Inspection/serialization can still request the net changes.
                let changes;
                edges.set(id, {
                    from: parent,
                    to: id,
                    operations: incoming.operations,
                    transitions: [incoming],
                    get changes() { return changes ??= original.compare(parent, id).changes; },
                    aggregated: false,
                });
            } else {
                edges.set(id, {...this.compare(parent, id), aggregated: true});
            }
        }
        return {root, get selected() { return new Set(selected); }, ancestors, vertices, edges};
    }
}

function freezeRecord(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value)) freezeRecord(child);
    }
    return value;
}

function toGraph({node, edge}) {
    const vertices = new Map([...node].map(([id, {attributes}]) =>
        [id, new Vertex(id, Object.fromEntries(attributes))]));
    const edges = new Map([...edge].map(([id, {ends, attributes}]) =>
        [id, new Edge(...ends, Object.fromEntries(attributes))]));
    return new Mvn(vertices, edges);
}
