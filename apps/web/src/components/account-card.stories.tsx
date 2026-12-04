import { AccountCard } from "./account-card";
import { Text } from "./text";

export default { title: "Components / Account card" };

export const ShortBody = () => (
  <AccountCard>
    <Text tone="muted">The body keeps its height, so the footer stays in place.</Text>
  </AccountCard>
);
