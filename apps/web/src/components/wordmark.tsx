import { messages } from "@/messages/en";

/** The app's name as the heading of a screen, set in the content serif. */
export function Wordmark() {
  return (
    <h1 className="font-content text-3xl font-semibold leading-tight text-foreground">
      {messages.app.name}
    </h1>
  );
}
