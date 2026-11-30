const BINS = 4;
const decimal = new Intl.NumberFormat("de-DE", {maximumSignificantDigits: 17});
const scientific = new Intl.NumberFormat("de-DE", {maximumSignificantDigits: 17, notation: "scientific"});

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function missingAttribute(vertex, name) {
    return !Object.hasOwn(vertex.attr ?? {}, name) || vertex.attr[name] == null;
}

export function categoryLabel(value, numberLabels) {
    return typeof value === "number" ? numberLabels?.get(value) ?? String(value) : JSON.stringify(value);
}

function formatBoundaries(values) {
    const useScientific = values.some(value => value !== 0 && (Math.abs(value) < 1e-5 || Math.abs(value) >= 1e12));
    const formatter = useScientific ? scientific : decimal;
    return new Map(values.map(value => {
        const label = formatter.format(value);
        const displayed = Number(label.replaceAll(".", "").replace(",", "."));
        return [value, displayed === value ? label : String(value).replace(".", ",")];
    }));
}

export function buildHistograms(states) {
    const values = new Map();
    for (const {graph} of states.values()) {
        for (const vertex of graph.vertices.values()) {
            for (const [name, value] of Object.entries(vertex.attr ?? {})) {
                if (name === "label" || value === null || value === undefined) continue;
                if (!values.has(name)) values.set(name, new Set());
                values.get(name).add(value);
            }
        }
    }

    const attributes = [...values.keys()].sort(compare).map(name => {
        const unique = [...values.get(name)];
        if (!unique.every(Number.isFinite)) {
            unique.sort((a, b) => compare(typeof a, typeof b) || compare(a, b));
            return {name, numeric: false, bins: unique.map(value => ({value})),
                numberLabels: formatBoundaries(unique.filter(Number.isFinite))};
        }
        const min = unique.reduce((smallest, value) => Math.min(smallest, value), Infinity);
        const max = unique.reduce((largest, value) => Math.max(largest, value), -Infinity);
        const boundaries = [...new Set([
            min, ...Array.from({length: BINS - 1}, (_, index) => {
                const fraction = (index + 1) / BINS;
                return min * (1 - fraction) + max * fraction;
            }), max,
        ])];
        const bins = min === max ? [{low: min, high: max}] : boundaries.slice(1)
            .map((high, index) => ({low: boundaries[index], high}));
        return {name, numeric: true, min, max, bins, numberLabels: formatBoundaries(boundaries)};
    });
    const categories = attributes.map(({numeric, bins}) =>
        numeric ? null : new Map(bins.map(({value}, index) => [value, index])));

    const byState = new Map();
    const maxima = Array(attributes.length).fill(0);
    for (const [state, {graph}] of states) {
        const counts = attributes.map(({name, numeric, bins}, attributeIndex) => {
            const buckets = bins.map(() => []);
            let missing = 0;
            for (const [id, vertex] of graph.vertices) {
                if (missingAttribute(vertex, name)) {
                    missing++;
                    continue;
                }
                const value = vertex.attr[name];
                const index = numeric
                    ? bins.findIndex(({high}, i) => value < high || i === bins.length - 1)
                    : categories[attributeIndex].get(value);
                buckets[index].push(id);
                maxima[attributeIndex] = Math.max(maxima[attributeIndex], buckets[index].length);
            }
            return {buckets, missing};
        });
        byState.set(state, counts);
    }
    return {attributes, byState, maxima};
}
