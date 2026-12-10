// Așteaptă până răspunde API-ul (cel mult un minut), ca frontendul să nu pornească cu erori 502.
const url = `http://127.0.0.1:${process.env.API_PORT ?? 3000}/api/health`;
const until = Date.now() + 60_000;
while (Date.now() < until) {
  try {
    if ((await fetch(url)).ok) process.exit(0);
  } catch {
    /* încă pornește */
  }
  await new Promise((r) => setTimeout(r, 300));
}
console.error(`API-ul nu răspunde la ${url}; pornesc frontendul oricum.`);
