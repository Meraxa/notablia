import { Heading } from "@/components/heading";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type FeedCardProps = {
  title: string;
  description: string;
  onAdd: () => void;
};

/** One of notablia's own feeds on the first day (HOME-17): what it teaches, and **Add**. */
export function FeedCard({ title, description, onAdd }: FeedCardProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-lg bg-accent-soft p-6">
      <div className="flex-1">
        <Heading variant="title">{title}</Heading>
        <Text>{description}</Text>
      </div>
      <Button variant="primary" onClick={onAdd}>
        {messages.home.add}
        <span className="sr-only">{title}</span>
      </Button>
    </div>
  );
}
