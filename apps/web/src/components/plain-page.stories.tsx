import { Card } from "./card";
import { PlainPage } from "./plain-page";
import { Text } from "./text";

export default { title: "Components / Plain page" };

export const Default = () => (
  <PlainPage>
    <Card>
      <Text>notablia is loading your sources and progress.</Text>
    </Card>
  </PlainPage>
);
