import { Notice } from "./notice";
import { Button } from "./ui/button";

export default { title: "Components / Notice" };

export const Default = () => (
  <div className="max-w-sm">
    <Notice>Sign-in was cancelled.</Notice>
  </div>
);

export const WithUndo = () => (
  <div className="max-w-sm">
    <Notice action={<Button variant="quiet">Undo</Button>}>
      You won't be asked “seven” again.
    </Notice>
  </div>
);

export const Long = () => (
  <div className="max-w-sm">
    <Notice>Signing in didn't work. Please try again.</Notice>
  </div>
);
