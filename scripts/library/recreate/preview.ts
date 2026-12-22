/** npx vite-node --config <empty> preview.ts FIT.json OUT.svg name:#hex name:#hex ...  (drawn in that order) */
import { readFileSync, writeFileSync } from "node:fs";
import { penToD } from "../../../shared/penPath";
import { regionPath, type Fit } from "../../../shared/recreate";

const [fitFile, out, ...layers] = process.argv.slice(2);
const fit: Fit = JSON.parse(readFileSync(fitFile, "utf8"));
const body = layers.map((l) => {
  const [name, color] = l.split(":");
  return `<path fill="${color}" d="${penToD(regionPath(fit, name))}"/>`;
});
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fit.w} ${fit.h}">\n${body.join("\n")}\n</svg>\n`);
