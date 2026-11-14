import { app, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";

function open() {
  const window = new BrowserWindow({ width: 520, height: 900, backgroundColor: "#f2f2f7", title: "Glass on Electron" });
  window.loadFile(fileURLToPath(new URL("../dist/index.html", import.meta.url)));
}

app.whenReady().then(() => {
  open();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) open();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
