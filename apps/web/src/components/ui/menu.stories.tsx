import { useEffect, useRef } from "react";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuLabel } from "./menu";

export default { title: "UI / Menu" };

const noop = () => {};

/** Opens as with a click, so the story shows its entries. */
export const Open = () => {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.click();
  }, []);
  return (
    <div className="flex justify-end">
      <Menu label="Account" trigger={<Button ref={button}>Account</Button>}>
        <MenuLabel>
          <Text weight="semibold">you@example.com</Text>
          <Text tone="muted" size="sm">
            All your progress is saved to your account.
          </Text>
        </MenuLabel>
        <MenuItem onSelect={noop}>Settings</MenuItem>
        <MenuItem onSelect={noop}>Sign out</MenuItem>
      </Menu>
    </div>
  );
};
