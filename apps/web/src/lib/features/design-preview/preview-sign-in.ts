// The sample answers of the design preview's account page (TM-08.6, TM-08.9), kept in the page: no
// request leaves it, and nothing outlives a reload.

/** Where each way to the sample provider would lead; nothing opens these addresses. */
export const previewProviderAddress = {
  connect: "https://login.example.com/connect",
  signInAgain: "https://login.example.com/sign-in-again",
};

/** A `fetch` that answers what the account page asks for, as the server would in this state. */
export function previewAccountFetch(
  viewName: string,
  person = { name: "Bea Member", email: "bea@example.com" },
): typeof fetch {
  const hasPassword = viewName !== "account-no-password" && viewName !== "account-signed-in-again";
  let user = {
    id: "preview-user",
    ...person,
    role: "member",
    email_confirmed: true,
    has_password: hasPassword,
    provider_connected: viewName === "account-connected" || !hasPassword,
    teams_from_provider: viewName === "account-connected" ? ["Online shop", "Support tools"] : [],
  };
  const answers: Record<string, () => Response> = {
    "GET /api/auth/session": () => Response.json({ user }),
    "GET /api/account": () => Response.json({ user }),
    "DELETE /api/account": () => signInAgainOr(() => new Response(null, { status: 204 })),
    "POST /api/account/password": () => signInAgainOr(() => new Response(null, { status: 204 })),
    "GET /api/instance/public": () =>
      Response.json({ sign_up_open: false, email_on: false, provider_name: "Example" }),
    "POST /api/auth/oidc/connect": () =>
      Response.json({ provider_address: previewProviderAddress.connect }),
    "POST /api/auth/oidc/sign-in-again": () =>
      Response.json({ provider_address: previewProviderAddress.signInAgain }),
    "POST /api/auth/oidc/disconnect": () => {
      user = { ...user, provider_connected: false, teams_from_provider: [] };
      return new Response(null, { status: 204 });
    },
    "GET /api/diagrams": () => Response.json([]),
    "GET /api/teams": () => Response.json([]),
  };
  /** An account without a password signs in at the provider again first. */
  function signInAgainOr(answer: () => Response): Response {
    return viewName === "account-no-password" ? refusal(403, "sign_in_again") : answer();
  }
  return async (input, init) => {
    if (init?.method === "PATCH") {
      const { name = user.name, email = user.email } = JSON.parse(String(init.body)) as {
        name?: string;
        email?: string;
      };
      return signInAgainOr(() => {
        user = { ...user, name, email };
        return Response.json({ user });
      });
    }
    const answer = answers[`${init?.method ?? "GET"} ${String(input)}`];
    return answer === undefined ? new Response(null, { status: 204 }) : answer();
  };
}

function refusal(status: number, code: string): Response {
  return Response.json({ error: { code, message: code } }, { status });
}
