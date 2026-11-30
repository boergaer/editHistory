import {Consts} from "../settings/consts.js";
import {Hierarchy} from "./hierarchy.js";

export class HierarchyPack extends Hierarchy {
    calc_core_number = graph_vertices => {
        const buckets = [];
        const coreNumbers = new Map();
        for (const vertex of graph_vertices.values()) {
            const degree = vertex.neighbors.length;
            coreNumbers.set(vertex, degree);
            (buckets[degree] ??= new Set()).add(vertex);
        }

        for (let k = 0; k < buckets.length; k++) {
            const bucket = buckets[k];
            if (!bucket) continue;

            // A neighbor can move into this bucket, extending the same shell.
            for (const vertex of bucket) {
                for (const neighbor of vertex.neighbors) {
                    const core = coreNumbers.get(neighbor);
                    if (core <= k) continue;

                    buckets[core].delete(neighbor);
                    coreNumbers.set(neighbor, core - 1);
                    (buckets[core - 1] ??= new Set()).add(neighbor);
                }
            }
        }
        return coreNumbers;
    }

    create_core_hierarchy = graph_vertices => {
        const vertices = [...graph_vertices.values()]
            .sort((a, b) => a.key.localeCompare(b.key));
        const components = this.get_components(vertices);
        const children = components.map(component => this.component_to_d3(component));
        return [this.make_core_node(null, children), components.length === 1];
    }

    get_components = vertices => {
        const remaining = new Set(vertices);
        const components = [];
        for (const vertex of vertices) {
            if (!remaining.delete(vertex)) continue;

            const component = [vertex];
            const stack = [vertex];
            while (stack.length > 0) {
                for (const neighbor of stack.pop().neighbors) {
                    if (!remaining.delete(neighbor)) continue;
                    component.push(neighbor);
                    stack.push(neighbor);
                }
            }
            components.push(component);
        }
        return components;
    }

    component_to_d3 = component => {
        let k = Infinity;
        for (const vertex of component) k = Math.min(k, vertex.core_num);

        const shell = component.filter(vertex => vertex.core_num === k)
            .sort((a, b) => a.key.localeCompare(b.key));
        if (k === 0) return this.vertex_to_d3(shell[0]);

        const higher = component.filter(vertex => vertex.core_num > k);
        const children = [
            ...shell.map(vertex => this.vertex_to_d3(vertex)),
            ...this.get_components(higher).map(part => this.component_to_d3(part)),
        ];
        return this.make_core_node(k, children);
    }

    make_core_node = (k, children) => {
        // The shape signature orders the packing independently of vertex labels.
        children.sort((a, b) => a.signature.localeCompare(b.signature, "en"));
        return {
            _core: k,
            signature: `(${k}:${children.map(child => child.signature).join("")})`,
            children,
        };
    }

    vertex_to_d3 = vertex => ({
        _id: vertex.id,
        _core: vertex.core_num,
        name: vertex.attr?.label ?? vertex.id,
        value: Consts.VERTEX_RADIUS,
        signature: "v",
    });
}
