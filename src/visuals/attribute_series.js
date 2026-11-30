import {entityKey} from "../graphs/history_edits.js";

export function attributeSeries(from, to, operations, kind) {
    const collection = kind === "node" ? "vertices" : "edges";
    const before = from.graph[collection];
    const after = to.graph[collection];
    const grouped = new Map();
    for (const op of operations) {
        const {target} = op;
        if (target.kind !== kind || target.attribute === undefined ||
            (!before.has(target.id) && !after.has(target.id))) continue;
        const key = entityKey(target);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(op);
    }

    return [...grouped.values()].map(ops => {
        const {target} = ops[0];
        const initial = before.get(target.id)?.attr ?? {};
        let value = Object.hasOwn(initial, target.attribute) ? initial[target.attribute] : null;
        const values = [value, ...ops.flatMap(op => op.samples.map(([, sample]) => sample))]
            .filter(sample => sample !== null);
        const numeric = values.every(Number.isFinite);
        let time = from.time;
        let previousType = ops[0].type;
        const pieces = [];
        const markers = [];

        const connect = (type, a, b) => {
            if (a[0] !== b[0] || a[1] !== b[1]) pieces.push({type, points: [a, b]});
        };
        for (const {type, samples} of ops) {
            const [firstTime, firstValue] = samples[0];
            if (value !== null) connect(previousType, [time, value], [firstTime, value]);

            if (type === "delete") {
                markers.push({type, time: firstTime, value, boundary: true});
                time = firstTime;
                value = null;
                previousType = type;
                continue;
            }

            if (value !== null) connect(type, [firstTime, value], [firstTime, firstValue]);
            markers.push({type, time: firstTime, value: firstValue, boundary: type === "insert"});
            [time, value] = samples[0];
            for (const [nextTime, nextValue] of samples.slice(1)) {
                if (numeric) {
                    connect(type, [time, value], [nextTime, nextValue]);
                } else {
                    connect(type, [time, value], [nextTime, value]);
                    connect(type, [nextTime, value], [nextTime, nextValue]);
                }
                markers.push({type, time: nextTime, value: nextValue, boundary: false});
                time = nextTime;
                value = nextValue;
            }
            previousType = type;
        }
        if (value !== null) connect(previousType, [time, value], [to.time, value]);
        return {
            target, values, numeric, pieces, markers,
            types: [...new Set(ops.map(op => op.type))],
            continuous: numeric && ops.some(op => op.samples.length > 1),
        };
    });
}

export function aggregateAttributeSeries(history, transition, kind) {
    const included = new Map(transition.changes.filter(({target}) =>
        target.kind === kind && target.attribute !== undefined).map(change => [
        entityKey(change.target), {target: change.target, type: change.type, parts: []},
    ]));
    for (const {from, to, operations} of transition.transitions) {
        const relevant = operations.filter(op => included.has(entityKey(op.target)));
        for (const part of attributeSeries(history.vertices.get(from), history.vertices.get(to), relevant, kind)) {
            included.get(entityKey(part.target)).parts.push(part);
        }
    }
    return [...included.values()].filter(entry => entry.parts.length).map(({target, type, parts}) => {
        const values = parts.flatMap(part => part.values);
        const numeric = values.every(Number.isFinite);
        return {
            target, values, numeric,
            types: [type],
            continuous: numeric && parts.some(part => part.continuous),
            pieces: parts.flatMap(part => part.pieces.flatMap(({points}) => {
                const [[start, oldValue], [end, newValue]] = points;
                if (numeric || start === end || oldValue === newValue) return [{type, points}];
                const corner = [end, oldValue];
                return [{type, points: [points[0], corner]}, {type, points: [corner, points[1]]}];
            })),
            markers: parts.flatMap(part => part.markers.map(marker => ({...marker, originalType: marker.type, type}))),
        };
    });
}
