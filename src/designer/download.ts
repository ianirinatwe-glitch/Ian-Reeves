export const safeName = (name: string) => name.trim().replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60) || "rocket";

export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
