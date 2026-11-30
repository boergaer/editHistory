/*  Need Hierarchy for:
 *      - MVN to get a Pack Layout via Glyphs (see k-Core, => STRUCTURE)
 *      - Edit History is a guaranteed Tree (Hierarchy inherent, => HISTORY)
 *      - Node Attr are displayed as Sunburst, needs Hierarchy, e.g (=> ATTR)
 *      ROOT
 *          -> Attr_1   -> Bin_11 |||||||||  (Value - Height encoded)
 *                      :         |||
 *                      -> Bin_1n ||||||||
 *          :
 *          -> Attr_m   -> Bin_11 |||||||
 *                      :         |||||||||||
 *                      -> Bin_1n ||||  (Bin because it's a Histogram)
 */

export class Hierarchy {
    constructor() {
    }
}