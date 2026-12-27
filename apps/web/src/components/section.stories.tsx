import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Section } from "./section";

export default { title: "Components / Section" };

export const Default = () => (
  <Section
    id="library"
    title="Library"
    beside={<Text tone="muted">6 sources</Text>}
    end={<Button>Add</Button>}
  >
    <Text>The section's content.</Text>
  </Section>
);
