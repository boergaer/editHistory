import {EDIT_TYPES} from "./edit_bars.js";
import {MANY_FILTERS_COLOR, MANY_FILTERS_LABEL, MULTIPLE_HISTOGRAM_COLOR, MULTIPLE_HISTOGRAM_LABEL} from "./histogram_filters.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PAINT = [
    "fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-width",
    "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
    "opacity", "visibility", "vector-effect",
];
const TEXT = ["font-family", "font-size", "font-style", "font-weight", "text-anchor", "dominant-baseline"];

export function exportTreeSvg(source, filters = []) {
    const {width, height} = source.viewBox.baseVal;
    const svg = source.cloneNode(true);
    svg.querySelector(".history-scene").removeAttribute("transform");
    const original = source.querySelectorAll("*");
    const copies = svg.querySelectorAll("*");
    for (const [index, element] of original.entries()) {
        const copy = copies[index];
        if (element.closest('[data-export-omit], .histogram-sector[aria-hidden="true"]')) {
            copy.remove();
            continue;
        }
        const style = getComputedStyle(element);
        if (style.filter !== "none") copy.setAttribute("filter", style.filter);
        const properties = element.matches("text, tspan") ? [...PAINT, ...TEXT] : PAINT;
        for (const property of properties) {
            if (property === "fill" && element.getAttribute("fill")?.startsWith("url(#")) continue;
            copy.setAttribute(property, style.getPropertyValue(property));
        }
        for (const attribute of ["tabindex", "aria-pressed", "aria-expanded", "aria-controls"]) {
            copy.removeAttribute(attribute);
        }
        if (copy.getAttribute("role") === "button") copy.removeAttribute("role");
    }

    const legend = Object.values(EDIT_TYPES).map(({label, color}) => ({label, color}));
    if (source.querySelector('.history-link[data-aggregated="true"]')) legend.push({label: "Verdichteter Pfad"});
    if (svg.querySelector("[data-overlap]")) legend.push({label: MULTIPLE_HISTOGRAM_LABEL, color: MULTIPLE_HISTOGRAM_COLOR});
    if (source.querySelector("circle.is-filter-overflow")) legend.push({label: MANY_FILTERS_LABEL, color: MANY_FILTERS_COLOR});
    const columns = Math.max(1, Math.floor((width - 36) / 145));
    const legendHeight = height + 12 + 24 * Math.ceil(legend.length / columns);
    const footer = svgElement("g", {"font-family": "Arial, sans-serif", "font-size": 12, fill: "#18261e"});
    legend.forEach(({label, color}, index) => {
        const x = 18 + (index % columns) * 145;
        const y = height + 18 + Math.floor(index / columns) * 24;
        footer.append(swatch(x, y, color), svgElement("text", {x: x + 21, y: y + 3}, label));
    });
    const totalHeight = appendFilterLegend(footer, filters, width, legendHeight);
    svg.setAttribute("viewBox", `0 0 ${width} ${totalHeight}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", totalHeight);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Vergleichsbaum der Editierhistorie");
    svg.prepend(
        svgElement("title", {}, "Vergleichsbaum der Editierhistorie"),
        svgElement("rect", {width, height: totalHeight, fill: "#fff"}),
        svgElement("rect", {width, height, fill: "#ebf0eb", rx: 9}),
    );
    svg.append(footer);

    const data = new XMLSerializer().serializeToString(svg);
    return {blob: new Blob([data], {type: "image/svg+xml;charset=utf-8"}), width, height: totalHeight};
}

function swatch(x, y, color) {
    return color
        ? svgElement("rect", {x, y: y - 6, width: 14, height: 10, rx: 2, fill: color, stroke: "#526358", "stroke-width": 0.6})
        : svgElement("path", {d: `M${x},${y - 1}h14`, fill: "none", stroke: "#18261e", "stroke-dasharray": "5 4"});
}

function appendFilterLegend(footer, filters, width, top) {
    if (!filters.length) return top;
    const canvas = document.createElement("canvas").getContext("2d");
    canvas.font = "12px Arial";
    const maxWidth = width - 57;
    const fits = value => canvas.measureText(value).width <= maxWidth;
    footer.append(svgElement("text", {x: 18, y: top + 5, "font-weight": 700}, "Aktive Filter"));
    let y = top + 24;
    for (const {name, color} of filters) {
        const entry = svgElement("g", {class: "export-filter-legend-entry", "aria-label": name});
        const text = svgElement("text", {});
        const lines = wrapLegendName(name, fits);
        lines.forEach((line, index) => text.append(svgElement("tspan", {x: 39, y: y + 3 + index * 15}, line)));
        entry.append(swatch(18, y, color), text);
        footer.append(entry);
        y += lines.length * 15 + 5;
    }
    return y + 4;
}

function wrapLegendName(name, fits) {
    const lines = [];
    let line = "";
    for (const token of name.match(/\S+\s*|\s+/gu)) {
        if (line && !fits(line + token)) {
            lines.push(line);
            line = "";
        }
        for (const character of token) {
            if (line && !fits(line + character)) {
                lines.push(line);
                line = "";
            }
            line += character;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function svgElement(name, attributes, content) {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (content) element.textContent = content;
    return element;
}

export async function exportTreePng({blob, width, height}) {
    const aspectScale = Math.min(3, 8192 / Math.max(width, height), Math.sqrt(24_000_000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(width * aspectScale));
    canvas.height = Math.max(1, Math.floor(height * aspectScale));
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        return await new Promise((resolve, reject) => canvas.toBlob(
            result => result ? resolve(result) : reject(new Error("PNG konnte nicht erzeugt werden.")), "image/png"));
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function downloadTree(blob, format) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `edit-history-vergleich.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
