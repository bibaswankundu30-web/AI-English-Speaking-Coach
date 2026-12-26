import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const user = await getUser();
  if (!user) return Response.json({ error: "signed out" }, { status: 401 });
  const store = getStore({ name: "progress", consistency: "strong" });
  const { blobs } = await store.list({ prefix: user.id + "/" });
  if (req.method === "DELETE") {
    await Promise.all(blobs.map(b => store.delete(b.key)));
    return Response.json([]);
  }
  const keys = blobs.map(b => b.key).sort().slice(-60);
  return Response.json(await Promise.all(keys.map(k => store.get(k, { type: "json" }))));
};

export const config = { path: "/api/progress", method: ["GET", "DELETE"] };
