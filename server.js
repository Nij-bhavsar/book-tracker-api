
import express from "express";
import cors from "cors";
import { Octokit } from "octokit";

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL
}));

app.use(express.json());

const octokit = new Octokit({
    auth: process.env.GITHUB_TOKEN
});

const owner = process.env.GITHUB_OWNER;
const repo = process.env.GITHUB_REPO;
const branch = process.env.GITHUB_BRANCH || "main";
const filePath = "db.json";

// Read database from GitHub
async function getDatabase() {
    const response = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: filePath,
        ref: branch
    });

    const content = Buffer.from(
        response.data.content,
        "base64"
    ).toString("utf8");

    return {
        data: JSON.parse(content),
        sha: response.data.sha
    };
}

// Save updated database to GitHub
async function saveDatabase(data, sha) {
    await octokit.rest.repos.createOrUpdateFileContents({
        owner,
        repo,
        path: filePath,
        message: "Update book database",
        content: Buffer.from(
            JSON.stringify(data, null, 2)
        ).toString("base64"),
        sha,
        branch
    });
}

// Serialize writes to avoid simultaneous
// updates conflicting with each other.
let writeQueue = Promise.resolve();

function updateDatabase(callback) {
    const operation = writeQueue.then(async () => {
        const { data, sha } = await getDatabase();

        const result = await callback(data);

        await saveDatabase(data, sha);

        return result;
    });

    writeQueue = operation.catch(() => {});

    return operation;
}

// GET all books
async function sendBooks(req, res) {
    try {
        const { data } = await getDatabase();
        res.json(data.books);
    } catch (error) {
        console.error("Failed to fetch books from GitHub:", error);
        res.status(500).json({ error: "Failed to fetch books" });
    }
}

// Make the service URL directly browsable, as well as keeping the API route.
app.get("/", sendBooks);
app.get("/books", sendBooks);

// GET one book
app.get("/books/:id", async (req, res) => {
    try {
        const { data } = await getDatabase();

        const book = data.books.find(
            book => String(book.id) === req.params.id
        );

        if (!book) {
            return res.status(404).json({ error: "Book not found" });
        }

        res.json(book);
    } catch (error) {
        console.error("Failed to fetch book from GitHub:", error);
        res.status(500).json({ error: "Failed to fetch book" });
    }
});

// ADD book
app.post("/books", async (req, res) => {
    try {
        const newBook = await updateDatabase(data => {
            const book = {
                id: Date.now(),
                ...req.body
            };

            data.books.push(book);

            return book;
        });

        res.status(201).json(newBook);
    } catch (error) {
        console.error("Failed to add book:", error);
        res.status(500).json({ error: "Failed to add book" });
    }
});

// UPDATE book
app.patch("/books/:id", async (req, res) => {
    try {
        const updatedBook = await updateDatabase(data => {
            const index = data.books.findIndex(
                book => String(book.id) === req.params.id
            );

            if (index === -1) return null;

            data.books[index] = {
                ...data.books[index],
                ...req.body,
                id: data.books[index].id
            };

            return data.books[index];
        });

        if (!updatedBook) {
            return res.status(404).json({ error: "Book not found" });
        }

        res.json(updatedBook);
    } catch (error) {
        console.error("Failed to update book:", error);
        res.status(500).json({ error: "Failed to update book" });
    }
});

// DELETE book
app.delete("/books/:id", async (req, res) => {
    try {
        const deletedBook = await updateDatabase(data => {
            const index = data.books.findIndex(
                book => String(book.id) === req.params.id
            );

            if (index === -1) return null;

            return data.books.splice(index, 1)[0];
        });

        if (!deletedBook) {
            return res.status(404).json({ error: "Book not found" });
        }

        res.json(deletedBook);
    } catch (error) {
        console.error("Failed to delete book:", error);
        res.status(500).json({ error: "Failed to delete book" });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
