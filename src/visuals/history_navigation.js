const ZOOM_STEP = 1.25;
const PAN_STEP = 55;
const directions = {
    ArrowLeft: [1, 0],
    ArrowRight: [-1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
};

export function createHistoryNavigation(toolbar, viewport, positionDetail) {
    const controls = toolbar.append("div").attr("class", "history-navigation")
        .attr("role", "group").attr("aria-label", "Historienbaum navigieren");
    const smaller = button("−", "Verkleinern").on("click", () => scale(1 / ZOOM_STEP));
    const larger = button("+", "Vergrößern").on("click", () => scale(ZOOM_STEP));
    button("Einpassen", "Gesamten Baum einpassen").on("click", fit);
    let svg;
    const zoom = d3.zoom().scaleExtent([1, 8]).clickDistance(5)
        .filter(event => !event.altKey && !event.shiftKey && !event.button &&
            (event.type === "wheel" || !event.ctrlKey))
        .on("start", ({sourceEvent}) => {
            viewport.classed("is-panning", ["mousedown", "touchstart"].includes(sourceEvent?.type));
        })
        .on("zoom", ({transform}) => {
            svg.select(".history-scene").attr("transform", transform.toString());
            smaller.property("disabled", transform.k <= 1);
            larger.property("disabled", transform.k >= 8);
            positionDetail();
        })
        .on("end", () => viewport.classed("is-panning", false));

    viewport.on("keydown.navigation", event => {
        if (event.target !== viewport.node()) return;
        const direction = directions[event.key];
        if (direction) {
            const pixelsPerUnit = svg.node().getScreenCTM().a * d3.zoomTransform(svg.node()).k;
            svg.call(zoom.translateBy, ...direction.map(component => component * PAN_STEP / pixelsPerUnit));
        } else if (event.key === "+") scale(ZOOM_STEP);
        else if (event.key === "-") scale(1 / ZOOM_STEP);
        else if (event.key === "0") fit();
        else return;
        event.preventDefault();
    });

    viewport.on("focusin.navigation", event => {
        if (!svg.node().contains(event.target) || !event.target.matches(":focus-visible")) return;
        const mark = event.target.getBoundingClientRect();
        const box = svg.node().getBoundingClientRect();
        if (mark.left >= box.left && mark.right <= box.right && mark.top >= box.top && mark.bottom <= box.bottom) return;
        const ratio = svg.node().getScreenCTM().a * d3.zoomTransform(svg.node()).k;
        svg.call(zoom.translateBy, (box.left + box.width / 2 - mark.left - mark.width / 2) / ratio,
            (box.top + box.height / 2 - mark.top - mark.height / 2) / ratio);
    });

    function button(label, name) {
        return controls.append("button").attr("type", "button").attr("aria-label", name).text(label);
    }

    function scale(factor) {
        svg.call(zoom.scaleBy, factor);
    }

    function fit() {
        svg.call(zoom.transform, d3.zoomIdentity);
    }

    return tree => {
        svg = tree.call(zoom).on("dblclick.zoom", null);
        fit();
    };
}
