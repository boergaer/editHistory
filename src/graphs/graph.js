export class Graph {
    #edges;

    constructor(vertices = new Map(), edges = new Map()) {
        this.vertices = vertices;
        this.#edges = edges;
    }

    get edges() {
        return this.#edges;
    }

    get n() {
        return this.vertices.size
    }

    get m() {
        return this.#edges.size
    }
}
