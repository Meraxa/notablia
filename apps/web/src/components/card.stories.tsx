import { Card } from "./card";
import { Text } from "./text";

export default { title: "Components / Card" };

export const Default = () => (
  <Card className="max-w-sm">
    <Text>A panel groups the content of a screen.</Text>
    <Text tone="muted">Its content starts at the left edge.</Text>
  </Card>
);

export const Centered = () => (
  <Card centered className="max-w-sm">
    <Text>Short screens center their content.</Text>
    <Text tone="muted" size="sm">
      Like the sign-in screen.
    </Text>
  </Card>
);
