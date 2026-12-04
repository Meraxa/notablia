import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog";
import { Button } from "./button";

export default { title: "UI / Alert dialog" };

const Content = () => (
  <AlertDialogContent>
    <AlertDialogTitle>Sign out?</AlertDialogTitle>
    <AlertDialogDescription>
      3 reviews haven't been saved to your account yet. If you sign out now, they are lost.
    </AlertDialogDescription>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction>Sign out anyway</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
);

export const Open = () => (
  <AlertDialog defaultOpen>
    <Content />
  </AlertDialog>
);

export const Closed = () => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button>Sign out</Button>
    </AlertDialogTrigger>
    <Content />
  </AlertDialog>
);
