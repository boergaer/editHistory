import {HierarchyPack} from "../hierarchies/hierarchy_pack.js";
import {Graph} from "./graph.js";

export class Mvn extends Graph {
    constructor(_vertices, _edges) {
        super(_vertices, _edges)
        this.generate_neighbors()
        const coreNumbers = new HierarchyPack().calc_core_number(this.vertices);
        for (const [vertex, core] of coreNumbers) vertex.core_num = core;
    }

    d3_hierarchy = () => {
        const hierarchy = new HierarchyPack()
        return hierarchy.create_core_hierarchy(this.vertices)
    }

    generate_neighbors = () => {
        this.edges.forEach(e => {
            const start = this.vertices.get(e.start)
            const end = this.vertices.get(e.end)

            // Assumes edges are given for undirected graph, but in a "sparse",
            // "one-way", style, meaning: Edge is given once but is undirected
            // TODO: Make this part/arg of graph parser
            start.neighbors.push(end)
            end.neighbors.push(start)  // remove for directed graph
        })
    }
}
