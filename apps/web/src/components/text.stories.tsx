import { Text } from "./text";

export default { title: "Components / Text" };

export const Tones = () => (
  <div className="grid gap-2">
    <Text>Your notes, back at the right time and in the right form.</Text>
    <Text tone="muted">Signed in as</Text>
    <Text weight="semibold">you@gmail.com</Text>
    <Text tone="muted" size="sm">
      notablia is invite-only for now.
    </Text>
    <Text size="3xl" weight="semibold">
      91%
    </Text>
  </div>
);
