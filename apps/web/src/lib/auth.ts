import { backend } from "./backend";

export interface User {
  name: string;
  email: string;
}

/** Returns the signed-in user, or `null` when signed out. */
export async function currentUser(): Promise<User | null> {
  const { data } = await backend().auth.getSession();
  const user = data?.session?.user;
  return user ? { name: user.name ?? "", email: user.email ?? "" } : null;
}

export type SignInError = "wrongCredentials" | "failed";

/** Signs in with email and password. Resolves to the kind of error, or `null` on success. */
export async function signIn(email: string, password: string): Promise<SignInError | null> {
  const { error } = await backend().auth.signIn.email({ email, password });
  if (!error) return null;
  return error.status === 401 || error.status === 403 ? "wrongCredentials" : "failed";
}

export async function signOut(): Promise<void> {
  await backend().auth.signOut();
}
