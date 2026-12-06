import { useEffect, useState } from "react";
import { HealthResponseSchema, type HealthResponse } from "@catan/protocol";

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return HealthResponseSchema.parse(await res.json());
      })
      .then((data) => {
        if (!cancelled) {
          setHealth(data);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Error de conexión");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
      <h1>Hexia</h1>
      {health ? (
        <p>
          Servidor conectado: {health.service} (protocolo v{health.protocolVersion})
        </p>
      ) : error ? (
        <p role="alert">Error conectando con el servidor: {error}</p>
      ) : (
        <p>Conectando con el servidor...</p>
      )}
    </main>
  );
}
