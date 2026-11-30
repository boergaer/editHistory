import {SoccerParser} from "./soccer_parser.js";
import {EditHistory} from "../graphs/edit_history.js";

const loadHistory = Object.freeze({
    SOCCER: async () => new EditHistory(await SoccerParser.parse_data()),
    HISTORY: async () => EditHistory.fromEdits(await d3.json(
        new URL("../../examples/branched-history.json", import.meta.url))),
});

export class Parser {
    constructor(mode) {
        this.load = loadHistory[mode.toUpperCase()];
        if (!this.load) throw new Error(`Unbekannter Datenmodus: ${mode}`);
    }

    parse_edit_history = async () => {
        return this.load();
    }
}
