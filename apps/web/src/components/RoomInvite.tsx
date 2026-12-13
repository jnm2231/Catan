import { useEffect, useState } from "react";
import { Dialog } from "./Dialog.js";
import { LineIcon } from "./icons/LineIcon.js";

type CopyKind = "code" | "link";

export function RoomInvite({ code }: { code: string }) {
  const [copied, setCopied] = useState<CopyKind | null>(null);
  const [manual, setManual] = useState<CopyKind | null>(null);
  const url = `${window.location.origin}/room/${code}`;

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2_000);
    return () => window.clearTimeout(id);
  }, [copied]);

  async function copy(kind: CopyKind) {
    try {
      await navigator.clipboard.writeText(kind === "code" ? code : url);
      setCopied(kind);
    } catch {
      setManual(kind);
    }
  }

  return (
    <div className="room-invite" data-flow="">
      <div>
        <h1 className="eyebrow">Sala de espera</h1>
        <button type="button" className="code-btn" aria-label="Copiar código" title="Copiar código"
          onClick={() => void copy("code")}>
          <strong data-testid="room-code">{code}</strong>
          <LineIcon kind={copied === "code" ? "check" : "copy"} size={20} />
        </button>
      </div>
      <button type="button" className="btn btn-outline invite-btn" onClick={() => void copy("link")}>
        <LineIcon kind={copied === "link" ? "check" : "link"} size={18} />
        <span key={String(copied === "link")} className="text-in">{copied === "link" ? "Enlace copiado" : "Copiar enlace"}</span>
      </button>
      <span className="sr-only" role="status">{copied && (copied === "code" ? "Código copiado" : "Enlace copiado")}</span>
      {manual && (
        <Dialog title={manual === "code" ? "Código de sala" : "Enlace de invitación"} onClose={() => setManual(null)}>
          <p>Selecciona y copia el {manual === "code" ? "código" : "enlace"} para compartirlo.</p>
          <input className="manual-copy" aria-label="Invitación" value={manual === "code" ? code : url}
            readOnly onFocus={(event) => event.target.select()} onClick={(event) => event.currentTarget.select()}/>
        </Dialog>
      )}
    </div>
  );
}
