export function fitSvgText(text, value, maxWidth) {
    const node = text.text(value).node();
    if (node.getComputedTextLength() <= maxWidth) return;

    const characters = Array.from(value);
    let min = 0;
    let max = characters.length - 1;
    while (min < max) {
        const middle = Math.ceil((min + max) / 2);
        text.text(`${characters.slice(0, middle).join("")}…`);
        if (node.getComputedTextLength() <= maxWidth) min = middle;
        else max = middle - 1;
    }
    text.text(`${characters.slice(0, min).join("")}…`);
}
