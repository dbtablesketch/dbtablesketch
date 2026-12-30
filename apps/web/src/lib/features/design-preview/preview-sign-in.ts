// The sample answers of the design preview's account page (TM-08.6, TM-08.9, AC-07.1), kept in the page: no
// request leaves it, and nothing outlives a reload.

/** Where each way to the sample provider would lead; nothing opens these addresses. */
export const previewProviderAddress = {
  connect: "https://login.example.com/connect",
  signInAgain: "https://login.example.com/sign-in-again",
};

/** The id of a photo is its address here, since no server has it. */
export const previewPhotoAddress = (avatarId: string | null | undefined): string | null =>
  avatarId ?? null;

/** Who has the sample account. */
export type PreviewAccountPerson = { name: string; email: string; avatar_id?: string | null };

/** A `fetch` that answers what the account page asks for, as the server would in this state. */
export function previewAccountFetch(
  viewName: string,
  person: PreviewAccountPerson = { name: "Bea Member", email: "bea@example.com" },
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
    "DELETE /api/account/avatar": () => {
      user = { ...user, avatar_id: null };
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
    if (init?.method === "PUT" && init.body instanceof Blob) {
      if (viewName === "photo-refused") {
        return refusal(500, "internal", "Something went wrong on the server.");
      }
      const avatarId = URL.createObjectURL(init.body);
      user = { ...user, avatar_id: avatarId };
      return Response.json({ avatar_id: avatarId });
    }
    const answer = answers[`${init?.method ?? "GET"} ${String(input)}`];
    return answer === undefined ? new Response(null, { status: 204 }) : answer();
  };
}

function refusal(status: number, code: string, message = code): Response {
  return Response.json({ error: { code, message } }, { status });
}
