import { resolve } from "node:path";
import { packageLambda } from "./lambda/index.ts";

const outputDirectory = packageLambda(resolve(import.meta.dirname, ".."));

process.stdout.write(`Lambda package prepared at ${outputDirectory}\n`);
