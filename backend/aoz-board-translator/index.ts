import { createTranslationWorker } from "./worker.ts";

Deno.serve(createTranslationWorker((name) => Deno.env.get(name)));
