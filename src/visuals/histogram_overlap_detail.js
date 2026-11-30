import {MULTIPLE_HISTOGRAM_COLOR} from "./histogram_filters.js";

let nextDetailId = 0;

export function createHistogramOverlapDetail(viewport) {
    const id = `histogram-overlap-${++nextDetailId}`;
    const panel = viewport.append("section").attr("class", "histogram-overlap-detail")
        .attr("id", id).attr("aria-labelledby", `${id}-title`).property("hidden", true);
    const header = panel.append("header");
    const heading = header.append("h2").attr("id", `${id}-title`).attr("tabindex", -1).text("Filterkombinationen");
    header.append("button").attr("type", "button").attr("aria-label", "Filterkombinationen schließen")
        .text("Schließen").on("click", () => close(true));
    const context = panel.append("p");
    const list = panel.append("ul").attr("class", "histogram-overlap-bars").style("--overlap-color", MULTIPLE_HISTOGRAM_COLOR);
    let trigger;
    let selectedKey;
    const observer = new ResizeObserver(position);

    viewport.on("keydown.histogram-overlap", event => {
        if (event.key === "Escape" && trigger && (event.target === trigger || panel.node().contains(event.target))) {
            event.stopPropagation();
            close(true);
        }
    });

    function close(restoreFocus = false) {
        if (!trigger) return;
        const previous = trigger;
        highlight();
        trigger = undefined;
        previous.setAttribute("aria-expanded", "false");
        previous.removeAttribute("aria-controls");
        observer.disconnect();
        panel.property("hidden", true);
        if (restoreFocus) {
            const control = previous.closest('.histogram-sector[aria-hidden="true"]') ? viewport.node() : previous;
            control.focus({preventScroll: true});
        }
    }

    function highlight(item) {
        const choice = item && selectedKey !== item.group.key ? item : undefined;
        selectedKey = choice?.group.key;
        const ids = new Set(choice?.members.map(String));
        viewport.selectAll(".history-state circle.vertex")
            .classed("is-overlap-focused", function () { return ids.has(this.dataset.vertexId); });
        list.selectAll(".overlap-row").attr("aria-pressed", entry => String(entry.group.key === selectedKey));
    }

    function open(anchor, {state, attribute, range, count, combinations}) {
        if (anchor === trigger) {
            close(true);
            return;
        }
        close();
        trigger = anchor;
        trigger.setAttribute("aria-expanded", "true");
        trigger.setAttribute("aria-controls", id);
        const total = d3.sum(combinations, item => item.count);
        context.text(`${state} · ${attribute} ${range} · ${total} von ${count} Knoten mit Mehrfachtreffer`);
        const ordered = [...combinations].sort((a, b) => b.count - a.count || b.group.filters.length - a.group.filters.length);
        const rows = list.selectAll("li").data(ordered, item => item.group.key).join("li");
        const buttons = rows.selectAll("button").data(item => [item]).join("button")
            .attr("type", "button").attr("class", "overlap-row").attr("aria-pressed", "false")
            .attr("aria-label", ({group, count}) => `${group.filters.map(filter => filter.name).join(" + ")} · ${count} Knoten in der Historie hervorheben`)
            .on("click", (_, item) => highlight(item));
        buttons.each(function ({group, count}) {
            const row = d3.select(this);
            const labels = row.selectAll(".overlap-rule-list").data([group]).join("span").attr("class", "overlap-rule-list");
            const names = labels.selectAll(".overlap-rule").data(group.filters, filter => filter.key).join("span")
                .attr("class", "overlap-rule").style("--filter-color", filter => filter.color);
            names.selectAll(".overlap-rule-dot").data([null]).join("span")
                .attr("class", "overlap-rule-dot").attr("aria-hidden", "true");
            names.selectAll(".overlap-rule-name").data(filter => [filter]).join("span")
                .attr("class", "overlap-rule-name").text(filter => filter.name);
            const bar = row.selectAll(".overlap-bar").data([count]).join("span").attr("class", "overlap-bar");
            bar.selectAll(".overlap-bar-track").data([count]).join("span").attr("class", "overlap-bar-track")
                .attr("aria-hidden", "true").selectAll("span").data([count]).join("span")
                .style("width", `${100 * count / ordered[0].count}%`);
            bar.selectAll(".overlap-bar-count").data([count]).join("span").attr("class", "overlap-bar-count")
                .text(count);
        });
        list.node().scrollTop = 0;
        panel.property("hidden", false);
        observer.observe(viewport.node());
        position();
        heading.node().focus({preventScroll: true});
    }

    function position() {
        if (!trigger) return;
        const frame = viewport.node();
        const view = frame.getBoundingClientRect();
        const mark = trigger.getBoundingClientRect();
        const onScreen = mark.right > view.left && mark.left < view.right && mark.bottom > view.top && mark.top < view.bottom;
        panel.style("visibility", onScreen ? null : "hidden");
        if (!onScreen) return;

        const card = trigger.closest(".history-state").getBoundingClientRect();
        const width = frame.clientWidth;
        const height = frame.clientHeight;
        const margin = 8;
        const gap = 12;
        const left = card.left - view.left - gap;
        const right = view.right - card.right - gap;
        const side = Math.max(left, right);
        const w = Math.min(360, width - 2 * margin, side >= 235 ? side - margin : Infinity);
        panel.style("width", `${w}px`).style("max-height", `${Math.min(440, height - 2 * margin)}px`);
        const h = panel.node().offsetHeight;
        let x = left >= right ? left - w : width - right;
        let y = (mark.top + mark.bottom) / 2 - view.top - h / 2;
        if (side < 235) {
            x = (mark.left + mark.right) / 2 - view.left - w / 2;
            y = mark.top - view.top >= h + gap + margin ? mark.top - view.top - h - gap : mark.bottom - view.top + gap;
        }
        panel.style("left", `${Math.max(margin, Math.min(x, width - w - margin))}px`)
            .style("top", `${Math.max(margin, Math.min(y, height - h - margin))}px`);
    }

    return {open, close, position};
}
