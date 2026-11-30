import {Vertex} from "../graphs/vertex.js";
import {Edge} from "../graphs/edge.js";
import {ParserSettings} from "../settings/consts.js";
import {StateParser} from "./state_parser.js";
import {Mvn} from "../graphs/mvn.js";

export class SoccerParser extends StateParser {

    static parse_data = async () => {
        const vertices = await SoccerParser.#parse_csv(ParserSettings.SOCCER.VERTEX_PATH, true)
        const edges = await SoccerParser.#parse_csv(ParserSettings.SOCCER.EDGE_PATH, false)
        return new Mvn(...[vertices, edges])
    }

    static #parse_csv = async (path, parses_vertex) => {
        const GraphElem = parses_vertex ? Vertex : Edge
        const elem_ids = parses_vertex ? ParserSettings.SOCCER.VERTEX_IDS : ParserSettings.SOCCER.EDGE_IDS

        const elems = new Map()
        const csv_rows = await d3.dsv(';', path)

        csv_rows.forEach(row => {
            const ids = elem_ids.map(id => row[id])
            const elem = new GraphElem(...ids)
            elem.attr = SoccerParser.#obj_remove_id(row, elem_ids)
            elems.set(elem.key, elem)
        })

        return elems
    }

    static #obj_remove_id = (obj, ids) => {
        for (const id of ids) delete obj[id]
        return obj
    }
}