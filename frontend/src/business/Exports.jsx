import { useState } from "react";
import { api } from "../api/client";
import { csv } from "./shared";

export function download(blob, name) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function pdf(title, columns, rows) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1684;
  canvas.height = 1190;
  const g = canvas.getContext("2d");
  const w = 1584 / columns.length;
  let y;
  function page() {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 1684, 1190);
    g.fillStyle = "#31103e";
    g.font = "bold 27px Arial";
    g.fillText("VariWorks   /   " + title, 50, 70, 1480);
    g.font = "18px Arial";
    g.fillText(String(doc.getPageCount() + 1), 1580, 70);
    g.fillStyle = "#ede5fa";
    g.fillRect(50, 96, 1584, 54);
    g.fillStyle = "#37104b";
    g.font = "bold 18px Arial";
    columns.forEach((x, i) => g.fillText(x, 60 + i * w, 130, w - 20));
    y = 150;
    g.font = "18px Arial";
  }
  async function flush() {
    const img = await doc.embedPng(canvas.toDataURL());
    doc
      .addPage([842, 595])
      .drawImage(img, { x: 0, y: 0, width: 842, height: 595 });
  }
  page();
  for (const row of rows) {
    const lines = row.map((value) => {
      let a = [""];
      for (const ch of String(value)) {
        if (ch === "\n" || g.measureText(a.at(-1) + ch).width > w - 22)
          a.push("");
        if (ch !== "\n") a[a.length - 1] += ch;
      }
      return a;
    });
    let height = Math.max(...lines.map((x) => x.length));
    for (let j = 0; j < height; j++) {
      if (y > 1100) {
        await flush();
        page();
      }
      g.fillStyle = "#30253c";
      lines.forEach((x, i) => g.fillText(x[j] || "", 60 + i * w, y + 29));
      y += 27;
    }
    y += 15;
    g.fillStyle = "#e1dceb";
    g.fillRect(50, y, 1584, 1);
  }
  await flush();
  return new Blob([await doc.save()], { type: "application/pdf" });
}
export default function Exports({ title, columns, rows }) {
  const [busy, spin] = useState(""),
    [error, set] = useState("");
  async function run(type) {
    spin(type);
    set("");
    try {
      const name = title.replace(/[^a-z0-9 -]/gi, "_");
      const data = rows.map((row) => row.map((x) => x ?? ""));
      if (type === "CSV") csv(name, [columns, ...data]);
      else if (type === "Excel")
        download(
          await (
            await api.post(
              "/insights/excel",
              { columns, rows: data },
              { raw: true },
            )
          ).blob(),
          name + ".xlsx",
        );
      else download(await pdf(title, columns, data), name + ".pdf");
    } catch (e) {
      set(e.message || "Download failed");
    } finally {
      spin("");
    }
  }
  return (
    <div className="vw-links">
      {["PDF", "Excel", "CSV"].map((type) => (
        <button
          type="button"
          className="btn-secondary"
          key={type}
          disabled={!!busy || !rows.length}
          onClick={() => run(type)}
        >
          {busy === type ? "Preparing…" : type}
        </button>
      ))}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
