const isId = value => typeof value === "string" && value.length > 0;
const isValue = value => typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
const typeSet = new Set(["insert", "delete", "update"]);

export function entityKey({kind, id, attribute}) {
    return JSON.stringify([kind, id, attribute ?? null]);
}

export function createSnapshot(root, edgeEndpoints) {
    const snapshot = {node: new Map(), edge: new Map(), edgePairs: new Set()};
    for (const {id, attributes = {}} of root.nodes) {
        insert(snapshot, edgeEndpoints, "node", id);
        snapshot.node.get(id).attributes = readAttributes(attributes);
    }
    for (const {id, ends, attributes = {}} of root.edges) {
        insert(snapshot, edgeEndpoints, "edge", id, ends);
        snapshot.edge.get(id).attributes = readAttributes(attributes);
    }
    return snapshot;
}

function readAttributes(attributes) {
    if (attributes === null || typeof attributes !== "object" || Array.isArray(attributes)) {
        throw new Error("Attributes must be an object.");
    }
    const entries = Object.entries(attributes);
    if (entries.some(([name, value]) => !isId(name) || !isValue(value))) {
        throw new Error("Attribute names must be nonempty and values must be finite numbers, strings or booleans.");
    }
    return new Map(entries);
}

function insert(snapshot, edgeEndpoints, kind, id, ends) {
    const collection = snapshot[kind];
    if (!isId(id) || collection.has(id)) throw new Error(`Invalid or duplicate ${kind} ID ${id}.`);

    const entry = {attributes: new Map()};
    if (kind === "edge") {
        if (!Array.isArray(ends) || ends.length !== 2 || ends[0] === ends[1] ||
            ends.some(node => !snapshot.node.has(node))) {
            throw new Error(`Edge ${id} requires two distinct existing endpoints.`);
        }
        entry.ends = [...ends].sort();
        const pair = JSON.stringify(entry.ends);
        if (edgeEndpoints.has(id) && edgeEndpoints.get(id) !== pair) {
            throw new Error(`Edge ${id} cannot change endpoints.`);
        }
        if (snapshot.edgePairs.has(pair)) {
            throw new Error(`Endpoints of edge ${id} are already connected.`);
        }
        edgeEndpoints.set(id, pair);
        snapshot.edgePairs.add(pair);
        entry.pair = pair;
    }
    collection.set(id, entry);
}

export function applyTransition(snapshot, edgeEndpoints, input, start, end, stateId) {
    const operations = structuredClone(input);
    if (!Array.isArray(operations)) throw new Error("A transition requires an array of operations.");
    const events = [];
    const structure = new Map();
    for (const operation of operations) {
        const {type, target, samples, ends} = operation;
        const {kind, id, attribute} = target ?? {};
        const structural = attribute === undefined;
        if (!typeSet.has(type) || !["node", "edge"].includes(kind) || !isId(id) ||
            (!structural && !isId(attribute)) || !Array.isArray(samples) || samples.length === 0 ||
            (structural && (type === "update" || samples.length !== 1)) ||
            (type === "delete" && samples.length !== 1) ||
            (ends !== undefined && (!structural || kind !== "edge" || type !== "insert"))) {
            throw new Error(`Invalid operation on ${kind} ${id}.`);
        }

        let previous = start;
        for (const [index, sample] of samples.entries()) {
            if (!Array.isArray(sample) || sample.length !== 2) throw new Error(`Invalid sample on ${kind} ${id}.`);
            const [time, value] = sample;
            const validValue = type === "delete" ? value === null : structural ? value === true : isValue(value);
            if (!Number.isFinite(time) || time <= previous || time > end || !validValue) {
                throw new Error(`Invalid time or value on ${kind} ${id}.`);
            }
            previous = time;
            events.push({operation, index, time, value});
        }
        if (structural) {
            const key = entityKey(target);
            const previousType = structure.get(key);
            if (previousType && previousType !== type) {
                const entity = kind === "node" ? "Knoten" : "Kante";
                throw new Error(`Übergang zu „${stateId}“: ${entity} „${id}“ wird im selben Schritt eingefügt und gelöscht. ` +
                    "Bitte einen Zwischenzustand zwischen den beiden Strukturänderungen anlegen.");
            }
            structure.set(key, type);
        }
    }
    events.sort((a, b) => a.time - b.time);

    const recorded = [];
    const active = new Set();
    for (const {operation, index, time, value} of events) {
        const {type, target, ends, samples} = operation;
        const {kind, id, attribute} = target;
        const collection = snapshot[kind];
        const key = entityKey(target);

        if (index === 0) {
            if (active.has(key)) throw new Error(`Overlapping edits on ${kind} ${id}.`);
            recorded.push({type, target, samples, ...(ends !== undefined && {ends})});
        }
        if (index < samples.length - 1) active.add(key);
        else active.delete(key);

        if (attribute !== undefined) {
            const attributes = collection.get(id)?.attributes;
            if (!attributes || (index === 0 && attributes.has(attribute) === (type === "insert"))) {
                throw new Error(`Cannot ${type} attribute ${attribute} on ${kind} ${id}.`);
            }
            if (type === "delete") attributes.delete(attribute);
            else attributes.set(attribute, value);
        } else if (type === "insert") {
            insert(snapshot, edgeEndpoints, kind, id, ends);
        } else {
            const entry = collection.get(id);
            if (!entry || (kind === "node" && [...snapshot.edge.values()].some(edge => edge.ends.includes(id)))) {
                throw new Error(`Cannot delete ${kind} ${id}; delete incident edges first.`);
            }
            for (const name of entry.attributes.keys()) {
                const affected = {kind, id, attribute: name};
                if (active.has(entityKey(affected))) throw new Error(`Deletion interrupts an edit on ${kind} ${id}.`);
                recorded.push({type: "delete", target: affected, samples: [[time, null]], implicit: true});
            }
            if (kind === "edge") snapshot.edgePairs.delete(entry.pair);
            collection.delete(id);
        }
    }
    return recorded;
}

export function entities(graph) {
    const result = new Map();
    for (const [kind, collection] of [["node", graph.vertices], ["edge", graph.edges]]) {
        for (const [id, entity] of collection) {
            const target = {kind, id};
            result.set(entityKey(target), {target, value: true});
            for (const [attribute, value] of Object.entries(entity.attr ?? {})) {
                const affected = {...target, attribute};
                result.set(entityKey(affected), {target: affected, value});
            }
        }
    }
    return result;
}
