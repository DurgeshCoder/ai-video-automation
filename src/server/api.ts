import { createApp } from "./app";
import { db, queue } from "./runtime";
const server = createApp(process.env.API_TOKEN ?? "").listen(
  3000,
  "0.0.0.0",
  () =>
    console.log(
      JSON.stringify({ component: "api", state: "listening", port: 3000 }),
    ),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () =>
    server.close(async () => {
      await queue.close();
      await db.$disconnect();
      process.exit(0);
    }),
  );
