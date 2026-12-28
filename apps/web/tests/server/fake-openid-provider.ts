// An OpenID Connect provider inside a test: its discovery document and one key, on a free port of
// 127.0.0.1, which is all that saving the settings reads (TM-08.1). Nobody can sign in there. Nothing
// leaves the machine.
import { generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type FakeOpenIdProvider = {
  issuer: string;
  close: () => Promise<void>;
};

/** Starts it; `namedIssuer` is what its document calls itself, when that is not where it is. */
export async function startFakeOpenIdProvider(namedIssuer?: string): Promise<FakeOpenIdProvider> {
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const key = { ...publicKey.export({ format: "jwk" }), use: "sig", alg: "ES256", kid: "one" };
  let issuer = "";
  const httpServer = createServer((request, response) => {
    const documents: Record<string, unknown> = {
      "/.well-known/openid-configuration": {
        issuer: namedIssuer ?? issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/keys`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["ES256"],
      },
      "/keys": { keys: [key] },
    };
    const document = documents[request.url ?? ""];
    response.writeHead(document === undefined ? 404 : 200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(document ?? {}));
  });
  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  issuer = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  return {
    issuer,
    close: () =>
      new Promise((resolve) => {
        httpServer.close(() => resolve());
        httpServer.closeAllConnections();
      }),
  };
}
