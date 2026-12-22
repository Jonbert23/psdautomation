// node render.mjs list.json  — list: [{svg, png, w, h}]; renders each SVG (white page, exact vector render) to PNG.
import { connect, send, sleep, chrome } from "/Users/rolyncadorniga/Documents/PSDautomationv2/.claude/skills/jersey-originals/scripts/cdp.mjs";
import fs from "node:fs";
const list = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
try {
  await connect(); await send("Page.enable");
  for (const it of list) {
    await send("Emulation.setDeviceMetricsOverride", { width: it.w, height: it.h, deviceScaleFactor: 1, mobile: false });
    const html = `<!doctype html><style>html,body{margin:0;background:#fff;overflow:hidden}img{display:block;width:${it.w}px;height:${it.h}px}</style><img src="file://${it.svg}">`;
    fs.writeFileSync(it.png + ".html", html);
    await send("Page.navigate", { url: "file://" + it.png + ".html" }); await sleep(900);
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(it.png, Buffer.from(r.result.data, "base64"));
    fs.unlinkSync(it.png + ".html");
  }
  console.log("rendered", list.length);
} catch (e) { console.error("ERR", e); } finally { chrome.kill(); process.exit(0); }
