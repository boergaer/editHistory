import {categoryLabel, missingAttribute} from "./histograms.js";

const palette = ["#245ac4", "#a23c86", "#b35822", "#087f82", "#7052a3", "#935b29", "#596f22", "#24638b"];
export const MANY_FILTERS_COLOR = "#551638";
export const MANY_FILTERS_LABEL = "4 oder mehr Filter";
export const MULTIPLE_HISTOGRAM_COLOR = "#58677a";
export const MULTIPLE_HISTOGRAM_LABEL = "Mehrfachtreffer";

export function nextFilterColor(used) {
    const preferred = palette.find(color => !used.has(color));
    if (preferred) return preferred;
    let index = 0;
    while (used.has(extraColor(index))) index++;
    return extraColor(index);
}

function extraColor(index) {
    return `hsl(${(index * 137.508 % 360).toFixed(4)}deg 57% ${35 + index % 4 * 4}%)`;
}

export function histogramRange(attribute, bin, index) {
    const format = value => categoryLabel(value, attribute.numberLabels);
    if (!attribute.numeric) return format(bin.value);
    if (bin.low === bin.high) return format(bin.low);
    return `[${format(bin.low)}; ${format(bin.high)}${index === attribute.bins.length - 1 ? "]" : "["}`;
}

export function filterKey(attribute, bin) {
    return JSON.stringify([attribute, bin]);
}

export function histogramFilterChoices(histograms) {
    return histograms.attributes.map((attribute, index) => ({
        name: attribute.name,
        choices: [
            ...attribute.bins.map((bin, bucket) => ({
                key: filterKey(attribute.name, bucket),
                range: histogramRange(attribute, bin, bucket),
                index, bucket,
            })),
            {key: filterKey(attribute.name, "missing"), range: "Ohne Wert", index, bucket: "missing"},
        ],
    }));
}

export function evaluateHistogramFilters(history, histograms, active) {
    const groups = new Map();
    return new Map([...history.vertices].map(([id, {graph}]) => {
        const membership = new Map();
        const counts = new Map();
        const distributions = histograms.byState.get(id);
        for (const filter of active) {
            const {key, index, bucket} = filter;
            const attribute = histograms.attributes[index].name;
            const matching = bucket === "missing"
                ? [...graph.vertices].filter(([, vertex]) => missingAttribute(vertex, attribute)).map(([id]) => id)
                : distributions[index].buckets[bucket];
            counts.set(key, matching.length);
            for (const vertex of matching) {
                if (!membership.has(vertex)) membership.set(vertex, []);
                membership.get(vertex).push(filter);
            }
        }
        let multiple = 0;
        const nodes = new Map([...membership].map(([vertex, filters]) => {
            const key = JSON.stringify(filters.map(filter => filter.key));
            if (!groups.has(key)) groups.set(key, {key, filters});
            if (filters.length > 1) multiple++;
            return [vertex, groups.get(key)];
        }));
        return [id, {nodes, counts, multiple}];
    }));
}

export async function importedHistoryFilterKey(source) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    return `import:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function histogramFilterStorage(key) {
    const storageKey = `edit-history:histogram-filters:v1:${key}`;
    return {
        read() {
            if (!key) return [];
            try {
                const value = JSON.parse(localStorage.getItem(storageKey));
                return Array.isArray(value) ? value : [];
            } catch {
                return [];
            }
        },
        write(filters) {
            if (!key) return false;
            try {
                localStorage.setItem(storageKey, JSON.stringify(filters));
                return true;
            } catch {
                return false;
            }
        },
    };
}
