// Safe JSON reader: returns null instead of throwing when the body is empty or not JSON
export async function readJson(res: Response) {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
