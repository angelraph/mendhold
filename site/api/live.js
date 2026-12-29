import { readFeeds } from "./_feed.js";

export default async function handler(req, res) {
  try {
    const data = await readFeeds();
    // One read every five minutes serves everyone, and visitors never wait for it.
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=86400");
    res.status(200).json(data);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: "GitHub's feeds could not be read" });
  }
}
