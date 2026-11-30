export class Vertex {
    constructor(_id, _attr = null) {
        this.id = _id
        this.core_num = 0
        this.neighbors = []
        this.is_shown = false
        if (_attr !== null) this.attr = _attr  // in case of MVN
    }

    get key() {
        return `${this.id}`
    }

    get name() {
        return this.attr.name
    }
}
