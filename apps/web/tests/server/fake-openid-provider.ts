// An OpenID Connect provider inside a test, on a free port of 127.0.0.1 (TM-08): its discovery document,
// one key, and the way to sign in and back, on which it asks nobody anything. Nothing leaves the machine.
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/** The claims of whoever signs in there; `sub` is who they are. */
export type ProviderPerson = { sub: string } & Record<string, unknown>;

export type FakeOpenIdProvider = {
  issuer: string;
  /** Who signs in from now on; null for somebody the provider does not let in. */
  person: ProviderPerson | null;
  /** What each way there asked for, the latest last. */
  requests: URLSearchParams[];
  close: () => Promise<void>;
};

const idTokenLifetimeSeconds = 300;

/** Starts it; `namedIssuer` is what its document calls itself, when that is not where it is. */
export async function startFakeOpenIdProvider(namedIssuer?: string): Promise<FakeOpenIdProvider> {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const key = { ...publicKey.export({ format: "jwk" }), use: "sig", alg: "ES256", kid: "one" };
  /** The sign-ins whose code nobody has used yet. */
  const openSignIns = new Map<string, { person: ProviderPerson; request: URLSearchParams }>();

  function signedToken(claims: Record<string, unknown>): string {
    const signedText = [{ alg: "ES256", kid: "one", typ: "JWT" }, claims]
      .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
      .join(".");
    const signature = sign("sha256", Buffer.from(signedText), {
      key: privateKey,
      dsaEncoding: "ieee-p1363",
    });
    return `${signedText}.${signature.toString("base64url")}`;
  }

  /** Where the browser goes on to: back, with a code or with the refusal. */
  function wayBack(request: URLSearchParams): string {
    provider.requests.push(request);
    const address = new URL(request.get("redirect_uri") ?? "");
    address.searchParams.set("state", request.get("state") ?? "");
    if (provider.person === null) {
      address.searchParams.set("error", "access_denied");
    } else {
      const code = randomUUID();
      openSignIns.set(code, { person: provider.person, request });
      address.searchParams.set("code", code);
    }
    return address.href;
  }

  /** The tokens for a code, once and only with the verifier of its way there; else null. */
  function tokensFor(body: URLSearchParams): Record<string, unknown> | null {
    const code = body.get("code") ?? "";
    const signIn = openSignIns.get(code);
    openSignIns.delete(code);
    const challenge = createHash("sha256")
      .update(body.get("code_verifier") ?? "")
      .digest("base64url");
    if (signIn === undefined || challenge !== signIn.request.get("code_challenge")) {
      return null;
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    return {
      access_token: randomUUID(),
      token_type: "Bearer",
      expires_in: idTokenLifetimeSeconds,
      id_token: signedToken({
        iss: provider.issuer,
        aud: signIn.request.get("client_id"),
        nonce: signIn.request.get("nonce"),
        iat: nowSeconds,
        exp: nowSeconds + idTokenLifetimeSeconds,
        auth_time: nowSeconds,
        ...signIn.person,
      }),
    };
  }

  const httpServer = createServer((request, response) => {
    void (async () => {
      const { issuer } = provider;
      const address = new URL(request.url ?? "/", issuer);
      if (address.pathname === "/authorize") {
        response.writeHead(302, { Location: wayBack(address.searchParams) });
        response.end();
        return;
      }
      if (address.pathname === "/logout") {
        response.writeHead(200, { "Content-Type": "text/html" });
        response.end("<!doctype html><title>Example</title><h1>Signed out of Example</h1>");
        return;
      }
      const documents: Record<string, () => unknown> = {
        "/.well-known/openid-configuration": () => ({
          issuer: namedIssuer ?? issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          end_session_endpoint: `${issuer}/logout`,
          jwks_uri: `${issuer}/keys`,
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
          id_token_signing_alg_values_supported: ["ES256"],
        }),
        "/keys": () => ({ keys: [key] }),
      };
      const document =
        address.pathname === "/token"
          ? tokensFor(new URLSearchParams(await readBody(request)))
          : (documents[address.pathname]?.() ?? null);
      const refusedStatus = address.pathname === "/token" ? 400 : 404;
      response.writeHead(document === null ? refusedStatus : 200, {
        "Content-Type": "application/json",
      });
      response.end(JSON.stringify(document ?? { error: "invalid_grant" }));
    })();
  });
  const provider: FakeOpenIdProvider = {
    issuer: "",
    person: null,
    requests: [],
    close: () =>
      new Promise((resolve) => {
        httpServer.close(() => resolve());
        httpServer.closeAllConnections();
      }),
  };
  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  provider.issuer = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  return provider;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}
