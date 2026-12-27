import { Button } from "@/components/ui/button";
import { Key } from "./key";

export default { title: "Components / Key" };

export const OnButtons = () => (
  <div className="flex flex-wrap gap-4">
    <Button variant="primary">
      Start learning <Key>Enter</Key>
    </Button>
    <Button>
      Good <Key>3</Key>
    </Button>
  </div>
);
