// Data: na Vercelu soukromé Blob úložiště, při vývoji (DATA_DIR) obyčejná složka.
const DIR = process.env.DATA_DIR;

export async function cti(cesta) {
  if (DIR) {
    const { readFile } = await import("node:fs/promises");
    return readFile(`${DIR}/${cesta}`, "utf8").then(JSON.parse, (e) => { if (e.code === "ENOENT") return null; throw e; });
  }
  const { get } = await import("@vercel/blob");
  const r = await get(cesta, { access: "private", useCache: false });
  return r?.stream ? new Response(r.stream).json() : null;
}

export async function pis(cesta, data) {
  const text = JSON.stringify(data);
  if (DIR) {
    const fs = await import("node:fs/promises"), p = await import("node:path");
    await fs.mkdir(p.dirname(`${DIR}/${cesta}`), { recursive: true });
    return fs.writeFile(`${DIR}/${cesta}`, text);
  }
  const { put } = await import("@vercel/blob");
  await put(cesta, text, { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json" });
}
