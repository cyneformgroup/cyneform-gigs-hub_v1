import { useEffect } from "react";

export function CaptureDeterrent() {
  useEffect(() => {
    const blockContextMenu = (event: MouseEvent) => event.preventDefault();
    const blockCommonSavePrintCopy = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (["p", "s", "c", "x"].includes(event.key.toLowerCase())) event.preventDefault();
    };
    document.addEventListener("contextmenu", blockContextMenu);
    document.addEventListener("keydown", blockCommonSavePrintCopy);
    return () => {
      document.removeEventListener("contextmenu", blockContextMenu);
      document.removeEventListener("keydown", blockCommonSavePrintCopy);
    };
  }, []);

  return null;
}
