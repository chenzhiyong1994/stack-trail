process.env.ANALYZE = "true";
const { build } = await import("vite");

await build();
console.log("Bundle report written to bundle-stats.json");
