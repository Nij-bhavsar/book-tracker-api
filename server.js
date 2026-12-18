import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import jsonServer from "json-server";

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const bundledDatabase = path.join(projectDirectory, "db.json");
const databaseFile = path.resolve(process.env.DB_FILE || bundledDatabase);

// Render disks start empty the first time they are mounted. Seed the disk from
// the checked-in database only when no saved database exists yet.
if (!fs.existsSync(databaseFile)) {
    fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
    fs.copyFileSync(bundledDatabase, databaseFile);
}

const server = jsonServer.create();
const router = jsonServer.router(databaseFile);
const middlewares = jsonServer.defaults();
const port = Number(process.env.PORT) || 3000;

server.use(middlewares);
server.use(router);

server.listen(port, "0.0.0.0", () => {
    console.log(`JSON Server is running on port ${port}; database: ${databaseFile}`);
});
