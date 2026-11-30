export class Coloring {
    static color = (core_num, max_core) => {
        const ratio = max_core === 0 ? 0 : core_num / max_core;
        const channels = [0, 68, 27].map(channel =>
            Math.round(255 + (channel - 255) * ratio));
        return `rgb(${channels.join(", ")})`;
    }
}
