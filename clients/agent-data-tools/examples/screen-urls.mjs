import { packSignerFromEnv, runJob } from "agent-data-tools/jobs";

const id = process.argv[2];
if (!id) throw Error("Supply a job ID. Use the same ID to resume.");
const result = await runJob({
  id,
  spec: { recipe: "screen-urls", items: ["https://example.com","https://www.iana.org/domains/reserved"] },
  apiKey: process.env.ADT_API_KEY,
  useCreditsFrom: process.env.ADT_FUNDING_JOB,
  signPack: await packSignerFromEnv(id),
});
console.log(JSON.stringify(result, null, 2));
