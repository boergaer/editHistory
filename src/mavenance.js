import {Parser} from "./data_parser/parser.js";
import {Consts} from "./settings/consts.js";
import {Coloring} from "./visuals/coloring.js";
import {Glyphs} from "./visuals/glyphs.js";
import {drawHistory} from "./visuals/history_view.js";
import {EditHistory} from "./graphs/edit_history.js";
import {importedHistoryFilterKey} from "./visuals/histogram_filters.js";

export class Mavenance {
    constructor(mode = "Soccer", element = document.getElementById("mavenance")) {
        this.ready = this.#render(mode, d3.select(element));
    }

    async #render(mode, container) {
        let history;
        try {
            history = await new Parser(mode).parse_edit_history();
        } catch (error) {
            container.select("[role=status]").text(`Graph konnte nicht geladen werden. ${error.message}`);
            return;
        }

        container.select("[role=status]").remove();
        if (mode.toUpperCase() === "HISTORY") this.#loadHistories(container, history);
        else this.#draw(container, history);
    }

    #loadHistories(container, history) {
        const controls = container.append("div").attr("class", "history-file");
        const label = controls.append("label").text("Eigene Historie (JSON)");
        const input = label.append("input").attr("type", "file").attr("accept", ".json,application/json");
        const message = controls.append("p").attr("role", "status").property("hidden", true);
        let current = container.append("div").attr("class", "history-content");
        let dispose = this.#draw(current, history, true, "example");

        input.on("change", async event => {
            const file = event.currentTarget.files[0];
            if (!file) return;
            input.property("disabled", true).attr("aria-invalid", null);
            message.property("hidden", true);
            let candidate;
            try {
                const source = await file.text();
                const loaded = EditHistory.fromEdits(JSON.parse(source));
                const filterKey = await importedHistoryFilterKey(source).catch(() => undefined);
                candidate = container.append("div").attr("class", "history-content");
                const disposeCandidate = this.#draw(candidate, loaded, true, filterKey);
                dispose();
                current.remove();
                current = candidate;
                dispose = disposeCandidate;
                message.text(`${file.name} · ${loaded.n} ${loaded.n === 1 ? "Zustand" : "Zustände"} geladen`);
                d3.select("main h1").text("Geladene Historie");
            } catch (error) {
                candidate?.remove();
                input.attr("aria-invalid", "true");
                message.text(`Historie konnte nicht geladen werden. ${error.message}`);
            } finally {
                message.property("hidden", false);
                input.property("value", "").property("disabled", false);
            }
        });
    }

    #draw(container, history, showHistory = false, filterKey) {
        const structures = new Map([...history.vertices.values()].map(({id, graph}) =>
            [id, graph.d3_hierarchy()[0]]));
        const levels = new Set();
        for (const {graph} of history.vertices.values()) {
            for (const vertex of graph.vertices.values()) levels.add(vertex.core_num);
        }
        const max_core = d3.max(levels) ?? 0;

        let dispose;
        if (showHistory || history.m > 0) {
            dispose = drawHistory(container, history, structures, max_core, filterKey);
        } else {
            const id = history.root;
            const {graph} = history.vertices.get(id);
            const figure = container.append("figure");
            figure.append("figcaption").text(`${graph.n} Knoten · ${graph.m} Kanten`);
            Glyphs.drawBubbleChart(figure, structures.get(id), Consts.GLYPH_WIDTH, Consts.GLYPH_HEIGHT, max_core);
        }

        const legend = container.append("ul")
            .attr("class", "legend")
            .attr("aria-label", "Kernstufen");
        const entries = legend.selectAll("li")
            .data([...levels].sort((a, b) => a - b))
            .join("li")
            .attr("data-core", k => k);
        entries.append("span")
            .attr("class", "swatch")
            .attr("aria-hidden", "true")
            .style("background-color", k => Coloring.color(k, max_core));
        entries.append("span").text(k => k);
        legend.insert("li", ":first-child").attr("class", "legend-label").text("Kernzahl");
        this.edit_history = history;
        return dispose;
    }
}
