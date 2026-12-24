// Krátkodobá paměť: na Vercelu jeho mezipaměť, při vývoji (DATA_DIR) obyčejná Map.
const mapa = new Map();
export const mezipamet = async () => process.env.DATA_DIR
  ? { get: async (k) => mapa.get(k), set: async (k, v) => void mapa.set(k, v) }
  : (await import("@vercel/functions")).getCache();
