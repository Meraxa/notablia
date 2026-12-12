import { Badge } from "./badge";

export default { title: "Components / Badge" };

/** Next to a changed item's name (UPD-22). */
export const BigChange = () => (
  <p className="flex items-center gap-2 px-4 font-content font-semibold text-foreground">
    Retrievability <Badge>Big change</Badge>
  </p>
);
