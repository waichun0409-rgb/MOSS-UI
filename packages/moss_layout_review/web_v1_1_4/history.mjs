let database;

function openHistory() {
    if (!database) {
        database = new Promise((resolve, reject) => {
            const request = indexedDB.open("moss-layout-history", 1);
            request.onupgradeneeded = () => {
                const store = request.result.createObjectStore("previews", { keyPath: ["scope", "id"] });
                store.createIndex("scope", "scope");
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        }).catch(error => {
            database = null;
            throw error;
        });
    }
    return database;
}

async function transact(mode, work) {
    const db = await openHistory();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction("previews", mode);
        const request = work(transaction.objectStore("previews"));
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error || new Error("History transaction was cancelled."));
    });
}

export async function listHistory(scope) {
    const records = await transact("readonly", store => store.index("scope").getAll(scope));
    return records.sort((a, b) => b.created - a.created);
}

export function saveHistory(record) {
    return transact("readwrite", store => store.put(record));
}

export function deleteHistory(scope, id) {
    return transact("readwrite", store => store.delete([scope, id]));
}

export function clearHistory(scope) {
    return transact("readwrite", store => {
        const request = store.index("scope").getAllKeys(scope);
        request.onsuccess = () => request.result.forEach(key => store.delete(key));
    });
}
