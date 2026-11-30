import {
    histogramFilterChoices, histogramFilterStorage, MANY_FILTERS_COLOR, MANY_FILTERS_LABEL,
    MULTIPLE_HISTOGRAM_COLOR, MULTIPLE_HISTOGRAM_LABEL, nextFilterColor,
} from "./histogram_filters.js";

export function createHistogramFilterControls(container, histograms, historyKey, onChange) {
    const attributes = histogramFilterChoices(histograms);
    if (!attributes.length) return {active: () => [], open() {}, showMatchLegends() {}};

    const choices = new Map(attributes.flatMap(attribute => attribute.choices
        .map(choice => [choice.key, {...choice, attribute: attribute.name}])));
    const storage = histogramFilterStorage(historyKey);
    const saved = new Map();
    const usedColors = new Set();
    let migrated = false;
    for (const filter of storage.read()) {
        if (choices.has(filter?.key) && typeof filter.name === "string" && filter.name.trim()) {
            const color = /^#[0-9a-f]{6}$|^hsl\(\d{1,3}\.\d{4}deg 57% (35|39|43|47)%\)$/.test(filter.color) &&
                ![MANY_FILTERS_COLOR, MULTIPLE_HISTOGRAM_COLOR].includes(filter.color) &&
                !usedColors.has(filter.color) ? filter.color : nextFilterColor(usedColors);
            usedColors.add(color);
            if (color !== filter.color) migrated = true;
            saved.set(filter.key, {key: filter.key, name: filter.name.trim().slice(0, 60), active: filter.active === true, color});
        }
    }
    if (migrated) storage.write([...saved.values()]);

    const controls = container.append("section").attr("class", "histogram-filters").attr("aria-label", "Gespeicherte Histogrammfilter");
    const list = controls.append("ul").attr("class", "histogram-filter-list");
    const editor = controls.append("details");
    editor.append("summary").text("Histogrammfilter anlegen");
    const form = editor.append("form");
    const attributeSelect = form.append("label").text("Attribut ").append("select");
    const rangeSelect = form.append("label").text("Werteklasse ").append("select");
    const name = form.append("label").text("Name ").append("input").attr("type", "text")
        .attr("maxlength", 60).attr("placeholder", "Optional");
    const save = form.append("button").attr("type", "submit").text("Filter speichern");
    const remove = form.append("button").attr("type", "button").text("Filter entfernen");
    const status = controls.append("p").attr("role", "status").property("hidden", true);
    const multiple = swatch("multiple-filters-legend", MULTIPLE_HISTOGRAM_COLOR, MULTIPLE_HISTOGRAM_LABEL);
    const manyFilters = swatch("many-filters-legend", MANY_FILTERS_COLOR, MANY_FILTERS_LABEL);

    function swatch(className, color, label) {
        const entry = controls.append("span").attr("class", className)
            .style("--filter-color", color).property("hidden", true);
        entry.append("span").attr("class", "filter-color").attr("aria-hidden", "true");
        entry.append("span").text(label);
        return entry;
    }

    attributeSelect.selectAll("option").data(attributes).join("option").text(attribute => attribute.name);

    function active() {
        return [...saved.values()].filter(filter => filter.active).map(filter => ({...choices.get(filter.key), ...filter}));
    }

    function updateList() {
        const entries = list.selectAll("li").data([...saved.values()], filter => filter.key).join("li");
        const toggle = entries.selectAll("button.filter-toggle").data(filter => [filter]).join("button")
            .attr("type", "button").attr("class", "filter-toggle").attr("data-filter", filter => filter.key)
            .style("--filter-color", filter => filter.color)
            .attr("aria-pressed", filter => String(filter.active))
            .attr("title", filter => {
                const {attribute, range} = choices.get(filter.key);
                return `${attribute} · ${range}`;
            });
        toggle.selectAll(".filter-color").data(filter => [filter]).join("span")
            .attr("class", "filter-color").attr("aria-hidden", "true");
        toggle.selectAll(".filter-name").data(filter => [filter]).join("span")
            .attr("class", "filter-name").text(filter => filter.name);
        toggle.on("click", (_, filter) => {
            filter.active = !filter.active;
            changed();
        });
    }

    function changed() {
        const written = storage.write([...saved.values()]);
        status.property("hidden", written).text(written ? "" : "Filter sind in dieser Sitzung verfügbar.");
        updateList();
        onChange(active());
    }

    function updateForm() {
        const filter = saved.get(rangeSelect.property("value"));
        name.property("value", filter?.name ?? "");
        save.text(filter ? "Filter aktualisieren" : "Filter speichern");
        remove.property("hidden", !filter);
    }

    function updateRanges(key) {
        const attribute = attributes[attributeSelect.property("selectedIndex")];
        rangeSelect.selectAll("option").data(attribute.choices).join("option")
            .attr("value", choice => choice.key).text(choice => choice.range);
        if (key) rangeSelect.property("value", key);
        else rangeSelect.property("selectedIndex", 0);
        updateForm();
    }

    attributeSelect.on("change", () => updateRanges());
    rangeSelect.on("change", updateForm);
    form.on("submit", event => {
        event.preventDefault();
        const key = rangeSelect.property("value");
        const choice = choices.get(key);
        const color = saved.get(key)?.color ?? nextFilterColor(new Set([...saved.values()].map(filter => filter.color)));
        saved.set(key, {key, name: name.property("value").trim() || `${choice.attribute} · ${choice.range}`, active: true, color});
        updateForm();
        changed();
        editor.property("open", false);
        list.selectAll("button").filter(filter => filter.key === key).node().focus({preventScroll: true});
    });
    remove.on("click", () => {
        saved.delete(rangeSelect.property("value"));
        updateForm();
        changed();
        save.node().focus({preventScroll: true});
    });

    updateRanges();
    updateList();
    return {
        active,
        showMatchLegends(hasMultiple, hasMany) {
            multiple.property("hidden", !hasMultiple);
            manyFilters.property("hidden", !hasMany);
        },
        open(key) {
            const choice = choices.get(key);
            attributeSelect.property("selectedIndex", choice.index);
            updateRanges(key);
            editor.property("open", true);
            name.node().focus();
        },
    };
}
