import { sticker } from "./sticker.js";

self.onmessage = async ({ data: { link, logo } }) => {
    try {
        const response = await fetch(logo);
        if (!response.ok) throw new Error("Logo unavailable");
        const bytes = new Uint8Array(await response.arrayBuffer());
        self.postMessage(sticker(link, bytes));
    } catch (error) {
        console.error(error);
        self.postMessage(null);
    }
};
