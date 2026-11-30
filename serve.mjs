import {access, readFile} from "node:fs/promises";
import {createServer} from "node:http";

const port = Number(process.env.PORT ?? 8000);
const types = {html: "text/html", css: "text/css", js: "text/javascript", csv: "text/csv", json: "application/json"};
const footballPaths = [
    "/data/football_data_base/nodes_football.csv",
    "/data/football_data_base/edges_football.csv",
];
const dataPaths = new Set([
    ...footballPaths,
    "/examples/branched-history.json",
]);

createServer(async (request, response) => {
    const path = request.url.split("?")[0];
    if (path === "/src/mavenance.html") {
        response.writeHead(302, {Location: "/src/index.html"}).end();
        return;
    }
    if (path === "/") {
        const hasFootball = await Promise.all(footballPaths.map(file => access(new URL(`.${file}`, import.meta.url))))
            .then(() => true, () => false);
        response.writeHead(302, {
            Location: hasFootball ? "/src/index.html" : "/src/index.html?ansicht=historie",
        }).end();
        return;
    }
    const extension = path.split(".").at(-1);

    if (!/^\/src\/(?:[\w-]+(?:\.[\w-]+)*\/)*[\w.-]+\.(?:html|css|js)$/.test(path) && !dataPaths.has(path)) {
        response.writeHead(404).end();
        return;
    }

    try {
        const content = await readFile(new URL(`.${path}`, import.meta.url));
        response.writeHead(200, {"Content-Type": `${types[extension]}; charset=utf-8`}).end(content);
    } catch (error) {
        response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
}).listen(port, "127.0.0.1", function () {
    console.log(`Mavenance: http://127.0.0.1:${this.address().port}/`);
});
