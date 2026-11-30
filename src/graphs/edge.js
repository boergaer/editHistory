export class Edge {
    constructor(_start, _end, _attr = null) {
        this.start = _start
        this.end = _end
        if (_attr !== null) this.attr = _attr // can be used for weight, edit operations, etc...
    }

    get key() {
        return `${this.start},${this.end}`
    }
}